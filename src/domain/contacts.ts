export type ContactKey = 'KCC' | 'PMFBY' | 'NPIC' | 'ERSS' | 'AMBULANCE';

export interface VerifiedContact {
  key: ContactKey;
  name: string;
  number: string;
  telUri: string;
  hours: string;
  purpose: string;
}

/**
 * Verified Indian agricultural, insurance, poison-control, and emergency helplines.
 * The AI model never supplies phone numbers; only keys are resolved here.
 */
export const VERIFIED_CONTACTS: Record<ContactKey, VerifiedContact> = {
  KCC: {
    key: 'KCC',
    name: 'Kisan Call Center (Govt. of India)',
    number: '1800-180-1551',
    telUri: 'tel:18001801551',
    hours: '6:00 AM – 10:00 PM (All 7 Days)',
    purpose: 'Free agronomy & pest guidance in 22 Indian languages',
  },
  PMFBY: {
    key: 'PMFBY',
    name: 'PMFBY Crop Insurance Helpline (KRPH)',
    number: '14447',
    telUri: 'tel:14447',
    hours: 'Support Portal & Helpline',
    purpose: 'Report crop loss within 72 hours for insurance claim',
  },
  NPIC: {
    key: 'NPIC',
    name: 'National Poisons Information Centre (AIIMS)',
    number: '1800-116-117',
    telUri: 'tel:1800116117',
    hours: '24×7 Toll-Free',
    purpose: 'Immediate guidance for pesticide or chemical exposure',
  },
  AMBULANCE: {
    key: 'AMBULANCE',
    name: 'Emergency Medical Ambulance',
    number: '108',
    telUri: 'tel:108',
    hours: '24×7 Toll-Free',
    purpose: 'Urgent medical transport for poisoning or heatstroke',
  },
  ERSS: {
    key: 'ERSS',
    name: 'National Emergency Response (ERSS)',
    number: '112',
    telUri: 'tel:112',
    hours: '24×7 Toll-Free',
    purpose: 'Unified disaster, fire, police, and medical emergency',
  },
};

const ALLOWED_NUMBERS = new Set(
  Object.values(VERIFIED_CONTACTS).map((c) => c.number.replaceAll('-', '')),
);

export function resolveVerifiedContacts(keys: ContactKey[]): VerifiedContact[] {
  const unique = Array.from(new Set(keys));
  return unique.map((k) => VERIFIED_CONTACTS[k]);
}

/**
 * Redacts any 6+ digit phone-like sequence not present in the verified directory
 * so hallucinated phone numbers never reach the farmer.
 */
export function redactUnverifiedPhones(text: string): string {
  return text.replace(/(?:\+?\d[\d\s-]{5,14}\d)/g, (match) => {
    const digits = match.replace(/\D/g, '');
    if (ALLOWED_NUMBERS.has(digits) || ALLOWED_NUMBERS.has(digits.replace(/^91/, ''))) {
      return match;
    }
    return '[unverified number removed — use verified directory]';
  });
}
