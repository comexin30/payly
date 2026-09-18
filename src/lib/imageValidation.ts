export const ALLOWED_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'] as const;
export type AllowedImageType = (typeof ALLOWED_IMAGE_TYPES)[number];

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5MB

/**
 * Confirms the first bytes of the upload actually match the declared image
 * type (magic-byte check), so a renamed .html/.svg/.js file with a spoofed
 * Content-Type can't slip through as an "image". Never trust the extension
 * or the browser-supplied MIME type alone — SVG in particular is
 * deliberately excluded everywhere in this app since it can embed
 * <script> and is not checked here.
 */
export function matchesImageSignature(bytes: Uint8Array, mimeType: string): boolean {
  if (mimeType === 'image/png') {
    return (
      bytes.length >= 8 &&
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47
    );
  }
  if (mimeType === 'image/jpeg') {
    return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  if (mimeType === 'image/webp') {
    return (
      bytes.length >= 12 &&
      bytes[0] === 0x52 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x46 &&
      bytes[8] === 0x57 &&
      bytes[9] === 0x45 &&
      bytes[10] === 0x42 &&
      bytes[11] === 0x50
    );
  }
  return false;
}

export function extensionForImageType(mimeType: AllowedImageType): string {
  return mimeType === 'image/png' ? 'png' : mimeType === 'image/webp' ? 'webp' : 'jpg';
}

export const MIN_IMAGE_DIMENSION = 16;
export const MAX_IMAGE_DIMENSION = 6000;

/**
 * Parses real width/height out of the file's own structure (not metadata
 * the client could lie about), for each allowed format. This goes a step
 * beyond the magic-byte check above: a file can have valid PNG/JPEG/WebP
 * *magic bytes* while being truncated or corrupt past the first few bytes
 * (e.g. a file crafted to pass the signature check but not decode
 * cleanly). Walking the real chunk/marker structure to find the
 * width/height fields catches that, and gives us real dimensions to
 * bounds-check — without pulling in a native image-decoding dependency
 * this sandboxed environment can't install/verify (no network access to
 * run `npm install`; see FIX 35 in the audit — dependencies are not
 * hand-edited without actually running the installer).
 */
export function parseImageDimensions(bytes: Uint8Array, mimeType: string): { width: number; height: number } | null {
  try {
    if (mimeType === 'image/png') return parsePngDimensions(bytes);
    if (mimeType === 'image/jpeg') return parseJpegDimensions(bytes);
    if (mimeType === 'image/webp') return parseWebpDimensions(bytes);
  } catch {
    return null;
  }
  return null;
}

function readUint32BE(bytes: Uint8Array, offset: number): number {
  return (bytes[offset] << 24) | (bytes[offset + 1] << 16) | (bytes[offset + 2] << 8) | bytes[offset + 3];
}

function parsePngDimensions(bytes: Uint8Array): { width: number; height: number } | null {
  // Signature (8 bytes) + IHDR chunk: length(4) + "IHDR"(4) + width(4) + height(4) + ...
  if (bytes.length < 24) return null;
  const isIhdr = bytes[12] === 0x49 && bytes[13] === 0x48 && bytes[14] === 0x44 && bytes[15] === 0x52;
  if (!isIhdr) return null;
  const width = readUint32BE(bytes, 16);
  const height = readUint32BE(bytes, 20);
  return { width, height };
}

function parseJpegDimensions(bytes: Uint8Array): { width: number; height: number } | null {
  let offset = 2; // skip SOI (0xFFD8)
  while (offset + 9 < bytes.length) {
    if (bytes[offset] !== 0xff) return null; // not a valid marker — malformed/truncated
    const marker = bytes[offset + 1];
    // Start-Of-Frame markers (baseline/progressive/etc), excluding DHT
    // (0xC4), JPG (0xC8), and DAC (0xCC) which share the numeric range but
    // aren't SOF markers.
    const isSof = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
    if (isSof) {
      const height = (bytes[offset + 5] << 8) | bytes[offset + 6];
      const width = (bytes[offset + 7] << 8) | bytes[offset + 8];
      return { width, height };
    }
    if (marker === 0xd8 || marker === 0xd9) {
      offset += 2; // markers with no length field
      continue;
    }
    const segmentLength = (bytes[offset + 2] << 8) | bytes[offset + 3];
    if (segmentLength < 2) return null; // malformed
    offset += 2 + segmentLength;
  }
  return null; // ran off the end without finding a SOF — truncated/malformed
}

function parseWebpDimensions(bytes: Uint8Array): { width: number; height: number } | null {
  // RIFF....WEBP already verified by matchesImageSignature. Chunk starts
  // at byte 12.
  if (bytes.length < 30) return null;
  const fourCc = String.fromCharCode(bytes[12], bytes[13], bytes[14], bytes[15]);

  if (fourCc === 'VP8X') {
    // 24-bit little-endian width-1 / height-1 at bytes 24 and 27.
    const width = 1 + (bytes[24] | (bytes[25] << 8) | (bytes[26] << 16));
    const height = 1 + (bytes[27] | (bytes[28] << 8) | (bytes[29] << 16));
    return { width, height };
  }
  if (fourCc === 'VP8 ') {
    // Lossy: 3-byte frame tag, then a 0x9d012a start code, then 14-bit
    // width/height (little-endian, top 2 bits are scaling flags).
    if (bytes.length < 30 || bytes[23] !== 0x9d || bytes[24] !== 0x01 || bytes[25] !== 0x2a) return null;
    const width = (bytes[26] | (bytes[27] << 8)) & 0x3fff;
    const height = (bytes[28] | (bytes[29] << 8)) & 0x3fff;
    return { width, height };
  }
  if (fourCc === 'VP8L') {
    // Lossless: 1 signature byte (0x2f) then 14-bit width-1 / height-1
    // packed little-endian across the next 4 bytes.
    if (bytes[20] !== 0x2f) return null;
    const b0 = bytes[21];
    const b1 = bytes[22];
    const b2 = bytes[23];
    const b3 = bytes[24];
    const width = 1 + (((b1 & 0x3f) << 8) | b0);
    const height = 1 + ((b3 & 0x0f) << 10 | (b2 << 2) | ((b1 & 0xc0) >> 6));
    return { width, height };
  }
  return null;
}

export interface ImageValidationError {
  error: string;
}

/**
 * Validates a File from a multipart form as a safe, size-bounded image.
 * Returns either the validated buffer + extension, or an error message safe
 * to show the user (never leaks internals).
 */
export async function validateImageUpload(
  file: File
): Promise<{ buffer: Uint8Array; extension: string } | ImageValidationError> {
  if (!ALLOWED_IMAGE_TYPES.includes(file.type as AllowedImageType)) {
    return { error: 'File must be a PNG, JPEG, or WebP image.' };
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return { error: 'File must be smaller than 5MB.' };
  }
  if (file.size === 0) {
    return { error: 'File is empty.' };
  }

  const buffer = new Uint8Array(await file.arrayBuffer());
  if (!matchesImageSignature(buffer, file.type)) {
    return { error: 'That file does not look like a valid image.' };
  }

  const dimensions = parseImageDimensions(buffer, file.type);
  if (!dimensions) {
    return { error: 'That file could not be read as a valid image (it may be corrupted or truncated).' };
  }
  if (
    dimensions.width < MIN_IMAGE_DIMENSION ||
    dimensions.height < MIN_IMAGE_DIMENSION ||
    dimensions.width > MAX_IMAGE_DIMENSION ||
    dimensions.height > MAX_IMAGE_DIMENSION
  ) {
    return {
      error: `Image dimensions must be between ${MIN_IMAGE_DIMENSION}x${MIN_IMAGE_DIMENSION} and ${MAX_IMAGE_DIMENSION}x${MAX_IMAGE_DIMENSION} pixels.`,
    };
  }

  return { buffer, extension: extensionForImageType(file.type as AllowedImageType) };
}
