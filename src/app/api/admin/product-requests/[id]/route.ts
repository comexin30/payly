import { randomBytes } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAdminSession } from '@/lib/auth';
import { checkRateLimit, rateLimitResponse } from '@/lib/rateLimit';
import { createAdminClient } from '@/lib/supabase/admin';
import { isUuid } from '@/lib/uuid';
import { sendProductRequestAddedEmail } from '@/lib/notifications';

const patchSchema = z.object({
  status: z.enum(['new', 'reviewed', 'added']),
  retryEmail: z.boolean().optional(),
});

const EMAIL_EXTRACT_RE = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/;
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function extractEmail(value: string | null | undefined): string | null {
  if (!value) return null;
  const match = value.match(EMAIL_EXTRACT_RE);
  return match ? match[0].toLowerCase() : null;
}

function generateCouponCode(): string {
  const bytes = randomBytes(6);
  let suffix = '';
  for (let i = 0; i < 6; i++) {
    suffix += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  return `PAYLY15-${suffix}`;
}

async function createUniqueRewardCoupon(
  supabase: ReturnType<typeof createAdminClient>,
  recipientEmail: string
): Promise<{ id: string; code: string; missingRestrictedColumn: boolean }> {
  let missingRestrictedColumn = false;

  for (let attempt = 0; attempt < 5; attempt++) {
    const code = generateCouponCode();
    const payload: Record<string, unknown> = {
      code,
      discount_type: 'percent',
      discount_value: 15,
      min_subtotal_egp: 0,
      max_redemptions: 1,
      per_customer_limit: 1,
      active: true,
    };
    if (!missingRestrictedColumn) {
      payload.restricted_email = recipientEmail.toLowerCase();
    }

    let { data, error } = await supabase
      .from('coupons')
      .insert(payload)
      .select('id, code')
      .single();

    if (error && (error as { code?: string }).code === '42703' && !missingRestrictedColumn) {
      // Migration 0024 not yet applied — fall back without restricted_email while keeping max_redemptions=1.
      missingRestrictedColumn = true;
      delete payload.restricted_email;
      const retry = await supabase.from('coupons').insert(payload).select('id, code').single();
      data = retry.data;
      error = retry.error;
    }

    if (data && !error) {
      return { id: data.id, code: data.code, missingRestrictedColumn };
    }

    if ((error as { code?: string } | null)?.code !== '23505') {
      throw new Error(error?.message ?? 'Could not create reward coupon.');
    }
  }

  throw new Error('Could not generate a unique coupon code after several attempts.');
}

async function safeUpdateRequest(
  supabase: ReturnType<typeof createAdminClient>,
  id: string,
  fields: Record<string, unknown>,
  fallbackFields: Record<string, unknown>
) {
  let { data, error } = await supabase
    .from('product_requests')
    .update(fields)
    .eq('id', id)
    .select('*')
    .maybeSingle();

  let missingTrackingColumns = false;
  if (error && (error as { code?: string }).code === '42703') {
    missingTrackingColumns = true;
    const retry = await supabase
      .from('product_requests')
      .update(fallbackFields)
      .eq('id', id)
      .select('*')
      .maybeSingle();
    data = retry.data;
    error = retry.error;
  }

  return { data, error, missingTrackingColumns };
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) return NextResponse.json({ error: 'Invalid ID.' }, { status: 400 });

  const session = await getAdminSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const rl = await checkRateLimit(`admin-requests-write:${session.userId}`, 60, 60, { failClosed: true });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSeconds);

  const parsed = patchSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Invalid status.' }, { status: 400 });

  const supabase = createAdminClient();
  const { data: existing, error: findError } = await supabase
    .from('product_requests')
    .select('*')
    .eq('id', id)
    .maybeSingle();

  if (findError) {
    console.error('admin product request lookup failed', findError.message);
    return NextResponse.json({ error: `Could not load request: ${findError.message}` }, { status: 500 });
  }
  if (!existing) {
    return NextResponse.json({ error: 'Request not found.' }, { status: 404 });
  }

  // Non-'added' status updates stay simple.
  if (parsed.data.status !== 'added') {
    const { data, error } = await supabase
      .from('product_requests')
      .update({ status: parsed.data.status })
      .eq('id', id)
      .select('*')
      .maybeSingle();

    if (error) return NextResponse.json({ error: `Could not update request: ${error.message}` }, { status: 500 });
    return NextResponse.json({ request: data, message: `Status updated to ${parsed.data.status}.` });
  }

  // Prevent duplicate coupons / emails if already sent for this request.
  const existingRecord = existing as Record<string, unknown>;
  const alreadySentAt = typeof existingRecord.email_sent_at === 'string' ? existingRecord.email_sent_at : null;
  const existingCouponCode = typeof existingRecord.coupon_code === 'string' && existingRecord.coupon_code.trim()
    ? existingRecord.coupon_code.trim()
    : null;
  const existingCouponId = typeof existingRecord.coupon_id === 'string' ? existingRecord.coupon_id : null;
  const existingSentTo = typeof existingRecord.email_sent_to === 'string' ? existingRecord.email_sent_to : null;

  if (alreadySentAt && !parsed.data.retryEmail) {
    const { data: updated, error } = await supabase
      .from('product_requests')
      .update({ status: 'added' })
      .eq('id', id)
      .select('*')
      .maybeSingle();

    if (error) return NextResponse.json({ error: `Could not update request: ${error.message}` }, { status: 500 });
    return NextResponse.json({
      request: updated,
      alreadyRewarded: true,
      couponCode: existingCouponCode,
      emailSent: true,
      emailTo: existingSentTo,
      message: `Status updated to Added. Coupon (${existingCouponCode ?? 'already created'}) was already emailed to ${existingSentTo ?? 'the user'}.`,
    });
  }

  // Determine recipient email from contact_info or linked customer account.
  let recipientEmail = extractEmail(existing.contact_info);
  if (!recipientEmail && existing.user_id) {
    const { data: customer } = await supabase
      .from('customers')
      .select('email')
      .eq('user_id', existing.user_id)
      .maybeSingle();
    recipientEmail = extractEmail(customer?.email ?? null);
  }

  if (!recipientEmail) {
    const { data: updated, error } = await supabase
      .from('product_requests')
      .update({ status: 'added' })
      .eq('id', id)
      .select('*')
      .maybeSingle();

    if (error) return NextResponse.json({ error: `Could not update request: ${error.message}` }, { status: 500 });
    return NextResponse.json({
      request: updated,
      emailSent: false,
      warning:
        'Request marked as Added, but no valid email address was provided by the user — no coupon or email was sent.',
    });
  }

  // Reuse previously generated coupon if retrying email; otherwise create a new 15% one-time coupon.
  let couponCode = existingCouponCode;
  let couponId = existingCouponId;
  let missingSchemaNotice = false;

  if (!couponCode) {
    try {
      const created = await createUniqueRewardCoupon(supabase, recipientEmail);
      couponCode = created.code;
      couponId = created.id;
      if (created.missingRestrictedColumn) missingSchemaNotice = true;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not create reward coupon.';
      console.error('reward coupon creation failed', message);
      return NextResponse.json({ error: `Could not create reward coupon: ${message}` }, { status: 500 });
    }
  }

  const preEmailUpdate = await safeUpdateRequest(
    supabase,
    id,
    { status: 'added', coupon_code: couponCode, coupon_id: couponId },
    { status: 'added' }
  );
  if (preEmailUpdate.error) {
    return NextResponse.json({ error: `Could not update request: ${preEmailUpdate.error.message}` }, { status: 500 });
  }
  if (preEmailUpdate.missingTrackingColumns) missingSchemaNotice = true;

  const emailResult = await sendProductRequestAddedEmail({
    to: recipientEmail,
    productName: existing.product_name,
    couponCode,
  });

  if (emailResult.sent) {
    const finalUpdate = await safeUpdateRequest(
      supabase,
      id,
      {
        status: 'added',
        coupon_code: couponCode,
        coupon_id: couponId,
        email_sent_at: new Date().toISOString(),
        email_sent_to: recipientEmail,
        email_error: null,
      },
      { status: 'added' }
    );

    const schemaHint = missingSchemaNotice
      ? ' (Run RUN_THIS_IN_SUPABASE_0024.sql to persist reward tracking and email lock.)'
      : '';

    return NextResponse.json({
      request: finalUpdate.data ?? preEmailUpdate.data,
      couponCode,
      emailSent: true,
      emailTo: recipientEmail,
      message: `Request marked as added. 15% coupon (${couponCode}) created and emailed to ${recipientEmail}.${schemaHint}`,
    });
  }

  const failUpdate = await safeUpdateRequest(
    supabase,
    id,
    {
      status: 'added',
      coupon_code: couponCode,
      coupon_id: couponId,
      email_error: emailResult.error ?? 'Unknown email error',
    },
    { status: 'added' }
  );

  return NextResponse.json({
    request: failUpdate.data ?? preEmailUpdate.data,
    couponCode,
    emailSent: false,
    emailTo: recipientEmail,
    warning: `Request marked as added and 15% coupon (${couponCode}) was created, but the email could not be sent: ${emailResult.error ?? 'Unknown error'}${
      missingSchemaNotice ? ' (Also run RUN_THIS_IN_SUPABASE_0024.sql.)' : ''
    }`,
  });
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) return NextResponse.json({ error: 'Invalid ID.' }, { status: 400 });

  const session = await getAdminSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const rl = await checkRateLimit(`admin-requests-delete:${session.userId}`, 30, 60, { failClosed: true });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSeconds);

  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from('product_requests')
    .delete()
    .eq('id', id)
    .select('id')
    .maybeSingle();

  if (error) return NextResponse.json({ error: 'Could not delete request.' }, { status: 500 });
  if (!data) return NextResponse.json({ error: 'Request not found.' }, { status: 404 });

  return NextResponse.json({ ok: true });
}
