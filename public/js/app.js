import { renderActionCard } from './card.js';
import { loadSavedHistory } from './history.js';
import { applyUiTranslations } from './i18n.js';
import { bindLocationControls, el, refreshWeather } from './location.js';
import { bindMediaControls } from './media.js';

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
const historyBox = document.getElementById('historyBox');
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

function renderCard(card) {
  renderActionCard(card, { cardOutput, historyBox, state, onRerender: renderCard });
}

function setLanguage(lang) {
  state.language = lang;
  applyUiTranslations(lang, state, voiceBtn, analyzeForm);
  if (state.currentCard) renderCard(state.currentCard);
}

function switchView(view) {
  if (!workspaceView || !assistantView) return;
  const isAssistant = view === 'assistant';
  workspaceView.hidden = isAssistant;
  assistantView.hidden = !isAssistant;
  if (navWorkspaceBtn) navWorkspaceBtn.classList.toggle('active', !isAssistant);
  if (navAssistantBtn) navAssistantBtn.classList.toggle('active', isAssistant);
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
  await refreshWeather(weatherBanner, demo.districtId);
  formStatus.textContent = 'Demo loaded. Click "Verify & Generate Action Card" to analyze.';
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
  const res = await fetch('/api/analyze', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      districtId: districtSelect.value,
      message,
      language: state.language,
      cropHint: cropInput.value.trim() || undefined,
      attachments: state.attachments.length > 0 ? state.attachments : undefined,
      locationOverride: state.customLocation || undefined,
    }),
  });
  const data = await res.json();
  if (!res.ok) {
    formStatus.textContent = `Error: ${data.message || data.error}`;
    return;
  }
  formStatus.textContent = 'Verified Action Card ready.';
  renderCard(data.actionCard);
}

async function sendStandaloneChat(messageText) {
  const trimmed = String(messageText || '').trim();
  if (trimmed.length < 3 || !standaloneChatThread) return;
  standaloneChatThread.appendChild(el('div', 'chat-bubble chat-bubble-user', trimmed));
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
  if (params.get('view') === 'assistant') switchView('assistant');
  if (params.get('demo')) {
    await runDemo(params.get('demo'));
  } else if (params.get('district') || params.get('q')) {
    if (params.get('district')) districtSelect.value = params.get('district');
    if (params.get('q')) messageInput.value = params.get('q');
    await refreshWeather(weatherBanner, districtSelect.value);
    if (params.get('q')) await submitAnalysis();
  } else if (districtSelect.value) {
    await refreshWeather(weatherBanner, districtSelect.value);
  }
}

loadSavedHistory(historyBox, renderCard);
bindLocationControls({
  districtSelect,
  weatherBanner,
  locationSearchInput: document.getElementById('locationSearchInput'),
  locationSearchBtn: document.getElementById('locationSearchBtn'),
  gpsLocationBtn: document.getElementById('gpsLocationBtn'),
  locationResults: document.getElementById('locationResults'),
  state,
});
bindMediaControls({ fileInput, voiceBtn, formStatus, state });

document
  .querySelectorAll('[data-lang]')
  .forEach((b) => b.addEventListener('click', () => setLanguage(b.getAttribute('data-lang'))));
document
  .querySelectorAll('[data-demo]')
  .forEach((b) => b.addEventListener('click', () => runDemo(b.getAttribute('data-demo'))));
fontToggleBtn.addEventListener('click', () => {
  fontToggleBtn.setAttribute(
    'aria-pressed',
    String(document.documentElement.classList.toggle('font-lg')),
  );
});
if (navWorkspaceBtn) navWorkspaceBtn.addEventListener('click', () => switchView('workspace'));
if (navAssistantBtn) navAssistantBtn.addEventListener('click', () => switchView('assistant'));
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
