const state = {
  language: 'en',
  demos: [],
  attachments: [],
  currentCard: null,
  customLocation: null,
  mediaRecorder: null,
  audioChunks: [],
};

const districtSelect = document.getElementById('districtSelect');
const weatherBanner = document.getElementById('weatherBanner');
const cropInput = document.getElementById('cropInput');
const messageInput = document.getElementById('messageInput');
const fileInput = document.getElementById('fileInput');
const formStatus = document.getElementById('formStatus');
const cardOutput = document.getElementById('cardOutput');
const fontToggleBtn = document.getElementById('fontToggleBtn');
const voiceBtn = document.getElementById('voiceBtn');
const analyzeForm = document.getElementById('analyzeForm');
const navWorkspaceBtn = document.getElementById('navWorkspaceBtn');
const navAssistantBtn = document.getElementById('navAssistantBtn');
const workspaceView = document.getElementById('workspaceView');
const assistantView = document.getElementById('assistantView');
const standaloneChatThread = document.getElementById('standaloneChatThread');
const standaloneChatForm = document.getElementById('standaloneChatForm');
const standaloneChatInput = document.getElementById('standaloneChatInput');
const locationSearchInput = document.getElementById('locationSearchInput');
const locationSearchBtn = document.getElementById('locationSearchBtn');
const gpsLocationBtn = document.getElementById('gpsLocationBtn');
const locationResults = document.getElementById('locationResults');

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

async function loadInitialData() {
  const [distRes, demoRes] = await Promise.all([fetch('/api/districts'), fetch('/api/demos')]);
  const distData = await distRes.json();
  const demoData = await demoRes.json();
  state.demos = demoData.demos || [];

  districtSelect.textContent = '';
  for (const d of distData.districts || []) {
    const opt = document.createElement('option');
    opt.value = d.id;
    opt.textContent = `${d.name}, ${d.state}`;
    districtSelect.appendChild(opt);
  }

  const params = new URLSearchParams(window.location.search);
  const demoId = params.get('demo');
  const qDistrict = params.get('district');
  const qMsg = params.get('q');
  const viewParam = params.get('view');

  if (viewParam === 'assistant') {
    switchView('assistant');
  }

  if (demoId) {
    await runDemo(demoId);
  } else if (qDistrict || qMsg) {
    if (qDistrict) districtSelect.value = qDistrict;
    if (qMsg) messageInput.value = qMsg;
    await refreshWeather(districtSelect.value);
    if (qMsg) await submitAnalysis();
  } else if (districtSelect.value) {
    await refreshWeather(districtSelect.value);
  }
}

function renderWeatherBanner(w) {
  if (!w) return;
  weatherBanner.textContent = '';
  weatherBanner.appendChild(
    document.createTextNode(
      `Live Weather (${w.districtName}, ${w.state}): ${w.temperatureC}°C · ` +
        `Rain ${w.rainProbabilityPct}% · Wind ${w.windSpeedKmh} km/h (${w.source})`,
    ),
  );
  if (Array.isArray(w.hourlyWindows) && w.hourlyWindows.length > 0) {
    const row = el('div', 'spray-windows');
    for (const slot of w.hourlyWindows) {
      const pill = el('div', `window-pill window-${slot.status}`);
      pill.appendChild(el('strong', '', `${slot.timeLabel}: ${slot.status.toUpperCase()}`));
      pill.appendChild(el('span', '', `${slot.rainPct}% rain · ${slot.windKmh} km/h`));
      row.appendChild(pill);
    }
    weatherBanner.appendChild(row);
  }
}

async function refreshWeather(districtId) {
  weatherBanner.textContent = 'Fetching live weather...';
  const res = await fetch(`/api/weather/${encodeURIComponent(districtId)}`);
  const data = await res.json();
  renderWeatherBanner(data.weather);
}

async function selectCustomLocation(loc) {
  state.customLocation = {
    name: loc.name,
    state: loc.state || 'India',
    latitude: Number(loc.latitude),
    longitude: Number(loc.longitude),
  };
  let opt = districtSelect.querySelector('option[data-custom="true"]');
  if (!opt) {
    opt = document.createElement('option');
    opt.setAttribute('data-custom', 'true');
    districtSelect.prepend(opt);
  }
  opt.value = 'custom';
  opt.textContent = `${state.customLocation.name}, ${state.customLocation.state} (Custom)`;
  districtSelect.value = 'custom';
  if (locationResults) locationResults.textContent = '';

  weatherBanner.textContent = `Fetching live weather for ${state.customLocation.name}...`;
  const q = new URLSearchParams({
    lat: String(state.customLocation.latitude),
    lon: String(state.customLocation.longitude),
    name: state.customLocation.name,
    state: state.customLocation.state,
  });
  const res = await fetch(`/api/weather/coords?${q.toString()}`);
  const data = await res.json();
  renderWeatherBanner(data.weather);
}

