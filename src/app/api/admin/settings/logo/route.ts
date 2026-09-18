import { NextRequest, NextResponse } from 'next/server';
import { getAdminSession } from '@/lib/auth';
import { createAdminClient } from '@/lib/supabase/admin';
import { checkRateLimit, rateLimitResponse } from '@/lib/rateLimit';
import { validateImageUpload } from '@/lib/imageValidation';
import { isOwnStorageUrl, storageObjectPath } from '@/lib/storageUrl';

/** Admin-only brand/logo upload — same security model as product images. */
export async function POST(req: NextRequest) {
  const session = await getAdminSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const rl = await checkRateLimit(`admin-upload:${session.userId}`, 30, 60, { failClosed: true });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSeconds);

  const form = await req.formData().catch(() => null);
  const file = form?.get('file');
  if (!(file instanceof File)) {
    return NextResponse.json({ error: 'No file provided.' }, { status: 400 });
  }

  const validated = await validateImageUpload(file);
  if ('error' in validated) {
    return NextResponse.json({ error: validated.error }, { status: 400 });
  }

  const supabase = createAdminClient();
  const path = `logo-${crypto.randomUUID()}.${validated.extension}`;

  const { error: uploadError } = await supabase.storage
    .from('branding')
    .upload(path, validated.buffer, { contentType: file.type, upsert: false });

  if (uploadError) {
    console.error('branding upload failed', uploadError.message);
    return NextResponse.json({ error: 'Could not upload the logo. Please try again.' }, { status: 500 });
  }

  const { data: publicUrl } = supabase.storage.from('branding').getPublicUrl(path);
  return NextResponse.json({ url: publicUrl.publicUrl });
}


export async function DELETE(req: NextRequest) {
  const session = await getAdminSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const rl = await checkRateLimit(`admin-logo-delete:${session.userId}`, 30, 60, { failClosed: true });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSeconds);
  const body = await req.json().catch(() => null) as { url?: string } | null;
  const url = body?.url ?? '';
  if (!url || !isOwnStorageUrl(url, 'branding')) return NextResponse.json({ error: 'Invalid upload URL.' }, { status: 400 });
  const supabase = createAdminClient();
  const { data: referenced } = await supabase.from('settings').select('logo_url').eq('logo_url', url).limit(1);
  if (referenced?.length) return NextResponse.json({ error: 'This image is already in use.' }, { status: 409 });
  const path = storageObjectPath(url, 'branding');
  if (!path) return NextResponse.json({ error: 'Invalid upload path.' }, { status: 400 });
  const { error } = await supabase.storage.from('branding').remove([path]);
  if (error) return NextResponse.json({ error: 'Could not clean up upload.' }, { status: 500 });
  return NextResponse.json({ ok: true });
}
