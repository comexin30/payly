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

  const { data, error } = await supabase.rpc('admin_delete_order', {
    p_actor: session.userId,
    p_order_id: id,
  });

  if (error) {
    console.error('admin delete order rpc failed', {
      orderId: id,
      code: error.code,
      message: error.message,
      details: error.details,
      hint: error.hint,
    });

    if (error.code === '42883' || error.code === 'PGRST202') {
      return NextResponse.json(
        {
          error:
            'Database update required: run RUN_THIS_IN_SUPABASE_0024.sql in Supabase SQL Editor to enable order deletion (order_status_history trigger currently blocks deletes).',
        },
        { status: 500 }
      );
    }

    if (error.message?.includes('order_not_found')) {
      return NextResponse.json({ error: 'Order not found.' }, { status: 404 });
    }

    if (error.message?.includes('not_authorized')) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
    }

    return NextResponse.json(
      { error: `Could not delete order: ${error.message}` },
      { status: 500 }
    );
  }

  const payload = (data ?? {}) as { order_number?: string; screenshot_paths?: string[] };
  const orderNumber = typeof payload.order_number === 'string' ? payload.order_number : undefined;
  const screenshotPaths = Array.isArray(payload.screenshot_paths)
    ? payload.screenshot_paths.filter((p): p is string => typeof p === 'string' && p.trim().length > 0)
    : [];

  // Best-effort cleanup of uploaded payment screenshots — never fails the delete response.
  if (screenshotPaths.length > 0) {
    try {
      const { error: storageError } = await supabase.storage
        .from('payment-screenshots')
        .remove(screenshotPaths);
      if (storageError) {
        console.error('admin delete order screenshot cleanup failed', storageError.message);
      }
    } catch (storageErr) {
      console.error('admin delete order screenshot cleanup threw', storageErr);
    }
  }

  revalidatePath('/admin/dashboard');
  revalidatePath('/admin/dashboard/orders');
  revalidatePath('/admin/dashboard/analytics');

  return NextResponse.json({ ok: true, order_number: orderNumber });
}