async function searchLocations() {
  if (!locationSearchInput || !locationResults) return;
  const query = locationSearchInput.value.trim();
  if (query.length < 2) {
    locationResults.textContent = 'Enter at least 2 characters to search.';
    return;
  }
  locationResults.textContent = 'Searching Indian cities & villages...';
  const res = await fetch(`/api/locations/search?q=${encodeURIComponent(query)}`);
  const data = await res.json();
  const locs = data.locations || [];
  locationResults.textContent = '';
  if (locs.length === 0) {
    locationResults.textContent = 'No matching location found.';
    return;
  }
  for (const loc of locs) {
    const btn = el('button', 'btn', `${loc.name}, ${loc.state}`);
    btn.type = 'button';
    btn.addEventListener('click', () => selectCustomLocation(loc));
    locationResults.appendChild(btn);
  }
}

async function runDemo(demoId) {
  const demo = state.demos.find((d) => d.id === demoId);
  if (!demo) return;
  switchView('workspace');
  state.customLocation = null;
  state.attachments = [];
  fileInput.value = '';
  districtSelect.value = demo.districtId;
  cropInput.value = demo.cropHint;
  messageInput.value = demo.message;
  setLanguage(demo.language);
  await refreshWeather(demo.districtId);
  formStatus.textContent = 'Demo loaded. Click "Verify & Generate Action Card" to analyze.';
}

