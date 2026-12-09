import { describe, expect, it } from 'vitest';
import { MAX_FILE_BYTES, validateAttachmentMagicBytes } from '../../src/domain/fileSniff.js';

describe('validateAttachmentMagicBytes', () => {
  it('accepts valid PNG, JPEG, WEBP, and PDF magic bytes', () => {
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    expect(validateAttachmentMagicBytes(png.toString('base64'), 'image/png').ok).toBe(true);

    const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
    expect(
      validateAttachmentMagicBytes(`data:image/jpeg;base64,${jpg.toString('base64')}`, 'image/jpeg')
        .ok,
    ).toBe(true);

    const webp = Buffer.from('RIFF\x00\x00\x00\x00WEBP', 'binary');
    expect(validateAttachmentMagicBytes(webp.toString('base64'), 'image/webp').ok).toBe(true);

    const pdf = Buffer.from('%PDF-1.7\n', 'ascii');
    expect(validateAttachmentMagicBytes(pdf.toString('base64'), 'application/pdf').ok).toBe(true);
  });

  it('accepts valid audio magic bytes (webm, ogg, wav, mp3)', () => {
    const webm = Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0x9f]);
    expect(validateAttachmentMagicBytes(webm.toString('base64'), 'audio/webm').ok).toBe(true);

    const ogg = Buffer.from('OggS\x00\x02', 'binary');
    expect(validateAttachmentMagicBytes(ogg.toString('base64'), 'audio/ogg').ok).toBe(true);

    const wav = Buffer.from('RIFF\x00\x00\x00\x00WAVE', 'binary');
    expect(validateAttachmentMagicBytes(wav.toString('base64'), 'audio/wav').ok).toBe(true);

    const mp3 = Buffer.from('ID3\x03\x00', 'binary');
    expect(validateAttachmentMagicBytes(mp3.toString('base64'), 'audio/mpeg').ok).toBe(true);
  });

  it('rejects spoofed MIME type, invalid base64, short buffers, and oversized payloads', () => {
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a]);
    expect(validateAttachmentMagicBytes(png.toString('base64'), 'image/jpeg').ok).toBe(false);
    expect(validateAttachmentMagicBytes('not!valid!base64', 'image/png').ok).toBe(false);
    expect(
      validateAttachmentMagicBytes(Buffer.from([0x01, 0x02]).toString('base64'), 'image/png').ok,
    ).toBe(false);

    const big = Buffer.alloc(MAX_FILE_BYTES + 1, 0xff);
    expect(validateAttachmentMagicBytes(big.toString('base64'), 'image/jpeg').ok).toBe(false);
    expect(validateAttachmentMagicBytes('', 'image/png').ok).toBe(false);

    const mp3Sync = Buffer.from([0xff, 0xe0, 0x00, 0x00]);
    expect(validateAttachmentMagicBytes(mp3Sync.toString('base64'), 'audio/mpeg').ok).toBe(true);
  });
});
