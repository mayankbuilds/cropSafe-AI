import { renderActionCard } from './card.js';
import { bindStandaloneChatControls, sendStandaloneChatMessage } from './cardChat.js';
import { loadSavedHistory } from './history.js';
import { applyUiTranslations } from './i18n.js';
import { bindLocationControls, populateDistricts, refreshWeather } from './location.js';
import { bindMediaControls } from './media.js';

/** @type {import('./types.js').AppState} */
const state = {
  language: 'en',
  demos: [],
  attachments: [],
  currentCard: null,
  customLocation: null,
  mediaRecorder: null,
  audioChunks: [],
};

const districtSelect = /** @type {HTMLSelectElement | null} */ (
  document.getElementById('districtSelect')
);
const weatherBanner = document.getElementById('weatherBanner');
const cropInput = /** @type {HTMLInputElement | null} */ (document.getElementById('cropInput'));
const messageInput = /** @type {HTMLTextAreaElement | null} */ (
  document.getElementById('messageInput')
);
const fileInput = /** @type {HTMLInputElement | null} */ (document.getElementById('fileInput'));
const formStatus = document.getElementById('formStatus');
const cardOutput = document.getElementById('cardOutput');
const historyBox = document.getElementById('historyBox');
const fontToggleBtn = /** @type {HTMLButtonElement | null} */ (
  document.getElementById('fontToggleBtn')
);
const voiceBtn = /** @type {HTMLButtonElement | null} */ (document.getElementById('voiceBtn'));
const analyzeForm = /** @type {HTMLFormElement | null} */ (document.getElementById('analyzeForm'));
const navWorkspaceBtn = document.getElementById('navWorkspaceBtn');
const navAssistantBtn = document.getElementById('navAssistantBtn');
const workspaceView = document.getElementById('workspaceView');
const assistantView = document.getElementById('assistantView');
const standaloneChatThread = document.getElementById('standaloneChatThread');
const standaloneChatForm = /** @type {HTMLFormElement | null} */ (
  document.getElementById('standaloneChatForm')
);
const standaloneChatInput = /** @type {HTMLInputElement | null} */ (
  document.getElementById('standaloneChatInput')
);

/** @param {import('./types.js').ActionCardData} card */
function renderCard(card) {
  renderActionCard(card, { cardOutput, historyBox, state, onRerender: renderCard });
}

/** @param {import('./types.js').LanguageCode} lang */
function setLanguage(lang) {
  state.language = lang;
  applyUiTranslations(lang, state, voiceBtn, analyzeForm);
  if (state.currentCard) {
    renderCard(state.currentCard);
  }
}

/** @param {'workspace' | 'assistant'} view */
function switchView(view) {
  if (!workspaceView || !assistantView) {
    return;
  }
  const isAssistant = view === 'assistant';
  workspaceView.hidden = isAssistant;
  assistantView.hidden = !isAssistant;
  if (navWorkspaceBtn) {
    navWorkspaceBtn.classList.toggle('active', !isAssistant);
  }
  if (navAssistantBtn) {
    navAssistantBtn.classList.toggle('active', isAssistant);
  }
}

/** @param {string} demoId */
async function runDemo(demoId) {
  const demo = state.demos.find((d) => d.id === demoId);
  if (!demo) {
    return;
  }
  switchView('workspace');
  state.customLocation = null;
  state.attachments = [];
  if (fileInput) {
    fileInput.value = '';
  }
  if (districtSelect) {
    districtSelect.value = demo.districtId;
  }
  if (cropInput) {
    cropInput.value = demo.cropHint;
  }
  if (messageInput) {
    messageInput.value = demo.message;
  }
  setLanguage(demo.language);
  await refreshWeather(weatherBanner, demo.districtId);
  if (formStatus) {
    formStatus.textContent = 'Demo loaded. Click "Verify & Generate Action Card" to analyze.';
  }
}

const MIN_MESSAGE_LENGTH = 3;

/** @param {string} text */
function setFormStatus(text) {
  if (formStatus) {
    formStatus.textContent = text;
  }
}

/** @param {string} message */
function buildAnalyzePayload(message) {
  return {
    districtId: districtSelect?.value || 'nadia',
    message,
    language: state.language,
    cropHint: cropInput?.value.trim() || undefined,
    attachments: state.attachments.length > 0 ? state.attachments : undefined,
    locationOverride: state.customLocation || undefined,
  };
}

function resolveIntakeMessage() {
  const rawMessage = messageInput?.value.trim() || '';
  if (rawMessage) {
    return rawMessage;
  }
  if (state.attachments.length > 0) {
    return 'Analyze attached crop leaf, pesticide bottle photo, or voice note for safety and weather risks.';
  }
  return '';
}

