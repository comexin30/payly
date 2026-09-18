/**
 * Restricts admin-settable image URLs (product photos, branding/logo) to
 * this project's own Supabase Storage public bucket, rather than accepting
 * any `z.string().url()`. Storage URLs come exclusively from our own
 * upload routes (see /api/admin/products/upload, /api/admin/settings/logo)
 * which already validate file content server-side — this closes the gap
 * where the *save* endpoint (admin/products, admin/settings) would
 * otherwise accept an arbitrary attacker- or third-party-hosted URL
 * pasted directly into the request body, which risks dead links, hotlink/
 * defacement style content swaps, and unnecessary trust in a remote host
 * we don't control.
 */
function storageBase(): string | null {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!base) return null;
  return `${base.replace(/\/$/, '')}/storage/v1/object/public/`;
}

export function isOwnStorageUrl(url: string, bucket?: string): boolean {
  const base = storageBase();
  if (!base) return false;
  const prefix = bucket ? `${base}${bucket}/` : base;
  return url.startsWith(prefix);
}

/**
 * Extracts the object path (the part after `.../public/<bucket>/`) from a
 * Supabase Storage public URL, for use with `storage.from(bucket).remove()`.
 * Returns null if the URL isn't one of ours in that bucket.
 */
export function storageObjectPath(url: string, bucket: string): string | null {
  const base = storageBase();
  if (!base) return null;
  const prefix = `${base}${bucket}/`;
  if (!url.startsWith(prefix)) return null;
  return url.slice(prefix.length);
}
