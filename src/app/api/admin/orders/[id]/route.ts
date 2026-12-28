import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { getAdminSession } from '@/lib/auth';
import { checkRateLimit, rateLimitResponse } from '@/lib/rateLimit';
import { createAdminClient } from '@/lib/supabase/admin';
import { isUuid } from '@/lib/uuid';

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) {
    return NextResponse.json({ error: 'Invalid order ID.' }, { status: 400 });
  }

  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const rl = await checkRateLimit(`admin-order-delete:${session.userId}`, 30, 60, { failClosed: true });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSeconds);

  const supabase = createAdminClient();

  const { data: order, error: findError } = await supabase
    .from('orders')
    .select('id, order_number')
    .eq('id', id)
    .maybeSingle();

  if (findError) {
    console.error('admin delete order lookup failed', findError.message);
    return NextResponse.json({ error: 'Could not look up order.' }, { status: 500 });
  }
  if (!order) {
    return NextResponse.json({ error: 'Order not found.' }, { status: 404 });
  }

  // Collect any payment screenshot storage paths before deleting payment rows
  const { data: payments } = await supabase
    .from('payments')
    .select('screenshot_path')
    .eq('order_id', id);

  const screenshotPaths = (payments ?? [])
    .map((p) => (typeof p.screenshot_path === 'string' ? p.screenshot_path : null))
    .filter((p): p is string => Boolean(p));

  // Unlink support tickets (nullable FK)
  await supabase.from('support_tickets').update({ order_id: null }).eq('order_id', id);

  // Clean up analytics events linked to this order (best-effort if table/col exists)
  const { error: analyticsError } = await supabase.from('analytics_events').delete().eq('order_id', id);
  if (analyticsError && analyticsError.code !== '42P01' && analyticsError.code !== '42703') {
    console.error('admin delete order analytics cleanup failed', analyticsError.message);
  }

  // Remove refunds first because refunds.order_id is ON DELETE RESTRICT
  const { error: refundError } = await supabase.from('refunds').delete().eq('order_id', id);
  if (refundError && refundError.code !== '42P01') {
    console.error('admin delete order refunds cleanup failed', refundError.message);
    return NextResponse.json({ error: 'Could not remove linked refund records.' }, { status: 500 });
  }

  // Explicitly remove remaining child rows (safe even when ON DELETE CASCADE is present)
  await supabase.from('coupon_redemptions').delete().eq('order_id', id);
  await supabase.from('referrals').delete().eq('referred_order_id', id);
  await supabase.from('reviews').delete().eq('order_id', id);
  await supabase.from('fulfillments').delete().eq('order_id', id);
  await supabase.from('order_status_history').delete().eq('order_id', id);
  await supabase.from('payments').delete().eq('order_id', id);

  const { data: deleted, error: deleteError } = await supabase
    .from('orders')
    .delete()
    .eq('id', id)
    .select('id, order_number')
    .maybeSingle();

  if (deleteError) {
    console.error('admin delete order failed', deleteError.message);
    return NextResponse.json({ error: 'Could not delete order.' }, { status: 500 });
  }
  if (!deleted) {
    return NextResponse.json({ error: 'Order not found.' }, { status: 404 });
  }

  // Best-effort cleanup of uploaded payment screenshots
  if (screenshotPaths.length > 0) {
    const { error: storageError } = await supabase.storage
      .from('payment-screenshots')
      .remove(screenshotPaths);
    if (storageError) {
      console.error('admin delete order screenshot cleanup failed', storageError.message);
    }
  }

  revalidatePath('/admin/dashboard');
  revalidatePath('/admin/dashboard/orders');
  revalidatePath('/admin/dashboard/analytics');

  return NextResponse.json({ ok: true, order_number: deleted.order_number });
}