async function submitAnalysis() {
  const message = resolveIntakeMessage();
  if (message.length < MIN_MESSAGE_LENGTH) {
    setFormStatus('Please enter a message or attach a photo/voice note.');
    return;
  }
  setFormStatus('Analyzing input and live weather...');
  const res = await fetch('/api/analyze', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(buildAnalyzePayload(message)),
  });
  const data =
    /** @type {{ actionCard?: import('./types.js').ActionCardData, message?: string, error?: string }} */ (
      await res.json()
    );
  if (!res.ok || !data.actionCard) {
    setFormStatus(`Error: ${data.message || data.error}`);
    return;
  }
  setFormStatus('Verified Action Card ready.');
  renderCard(data.actionCard);
}

/** @param {string} messageText */
function sendStandaloneChat(messageText) {
  return sendStandaloneChatMessage(
    {
      thread: standaloneChatThread,
      districtId: districtSelect?.value || 'nadia',
      state,
    },
    messageText,
  );
}

/**
 * @param {string | null} qDistrict
 * @param {string | null} qMsg
 */
async function applyQueryPrompt(qDistrict, qMsg) {
  if (qDistrict && districtSelect) {
    districtSelect.value = qDistrict;
  }
  if (qMsg && messageInput) {
    messageInput.value = qMsg;
  }
  await refreshWeather(weatherBanner, districtSelect?.value || 'nadia');
  if (qMsg) {
    await submitAnalysis();
  }
}

/** @param {URLSearchParams} params */
async function applyInitialQueryParams(params) {
  if (params.get('view') === 'assistant') {
    switchView('assistant');
  }
  const demoParam = params.get('demo');
  if (demoParam) {
    await runDemo(demoParam);
    return;
  }
  const qDistrict = params.get('district');
  const qMsg = params.get('q');
  if (qDistrict || qMsg) {
    await applyQueryPrompt(qDistrict, qMsg);
    return;
  }
  if (districtSelect?.value) {
    await refreshWeather(weatherBanner, districtSelect.value);
  }
}

async function loadInitialData() {
  const [distRes, demoRes] = await Promise.all([fetch('/api/districts'), fetch('/api/demos')]);
  const distData =
    /** @type {{ districts?: Array<{ id: string, name: string, state: string }> }} */ (
      await distRes.json()
    );
  const demoData = /** @type {{ demos?: import('./types.js').DemoScenario[] }} */ (
    await demoRes.json()
  );
  state.demos = demoData.demos || [];
  populateDistricts(districtSelect, distData.districts || []);
  await applyInitialQueryParams(new URLSearchParams(window.location.search));
}

loadSavedHistory(historyBox, renderCard);
bindLocationControls({
  districtSelect,
  weatherBanner,
  locationSearchInput: /** @type {HTMLInputElement | null} */ (
    document.getElementById('locationSearchInput')
  ),
  locationSearchBtn: /** @type {HTMLButtonElement | null} */ (
    document.getElementById('locationSearchBtn')
  ),
  gpsLocationBtn: /** @type {HTMLButtonElement | null} */ (
    document.getElementById('gpsLocationBtn')
  ),
  locationResults: document.getElementById('locationResults'),
  state,
});
bindMediaControls({ fileInput, voiceBtn, formStatus, state });

document.querySelectorAll('[data-lang]').forEach((b) =>
  b.addEventListener('click', () => {
    const lang = b.getAttribute('data-lang');
    if (lang === 'en' || lang === 'hi' || lang === 'bn') {
      setLanguage(lang);
    }
  }),
);
document.querySelectorAll('[data-demo]').forEach((b) =>
  b.addEventListener('click', () => {
    const id = b.getAttribute('data-demo');
    if (id) {
      runDemo(id);
    }
  }),
);
fontToggleBtn?.addEventListener('click', () => {
  fontToggleBtn.setAttribute(
    'aria-pressed',
    String(document.documentElement.classList.toggle('font-lg')),
  );
});
navWorkspaceBtn?.addEventListener('click', () => switchView('workspace'));
navAssistantBtn?.addEventListener('click', () => switchView('assistant'));
bindStandaloneChatControls({
  form: standaloneChatForm,
  input: standaloneChatInput,
  onSend: sendStandaloneChat,
  onOpenAssistant: () => switchView('assistant'),
});
analyzeForm?.addEventListener('submit', (e) => {
  e.preventDefault();
  submitAnalysis();
});
loadInitialData();
