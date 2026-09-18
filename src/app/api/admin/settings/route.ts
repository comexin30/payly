import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAdminSession } from '@/lib/auth';
import { checkRateLimit, rateLimitResponse } from '@/lib/rateLimit';
import { createAdminClient } from '@/lib/supabase/admin';
import { invalidateSettingsCache } from '@/lib/settings';
import { dbErrorResponse } from '@/lib/apiError';
import { isOwnStorageUrl, storageObjectPath } from '@/lib/storageUrl';
import { isSafeHttpsUrl } from '@/lib/url';

const schema = z.object({
  brand_name: z.string().min(1).max(80),
  tagline: z.string().min(1).max(160),
  logo_url: z
    .string()
    .url()
    .nullable()
    .optional()
    .refine((url) => !url || isOwnStorageUrl(url, 'branding'), {
      message: 'Logo must be uploaded via the logo uploader.',
    }),
  currency: z.literal('EGP'),
  instapay_username: z.string().trim().max(120),
  // Generic z.string().url() accepts javascript:/data:/file:/arbitrary
  // schemes — this link is shown to customers as a clickable payment
  // instruction at checkout, so it must be restricted to https:// only
  // (spec §19).
  instapay_link: z
    .string()
    .max(2048)
    .refine((v) => v === '' || isSafeHttpsUrl(v), { message: 'InstaPay link must be a valid https:// URL.' }),
  telda_username: z.string().trim().max(120),
  instapay_enabled: z.boolean().default(true),
  telda_enabled: z.boolean().default(true),
  support_email: z.string().email().or(z.literal('')),
  support_whatsapp: z.string().trim().refine((v) => v === '' || /^\d{6,15}$/.test(v), { message: 'Support WhatsApp must contain 6–15 digits only.' }),
  default_fulfillment_time: z.string().max(160),
  terms: z.string().max(20000),
  refund_policy: z.string().max(20000),
  privacy_policy: z.string().max(20000),
  abandoned_order_reminders_enabled: z.boolean().default(true),
  abandoned_order_cancel_hours: z.number().int().min(6).max(168).default(24),
  legal_version: z.string().trim().min(1).max(40),
}).superRefine((value, ctx) => {
  if (value.instapay_enabled && !value.instapay_username) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['instapay_username'], message: 'Enter the InstaPay recipient before enabling InstaPay.' });
  }
  if (value.telda_enabled && !value.telda_username) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['telda_username'], message: 'Enter the Telda recipient before enabling Telda.' });
  }
});

export async function GET() {
  const session = await getAdminSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const rl = await checkRateLimit(`admin-settings-read:${session.userId}`, 120, 60, { failClosed: true });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSeconds);

  const supabase = createAdminClient();
  const { data, error } = await supabase.from('settings').select('*').eq('id', 1).single();
  if (error) return dbErrorResponse('admin settings read', error, 'Could not load settings.', { status: 500 });
  return NextResponse.json({ settings: data });
}

export async function PATCH(req: NextRequest) {
  const session = await getAdminSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const rl = await checkRateLimit(`admin-settings-write:${session.userId}`, 20, 60, { failClosed: true });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSeconds);

  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid settings.', issues: parsed.error.flatten() }, { status: 400 });
  }

  const supabase = createAdminClient();

  let previousLogoUrl: string | null = null;
  if (parsed.data.logo_url !== undefined) {
    const { data: existing } = await supabase.from('settings').select('logo_url').eq('id', 1).maybeSingle();
    previousLogoUrl = existing?.logo_url ?? null;
  }

  const { error } = await supabase.from('settings').update(parsed.data).eq('id', 1);
  if (error) return dbErrorResponse('admin settings update', error, 'Could not update settings.');

  if (previousLogoUrl && previousLogoUrl !== parsed.data.logo_url && isOwnStorageUrl(previousLogoUrl, 'branding')) {
    const oldPath = storageObjectPath(previousLogoUrl, 'branding');
    if (oldPath) {
      const { error: cleanupError } = await supabase.storage.from('branding').remove([oldPath]);
      if (cleanupError) console.error('failed to clean up replaced logo', cleanupError.message);
    }
  }

  invalidateSettingsCache();
  return NextResponse.json({ ok: true });
}