const UI_LABELS = {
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

function setLanguage(lang) {
  state.language = lang;
  document.documentElement.lang = lang;
  document.querySelectorAll('[data-lang]').forEach((btn) => {
    btn.classList.toggle('btn-active', btn.getAttribute('data-lang') === lang);
  });
  const t = UI_LABELS[lang] || UI_LABELS.en;
  const pageTitle = document.querySelector('.page-title');
  const intakeHeading = document.getElementById('intake-heading');
  const cardHeading = document.getElementById('card-heading');
  const assistantHeading = document.getElementById('assistant-heading');
  const submitBtn = analyzeForm?.querySelector('button[type="submit"]');
  const districtLbl = document.querySelector('label[for="districtSelect"]');
  const cropLbl = document.querySelector('label[for="cropInput"]');
  const msgLbl = document.querySelector('label[for="messageInput"]');
  const fileLbl = document.querySelector('label[for="fileInput"]');
  if (pageTitle) pageTitle.textContent = t.pageTitle;
  if (intakeHeading) intakeHeading.textContent = t.intakeHeading;
  if (cardHeading) cardHeading.textContent = t.cardHeading;
  if (assistantHeading) assistantHeading.textContent = t.assistantHeading;
  if (districtLbl) districtLbl.textContent = t.districtLabel;
  if (cropLbl) cropLbl.textContent = t.cropLabel;
  if (msgLbl) msgLbl.textContent = t.messageLabel;
  if (fileLbl) fileLbl.textContent = t.fileLabel;
  if (submitBtn) submitBtn.textContent = t.submitBtn;
  if (voiceBtn && (!state.mediaRecorder || state.mediaRecorder.state !== 'recording')) {
    voiceBtn.textContent = t.voiceBtn;
  }
  if (state.currentCard) renderCard(state.currentCard);
}

function readAloud(text) {
  if (!('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(text);
  utter.lang = state.language === 'hi' ? 'hi-IN' : state.language === 'bn' ? 'bn-IN' : 'en-IN';
  window.speechSynthesis.speak(utter);
}

function renderCard(card) {
  state.currentCard = card;
  const active = card.translations[state.language] || card.translations.en;
  cardOutput.textContent = '';

  const headerRow = el('div', 'demo-row');
  headerRow.appendChild(el('span', `badge badge-${card.severity}`, `Severity: ${card.severity}`));
  headerRow.appendChild(el('span', 'badge badge-ok', `Grounding: ${card.groundingScorePct}%`));
  headerRow.appendChild(el('span', 'badge badge-ok', `Mode: ${card.mode}`));
  cardOutput.appendChild(headerRow);

  if (card.requiresRiskAck && !card.riskAcknowledged) {
    const t = UI_LABELS[state.language] || UI_LABELS.en;
    const gate = el('div', 'alert alert-critical');
    gate.appendChild(el('strong', '', t.riskGateText));
    const ackBtn = el('button', 'btn btn-danger', t.ackBtnText);
    ackBtn.type = 'button';
    ackBtn.addEventListener('click', async () => {
      await fetch('/api/acknowledge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ actionCardId: card.id, auditHash: card.auditHash }),
      });
      const disp = await fetch('/api/dispatch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          actionCardId: card.id,
          acknowledgeRisk: true,
          auditHash: card.auditHash,
          requiresRiskAck: card.requiresRiskAck,
        }),
      });
      if (disp.ok) {
        card.riskAcknowledged = true;
        renderCard(card);
      }
    });
    gate.appendChild(document.createElement('br'));
    gate.appendChild(ackBtn);
    cardOutput.appendChild(gate);
  }

  const summaryBox = el('div', 'field');
  summaryBox.appendChild(el('h3', '', card.cropOrContext));
  summaryBox.appendChild(el('p', '', active.summary));
  const speakBtn = el('button', 'btn', 'Read Aloud (Audio)');
  speakBtn.type = 'button';
  speakBtn.addEventListener('click', () =>
    readAloud(`${active.summary}. ${active.steps.join('. ')}`),
  );
  summaryBox.appendChild(speakBtn);

  const stepsBox = el('div', 'field bento-mt');
  stepsBox.appendChild(el('h3', '', 'Verified Action Steps'));
  const ol = document.createElement('ol');
  for (const s of active.steps) ol.appendChild(el('li', '', s));
  stepsBox.appendChild(ol);

  const planPanel = el('div', 'tab-panel');
  planPanel.appendChild(summaryBox);
  planPanel.appendChild(stepsBox);

  const safetyPanel = el('div', 'tab-panel');
  safetyPanel.hidden = true;
  if (card.hazards.length > 0) {
    const hBox = el('div', 'field');
    hBox.appendChild(el('h3', '', 'Safety & Weather Checks'));
    for (const h of card.hazards) {
      const box = el('div', `alert alert-${h.severity}`);
      box.appendChild(el('strong', '', h.title));
      box.appendChild(el('p', '', h.detail));
      hBox.appendChild(box);
    }
    safetyPanel.appendChild(hBox);
  }
  if (card.facts && card.facts.length > 0) {
    const factsBox = el('div', 'field');
    factsBox.appendChild(el('h3', '', 'Evidence & Weather Verification'));
    const ul = document.createElement('ul');
    for (const f of card.facts) {
      const li = document.createElement('li');
      li.appendChild(el('span', 'badge badge-ok', f.status));
      li.appendChild(document.createTextNode(` ${f.claim} `));
      if (f.evidenceQuote) {
        li.appendChild(el('small', '', `("${f.evidenceQuote}")`));
      }
      ul.appendChild(li);
    }
    factsBox.appendChild(ul);
    safetyPanel.appendChild(factsBox);
  }
  safetyPanel.appendChild(el('p', 'audit-hash', `SHA-256 Audit Hash: ${card.auditHash}`));

  const helpPanel = el('div', 'tab-panel');
  helpPanel.hidden = true;
  const contactsBox = el('div', 'field');
  contactsBox.appendChild(el('h3', '', 'Verified Indian Helplines'));
  const list = el('div', 'contact-list');
  for (const c of card.contacts) {
    const row = el('div', 'contact-item');
    const left = el('div');
    left.appendChild(el('strong', '', `${c.name} (${c.number})`));
    left.appendChild(el('div', '', `${c.purpose} · ${c.hours}`));
    const link = el('a', 'btn btn-primary', `Call ${c.number}`);
    link.href = c.telUri;
    row.appendChild(left);
    row.appendChild(link);
    list.appendChild(row);
  }
  contactsBox.appendChild(list);
  helpPanel.appendChild(contactsBox);

  const exportRow = el('div', 'demo-row bento-mt');
  const smsBtn = el('button', 'btn', 'Copy SMS Summary');
  smsBtn.type = 'button';
  smsBtn.addEventListener('click', () => navigator.clipboard?.writeText(card.smsText));
  const icsBtn = el('button', 'btn', 'Download .ics Reminder');
  icsBtn.type = 'button';
  icsBtn.addEventListener('click', () => {
    const blob = new Blob([card.icsEvent], { type: 'text/calendar' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'cropsafe-ai-reminder.ics';
    a.click();
  });
  const printBtn = el('button', 'btn', 'Print / Save PDF');
  printBtn.type = 'button';
  printBtn.addEventListener('click', () => window.print());

  const kvkMap = el('a', 'btn', 'Nearest Krishi Kendra (Maps)');
  kvkMap.href = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`Krishi Vigyan Kendra ${card.weather.districtName} ${card.weather.state}`)}`;
  kvkMap.target = '_blank';
  kvkMap.rel = 'noopener noreferrer';

  const hospMap = el('a', 'btn', 'Nearest Hospital (Maps)');
  hospMap.href = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`Government Hospital ${card.weather.districtName} ${card.weather.state}`)}`;
  hospMap.target = '_blank';
  hospMap.rel = 'noopener noreferrer';

  exportRow.appendChild(smsBtn);
  exportRow.appendChild(icsBtn);
  exportRow.appendChild(printBtn);
  exportRow.appendChild(kvkMap);
  exportRow.appendChild(hospMap);
  helpPanel.appendChild(exportRow);

  const chatPanel = el('div', 'tab-panel');
  chatPanel.hidden = true;
  chatPanel.appendChild(buildFollowUpAssistant(card));

  const tabs = [
    { label: 'Action Plan', panel: planPanel },
    { label: `Safety & Evidence (${card.hazards.length})`, panel: safetyPanel },
    { label: `Helplines & Maps (${card.contacts.length})`, panel: helpPanel },
    { label: 'Ask AI', panel: chatPanel },
  ];

  const tabBar = el('div', 'card-tabs');
  tabBar.setAttribute('role', 'tablist');
  tabs.forEach((t, idx) => {
    const btn = el('button', idx === 0 ? 'tab-btn active' : 'tab-btn', t.label);
    btn.type = 'button';
    btn.setAttribute('role', 'tab');
    btn.setAttribute('aria-selected', String(idx === 0));
    btn.addEventListener('click', () => {
      tabBar.querySelectorAll('.tab-btn').forEach((b, i) => {
        b.classList.toggle('active', i === idx);
        b.setAttribute('aria-selected', String(i === idx));
      });
      tabs.forEach((item, i) => {
        item.panel.hidden = i !== idx;
      });
    });
    tabBar.appendChild(btn);
  });

  cardOutput.appendChild(tabBar);
  tabs.forEach((t) => cardOutput.appendChild(t.panel));
  saveToHistory(card);
}

