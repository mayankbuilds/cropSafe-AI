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

  it.each([
    ['KCC', '1800-180-1551'],
    ['PMFBY', '14447'],
    ['NPIC', '1800-116-117'],
    ['AMBULANCE', '108'],
    ['ERSS', '112'],
  ] as const)('verifies official Indian helpline %s (%s)', (key, number) => {
    const [contact] = resolveVerifiedContacts([key]);
    expect(contact?.number).toBe(number);
    expect(contact?.telUri).toBe(`tel:${number.replace(/-/g, '')}`);
  });
});
