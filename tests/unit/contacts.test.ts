import { describe, expect, it } from 'vitest';
import {
  VERIFIED_CONTACTS,
  redactUnverifiedPhones,
  resolveVerifiedContacts,
} from '../../src/domain/contacts.js';

describe('contacts directory', () => {
  it('resolves deduplicated verified Indian helplines', () => {
    const resolved = resolveVerifiedContacts(['KCC', 'PMFBY', 'KCC', 'NPIC']);
    expect(resolved.map((c) => c.number)).toEqual(['1800-180-1551', '14447', '1800-116-117']);
    expect(VERIFIED_CONTACTS.AMBULANCE.telUri).toBe('tel:108');
  });

  it('keeps verified numbers and redacts hallucinated phone numbers', () => {
    const text = 'Call 1800-180-1551 or try random agent 9876543210 immediately.';
    const cleaned = redactUnverifiedPhones(text);
    expect(cleaned).toContain('1800-180-1551');
    expect(cleaned).not.toContain('9876543210');
    expect(cleaned).toContain('[unverified number removed');
  });
});