function buildFollowUpAssistant(card) {
  const box = el('div', 'field bento-mt');
  box.appendChild(el('h3', '', 'Ask Follow-Up Assistant'));

  const chips = el('div', 'demo-row');
  const quickPrompts = [
    'Can I use neem oil or organic spray instead?',
    'What PPE gear do I need before spraying?',
    'When is the safest time to spray today?',
  ];
  const chatInput = document.createElement('input');
  chatInput.type = 'text';
  chatInput.placeholder = 'Ask a follow-up question about this crop or weather...';
  chatInput.setAttribute('aria-label', 'Follow-up question');

  const replyBox = el('div', 'weather-banner');
  replyBox.textContent = 'Tap a quick question or type your own follow-up above.';

  async function askQuestion(questionText) {
    const q = questionText.trim();
    if (q.length < 3) return;
    replyBox.textContent = 'Thinking...';
    const res = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        districtId: card.weather.districtId,
        question: q,
        language: state.language,
        contextSummary: card.summary,
      }),
    });
    const data = await res.json();
    replyBox.textContent = res.ok
      ? `${data.reply} (${data.mode})`
      : `Error: ${data.message || data.error}`;
  }

  for (const text of quickPrompts) {
    const chip = el('button', 'btn', text);
    chip.type = 'button';
    chip.addEventListener('click', () => {
      chatInput.value = text;
      askQuestion(text);
    });
    chips.appendChild(chip);
  }
  box.appendChild(chips);

  const row = el('div', 'demo-row');
  row.appendChild(chatInput);
  const askBtn = el('button', 'btn btn-primary', 'Ask AI');
  askBtn.type = 'button';
  askBtn.addEventListener('click', () => askQuestion(chatInput.value));
  row.appendChild(askBtn);
  box.appendChild(row);
  box.appendChild(replyBox);
  return box;
}

