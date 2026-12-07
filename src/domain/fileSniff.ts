import type { AllowedMimeType } from './schema.js';

export const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB

/**
 * Decodes base64 (stripping optional data-URL prefix) and verifies the
 * file's magic bytes match the declared MIME type to prevent spoofed uploads.
 */
export function validateAttachmentMagicBytes(
  base64Input: string,
  declaredMime: AllowedMimeType,
): { ok: true; byteLength: number; cleanBase64: string } | { ok: false; reason: string } {
  const cleanBase64 = base64Input.replace(/^data:[^;]+;base64,/, '').trim();
  if (!cleanBase64 || !/^[A-Za-z0-9+/=]+$/.test(cleanBase64)) {
    return { ok: false, reason: 'Invalid base64 encoding' };
  }

  const buf = Buffer.from(cleanBase64, 'base64');
  if (buf.byteLength === 0) {
    return { ok: false, reason: 'Empty file payload' };
  }
  if (buf.byteLength > MAX_FILE_BYTES) {
    return { ok: false, reason: `File exceeds ${MAX_FILE_BYTES} byte limit` };
  }

  if (!matchesMagicBytes(buf, declaredMime)) {
    return { ok: false, reason: `File bytes do not match declared type ${declaredMime}` };
  }

  return { ok: true, byteLength: buf.byteLength, cleanBase64 };
}

function matchesMagicBytes(buf: Buffer, mime: AllowedMimeType): boolean {
  if (buf.byteLength < 4) return false;
  switch (mime) {
    case 'image/jpeg':
      return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
    case 'image/png':
      return buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
    case 'image/webp':
      return (
        buf.byteLength >= 12 &&
        buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
        buf.subarray(8, 12).toString('ascii') === 'WEBP'
      );
    case 'application/pdf':
      return buf.subarray(0, 4).toString('ascii') === '%PDF';
    case 'audio/webm':
      return buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3;
    case 'audio/ogg':
      return buf.subarray(0, 4).toString('ascii') === 'OggS';
    case 'audio/wav':
      return (
        buf.byteLength >= 12 &&
        buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
        buf.subarray(8, 12).toString('ascii') === 'WAVE'
      );
    case 'audio/mpeg':
      return (
        buf.subarray(0, 3).toString('ascii') === 'ID3' ||
        (buf[0] === 0xff && ((buf[1] ?? 0) & 0xe0) === 0xe0)
      );
  }
}
