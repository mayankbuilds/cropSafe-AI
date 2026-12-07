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

const MAGIC_CHECKERS: Record<AllowedMimeType, (buf: Buffer) => boolean> = {
  'image/jpeg': (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  'image/png': (b) => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47,
  'image/webp': (b) =>
    b.byteLength >= 12 &&
    b.subarray(0, 4).toString('ascii') === 'RIFF' &&
    b.subarray(8, 12).toString('ascii') === 'WEBP',
  'application/pdf': (b) => b.subarray(0, 4).toString('ascii') === '%PDF',
  'audio/webm': (b) => b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3,
  'audio/ogg': (b) => b.subarray(0, 4).toString('ascii') === 'OggS',
  'audio/wav': (b) =>
    b.byteLength >= 12 &&
    b.subarray(0, 4).toString('ascii') === 'RIFF' &&
    b.subarray(8, 12).toString('ascii') === 'WAVE',
  'audio/mpeg': (b) =>
    b.subarray(0, 3).toString('ascii') === 'ID3' ||
    (b[0] === 0xff && ((b[1] ?? 0) & 0xe0) === 0xe0),
};

function matchesMagicBytes(buf: Buffer, mime: AllowedMimeType): boolean {
  if (buf.byteLength < 4) return false;
  return MAGIC_CHECKERS[mime](buf);
}