const HISTORY_KEY = 'cropsafe_recent_cards';
const historyBox = document.getElementById('historyBox');

function saveToHistory(card) {
  try {
    const existing = JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]');
    const filtered = existing.filter((c) => c.auditHash !== card.auditHash);
    const updated = [card, ...filtered].slice(0, 4);
    localStorage.setItem(HISTORY_KEY, JSON.stringify(updated));
    renderHistory(updated);
  } catch {
    // Ignore storage quota errors
  }
}

function renderHistory(cards) {
  if (!historyBox || !Array.isArray(cards) || cards.length === 0) return;
  historyBox.textContent = '';
  historyBox.appendChild(el('h3', '', 'Recent Triage History'));
  const row = el('div', 'demo-row');
  for (const c of cards) {
    const btn = el('button', 'btn', `${c.cropOrContext} (${c.severity.toUpperCase()})`);
    btn.type = 'button';
    btn.addEventListener('click', () => renderCard(c));
    row.appendChild(btn);
  }
  historyBox.appendChild(row);
}

try {
  renderHistory(JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]'));
} catch {
  // Ignore invalid storage
}

async function submitAnalysis() {
  const rawMessage = messageInput.value.trim();
  const message =
    rawMessage ||
    (state.attachments.length > 0
      ? 'Analyze attached crop leaf, pesticide bottle photo, or voice note for safety and weather risks.'
      : '');
  if (message.length < 3) {
    formStatus.textContent = 'Please enter a message or attach a photo/voice note.';
    return;
  }

  formStatus.textContent = 'Analyzing input and live weather...';
  const payload = {
    districtId: districtSelect.value,
    message,
    language: state.language,
    cropHint: cropInput.value.trim() || undefined,
    attachments: state.attachments.length > 0 ? state.attachments : undefined,
    locationOverride: state.customLocation || undefined,
  };

  const res = await fetch('/api/analyze', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) {
    formStatus.textContent = `Error: ${data.message || data.error}`;
    return;
  }
  formStatus.textContent = 'Verified Action Card ready.';
  renderCard(data.actionCard);
}

districtSelect.addEventListener('change', () => {
  if (districtSelect.value !== 'custom') {
    state.customLocation = null;
  }
  refreshWeather(districtSelect.value);
});
if (locationSearchBtn) {
  locationSearchBtn.addEventListener('click', searchLocations);
}
if (locationSearchInput) {
  locationSearchInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      searchLocations();
    }
  });
}
if (gpsLocationBtn) {
  gpsLocationBtn.addEventListener('click', () => {
    if (!navigator.geolocation) {
      if (locationResults) locationResults.textContent = 'GPS is unavailable in this browser.';
      return;
    }
    if (locationResults) locationResults.textContent = 'Reading GPS coordinates...';
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        selectCustomLocation({
          name: 'My GPS Location',
          state: 'India',
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
        });
      },
      () => {
        if (locationResults) locationResults.textContent = 'GPS permission denied or unavailable.';
      },
      { timeout: 8000 },
    );
  });
}
document
  .querySelectorAll('[data-lang]')
  .forEach((btn) =>
    btn.addEventListener('click', () => setLanguage(btn.getAttribute('data-lang'))),
  );
document
  .querySelectorAll('[data-demo]')
  .forEach((btn) => btn.addEventListener('click', () => runDemo(btn.getAttribute('data-demo'))));
fontToggleBtn.addEventListener('click', () => {
  const isLg = document.documentElement.classList.toggle('font-lg');
  fontToggleBtn.setAttribute('aria-pressed', String(isLg));
});

function normalizeMimeType(rawType) {
  const base = String(rawType || '')
    .split(';')[0]
    .trim()
    .toLowerCase();
  if (base === 'image/jpg') return 'image/jpeg';
  if (base === 'audio/mp3') return 'audio/mpeg';
  return base;
}

