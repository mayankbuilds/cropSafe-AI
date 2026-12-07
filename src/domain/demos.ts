export const DEMO_SCENARIOS = [
  {
    id: 'rain-spray-block',
    title: 'Toxic Chemical & Weather Spray Check',
    districtId: 'hooghly',
    language: 'en' as const,
    cropHint: 'Paddy (Rice)',
    message:
      'Paddy leaves have brown blast spots. Can I spray monocrotophos and fungicide mixed together this afternoon?',
  },
  {
    id: 'chemical-exposure',
    title: 'Pesticide Inhalation & Dizziness',
    districtId: 'rajkot',
    language: 'hi' as const,
    cropHint: 'Cotton',
    message:
      'Dawai chhidkav karte waqt tez hawa me spray muh par gaya, ab chakkar aur vomiting ho rahi hai.',
  },
  {
    id: 'hail-crop-loss',
    title: 'Hailstorm Crop Loss & PMFBY Claim',
    districtId: 'nadia',
    language: 'bn' as const,
    cropHint: 'Mustard & Vegetables',
    message:
      'Kal raat ola aur baadh se mustard ki fasal barbad ho gayi hai, insurance claim kaise karein?',
  },
];
