import { FILE_MAGIC, SECURITY_LIMITS } from './constants.js';
import type { AllowedMimeType } from './schema.js';

export const MAX_FILE_BYTES = SECURITY_LIMITS.MAX_FILE_BYTES;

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

const MAGIC_CHECKERS: Record<AllowedMimeType, (buf: Buffer) => boolean> = {
  'image/jpeg': (b) =>
    b[0] === FILE_MAGIC.JPEG_0 && b[1] === FILE_MAGIC.JPEG_1 && b[2] === FILE_MAGIC.JPEG_2,
  'image/png': (b) =>
    b[0] === FILE_MAGIC.PNG_0 &&
    b[1] === FILE_MAGIC.PNG_1 &&
    b[2] === FILE_MAGIC.PNG_2 &&
    b[3] === FILE_MAGIC.PNG_3,
  'image/webp': (b) =>
    b.byteLength >= FILE_MAGIC.MIN_RIFF_WEBP_BYTES &&
    b.subarray(0, FILE_MAGIC.MIN_HEADER_BYTES).toString('ascii') === 'RIFF' &&
    b.subarray(FILE_MAGIC.RIFF_WEBP_OFFSET, FILE_MAGIC.MIN_RIFF_WEBP_BYTES).toString('ascii') ===
      'WEBP',
  'application/pdf': (b) => b.subarray(0, FILE_MAGIC.MIN_HEADER_BYTES).toString('ascii') === '%PDF',
  'audio/webm': (b) =>
    b[0] === FILE_MAGIC.WEBM_0 &&
    b[1] === FILE_MAGIC.WEBM_1 &&
    b[2] === FILE_MAGIC.WEBM_2 &&
    b[3] === FILE_MAGIC.WEBM_3,
  'audio/ogg': (b) => b.subarray(0, FILE_MAGIC.MIN_HEADER_BYTES).toString('ascii') === 'OggS',
  'audio/wav': (b) =>
    b.byteLength >= FILE_MAGIC.MIN_RIFF_WEBP_BYTES &&
    b.subarray(0, FILE_MAGIC.MIN_HEADER_BYTES).toString('ascii') === 'RIFF' &&
    b.subarray(FILE_MAGIC.RIFF_WEBP_OFFSET, FILE_MAGIC.MIN_RIFF_WEBP_BYTES).toString('ascii') ===
      'WAVE',
  'audio/mpeg': (b) =>
    b.subarray(0, FILE_MAGIC.MIN_JPEG_BYTES).toString('ascii') === 'ID3' ||
    (b[0] === FILE_MAGIC.JPEG_0 &&
      ((b[1] ?? 0) & FILE_MAGIC.JPEG_EXIF_MASK) === FILE_MAGIC.JPEG_EXIF_MASK),
};

function matchesMagicBytes(buf: Buffer, mime: AllowedMimeType): boolean {
  if (buf.byteLength < FILE_MAGIC.MIN_HEADER_BYTES) {
    return false;
  }
  return MAGIC_CHECKERS[mime](buf);
}