async function compressImageIfNeeded(file) {
  const mime = normalizeMimeType(file.type);
  if (!mime.startsWith('image/') || file.size <= 900_000) {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve({ mimeType: mime, dataUrl: String(reader.result) });
      reader.readAsDataURL(file);
    });
  }

  return new Promise((resolve) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const maxDim = 1280;
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        URL.revokeObjectURL(url);
        resolve({ mimeType: 'image/jpeg', dataUrl: canvas.toDataURL('image/jpeg', 0.82) });
        return;
      }
      URL.revokeObjectURL(url);
      const reader = new FileReader();
      reader.onload = () => resolve({ mimeType: mime, dataUrl: String(reader.result) });
      reader.readAsDataURL(file);
    };
    img.src = url;
  });
}

fileInput.addEventListener('change', async () => {
  state.attachments = [];
  const files = Array.from(fileInput.files || []).slice(0, 4);
  for (const file of files) {
    const { mimeType, dataUrl } = await compressImageIfNeeded(file);
    state.attachments.push({ name: file.name, mimeType, base64Data: dataUrl });
  }
  if (state.attachments.length > 0) {
    formStatus.textContent = `${state.attachments.length} file(s) attached and ready.`;
  }
});

voiceBtn.addEventListener('click', async () => {
  if (state.mediaRecorder && state.mediaRecorder.state === 'recording') {
    state.mediaRecorder.stop();
    voiceBtn.textContent = 'Record Voice Note';
    return;
  }
  if (!navigator.mediaDevices?.getUserMedia) {
    formStatus.textContent = 'Voice recording unavailable in this browser.';
    return;
  }
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  state.audioChunks = [];
  const recorder = new MediaRecorder(stream);
  state.mediaRecorder = recorder;
  recorder.ondataavailable = (e) => state.audioChunks.push(e.data);
  recorder.onstop = async () => {
    const blob = new Blob(state.audioChunks, { type: 'audio/webm' });
    const dataUrl = await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.readAsDataURL(blob);
    });
    state.attachments.push({ name: 'voice.webm', mimeType: 'audio/webm', base64Data: dataUrl });
    formStatus.textContent = 'Voice note attached.';
  };
  recorder.start();
  voiceBtn.textContent = 'Stop Recording';
});

function switchView(view) {
  if (!workspaceView || !assistantView) return;
  const isAssistant = view === 'assistant';
  workspaceView.hidden = isAssistant;
  assistantView.hidden = !isAssistant;
  if (navWorkspaceBtn) navWorkspaceBtn.classList.toggle('active', !isAssistant);
  if (navAssistantBtn) navAssistantBtn.classList.toggle('active', isAssistant);
}

async function sendStandaloneChat(messageText) {
  const trimmed = String(messageText || '').trim();
  if (trimmed.length < 3 || !standaloneChatThread) return;

  const userBubble = el('div', 'chat-bubble chat-bubble-user', trimmed);
  standaloneChatThread.appendChild(userBubble);

  const pendingBubble = el('div', 'chat-bubble chat-bubble-ai', 'Thinking...');
  standaloneChatThread.appendChild(pendingBubble);
  standaloneChatThread.scrollTop = standaloneChatThread.scrollHeight;

  try {
    const res = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        districtId: districtSelect?.value || 'nadia',
        question: trimmed,
        language: state.language,
        contextSummary: state.currentCard?.summary
          ? String(state.currentCard.summary).slice(0, 800)
          : undefined,
        locationOverride: state.customLocation || undefined,
      }),
    });
    const data = await res.json();
    pendingBubble.textContent = data.reply || data.error || 'Unable to generate response.';
  } catch {
    pendingBubble.textContent = 'Network error while contacting AI Assistant.';
  }
  standaloneChatThread.scrollTop = standaloneChatThread.scrollHeight;
}

if (navWorkspaceBtn) {
  navWorkspaceBtn.addEventListener('click', () => switchView('workspace'));
}
if (navAssistantBtn) {
  navAssistantBtn.addEventListener('click', () => switchView('assistant'));
}
if (standaloneChatForm && standaloneChatInput) {
  standaloneChatForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const msg = standaloneChatInput.value.trim();
    if (!msg) return;
    standaloneChatInput.value = '';
    await sendStandaloneChat(msg);
  });
}
document.querySelectorAll('[data-quick-chat]').forEach((btn) => {
  btn.addEventListener('click', () => {
    switchView('assistant');
    sendStandaloneChat(btn.getAttribute('data-quick-chat'));
  });
});

analyzeForm.addEventListener('submit', (e) => {
  e.preventDefault();
  submitAnalysis();
});

loadInitialData();
