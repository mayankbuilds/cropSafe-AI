export const UI_LABELS = {
  en: {
    pageTitle: 'Triage Workspace',
    intakeHeading: '1. Messy Farmer Intake',
    cardHeading: '2. Verified Action Card',
    assistantHeading: 'CropSafe AI Agronomy & Safety Assistant',
    districtLabel: 'District (Live Weather Auto-Fetched)',
    cropLabel: 'Crop / Context (Optional)',
    messageLabel: 'Describe Issue (Optional if photo/voice attached)',
    fileLabel: 'Attach Leaf / Bottle Photo, PDF, or Audio (up to 4)',
    submitBtn: 'Verify & Generate Action Card',
    voiceBtn: 'Record Voice Note',
    riskGateText:
      'Safety Risk Gate (422 Protected): Review hazards below and acknowledge before acting.',
    ackBtnText: 'I Acknowledge Safety Warning & Confirm',
  },
  hi: {
    pageTitle: 'ट्राइएज कार्यक्षेत्र',
    intakeHeading: '1. किसान इनपुट (फोटो / आवाज़ / संदेश)',
    cardHeading: '2. सत्यापित एक्शन कार्ड',
    assistantHeading: 'क्रॉपसेफ एआई कृषि और सुरक्षा सहायक',
    districtLabel: 'जिला (लाइव मौसम स्वतः प्राप्त)',
    cropLabel: 'फसल / संदर्भ (वैकल्पिक)',
    messageLabel: 'समस्या लिखें (फोटो/आवाज़ होने पर वैकल्पिक)',
    fileLabel: 'पत्ती / बोतल की फोटो, PDF, या ऑडियो संलग्न करें (अधिकतम 4)',
    submitBtn: 'सत्यापित करें और एक्शन कार्ड बनाएं',
    voiceBtn: 'आवाज़ रिकॉर्ड करें',
    riskGateText: 'सुरक्षा जोखिम गेट (422 सुरक्षित): आगे बढ़ने से पहले नीचे दिए गए खतरों को स्वीकार करें।',
    ackBtnText: 'मैं सुरक्षा चेतावनी स्वीकार और पुष्टि करता/करती हूँ',
  },
  bn: {
    pageTitle: 'ট্রায়াজ ওয়ার্কস্পেস',
    intakeHeading: '১. কৃষকের ইনপুট (ছবি / ভয়েস / বার্তা)',
    cardHeading: '২. যাচাইকৃত অ্যাকশন কার্ড',
    assistantHeading: 'ক্রপসেফ এআই কৃষি ও সুরক্ষা সহায়ক',
    districtLabel: 'জেলা (লাইভ আবহাওয়া স্বয়ংক্রিয়)',
    cropLabel: 'ফসল / প্রসঙ্গ (ঐচ্ছিক)',
    messageLabel: 'সমস্যার বিবরণ লিখুন (ছবি/ভয়েস থাকলে ঐচ্ছিক)',
    fileLabel: 'পাতা / বোতলের ছবি, PDF, বা অডিও যুক্ত করুন (সর্বোচ্চ ৪টি)',
    submitBtn: 'যাচাই করুন ও অ্যাকশন কার্ড তৈরি করুন',
    voiceBtn: 'ভয়েস নোট রেকর্ড করুন',
    riskGateText: 'সুরক্ষা ঝুঁকি গেট (422 সুরক্ষিত): কাজ করার আগে নিচের ঝুঁকিগুলি পড়ে নিশ্চিত করুন।',
    ackBtnText: 'আমি সুরক্ষা সতর্কতা স্বীকার ও নিশ্চিত করছি',
  },
};

/** @param {Array<[string, string]>} textMap */
function applyLabelMap(textMap) {
  for (const [sel, value] of textMap) {
    const node = document.querySelector(sel);
    if (node) {
      node.textContent = value;
    }
  }
}

/**
 * Update static workspace labels and active language button state.
 * @param {import('./types.js').LanguageCode} lang
 * @param {import('./types.js').AppState} state
 * @param {HTMLButtonElement | null} voiceBtn
 * @param {HTMLFormElement | null} analyzeForm
 */
export function applyUiTranslations(lang, state, voiceBtn, analyzeForm) {
  const t = UI_LABELS[lang] || UI_LABELS.en;
  document.documentElement.lang = lang;
  document.querySelectorAll('[data-lang]').forEach((btn) => {
    btn.classList.toggle('btn-active', btn.getAttribute('data-lang') === lang);
  });
  applyLabelMap([
    ['.page-title', t.pageTitle],
    ['#intake-heading', t.intakeHeading],
    ['#card-heading', t.cardHeading],
    ['#assistant-heading', t.assistantHeading],
    ['label[for="districtSelect"]', t.districtLabel],
    ['label[for="cropInput"]', t.cropLabel],
    ['label[for="messageInput"]', t.messageLabel],
    ['label[for="fileInput"]', t.fileLabel],
  ]);
  const submitBtn = analyzeForm?.querySelector('button[type="submit"]');
  if (submitBtn) {
    submitBtn.textContent = t.submitBtn;
  }
  if (voiceBtn && (!state.mediaRecorder || state.mediaRecorder.state !== 'recording')) {
    voiceBtn.textContent = t.voiceBtn;
  }
}
