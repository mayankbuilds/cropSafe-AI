import { buildFollowUpAssistant } from './cardChat.js';
import { saveToHistory } from './history.js';
import { UI_LABELS } from './i18n.js';
import { el } from './location.js';

/** @type {Record<string, string>} */
const LANG_LOCALE = { en: 'en-IN', hi: 'hi-IN', bn: 'bn-IN' };

/**
 * @param {string} text
 * @param {import('./types.js').LanguageCode} lang
 */
function readAloud(text, lang) {
  if (!('speechSynthesis' in window)) {
    return;
  }
  window.speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(text);
  utter.lang = LANG_LOCALE[lang] || 'en-IN';
  window.speechSynthesis.speak(utter);
}

/**
 * @param {import('./types.js').ActionCardData} card
 * @param {import('./types.js').AppState} state
 * @param {(card: import('./types.js').ActionCardData) => void} onRerender
 */
function buildRiskGate(card, state, onRerender) {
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
      onRerender(card);
    }
  });
  gate.appendChild(document.createElement('br'));
  gate.appendChild(ackBtn);
  return gate;
}

/**
 * @param {import('./types.js').ActionCardData} card
 * @param {import('./types.js').CardTranslation} active
 * @param {import('./types.js').LanguageCode} lang
 */
function buildPlanPanel(card, active, lang) {
  const summaryBox = el('div', 'field');
  summaryBox.appendChild(el('h3', '', card.cropOrContext));
  summaryBox.appendChild(el('p', '', active.summary));
  const speakBtn = el('button', 'btn', 'Read Aloud (Audio)');
  speakBtn.type = 'button';
  speakBtn.addEventListener('click', () =>
    readAloud(`${active.summary}. ${active.steps.join('. ')}`, lang),
  );
  summaryBox.appendChild(speakBtn);

  const stepsBox = el('div', 'field bento-mt');
  stepsBox.appendChild(el('h3', '', 'Verified Action Steps'));
  const ol = document.createElement('ol');
  for (const s of active.steps) {
    ol.appendChild(el('li', '', s));
  }
  stepsBox.appendChild(ol);

  const panel = el('div', 'tab-panel');
  panel.appendChild(summaryBox);
  panel.appendChild(stepsBox);
  return panel;
}

/** @param {import('./types.js').ActionCardData} card */
function buildFactsSection(card) {
  const factsBox = el('div', 'field');
  factsBox.appendChild(el('h3', '', 'Evidence & Weather Verification'));
  const ul = document.createElement('ul');
  for (const f of card.facts || []) {
    const li = document.createElement('li');
    li.appendChild(el('span', 'badge badge-ok', f.status));
    li.appendChild(document.createTextNode(` ${f.claim} `));
    if (f.evidenceQuote) {
      li.appendChild(el('small', '', `("${f.evidenceQuote}")`));
    }
    ul.appendChild(li);
  }
  factsBox.appendChild(ul);
  return factsBox;
}

/** @param {import('./types.js').ActionCardData} card */
function buildSafetyPanel(card) {
  const panel = el('div', 'tab-panel');
  panel.hidden = true;
  if (card.hazards.length > 0) {
    const hBox = el('div', 'field');
    hBox.appendChild(el('h3', '', 'Safety & Weather Checks'));
    for (const h of card.hazards) {
      const box = el('div', `alert alert-${h.severity}`);
      box.appendChild(el('strong', '', h.title));
      box.appendChild(el('p', '', h.detail));
      hBox.appendChild(box);
    }
    panel.appendChild(hBox);
  }
  if (card.facts && card.facts.length > 0) {
    panel.appendChild(buildFactsSection(card));
  }
  panel.appendChild(el('p', 'audit-hash', `SHA-256 Audit Hash: ${card.auditHash}`));
  return panel;
}

/**
 * @param {string} label
 * @param {string} query
 */
function buildMapLink(label, query) {
  const link = el('a', 'btn', label);
  link.href = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  return link;
}

/** @param {import('./types.js').ActionCardData} card */
function buildExportRow(card) {
  const exportRow = el('div', 'demo-row bento-mt');
  const smsBtn = el('button', 'btn', 'Copy SMS Summary');
  smsBtn.type = 'button';
  smsBtn.addEventListener('click', () => navigator.clipboard?.writeText(card.smsText));
  const icsBtn = el('button', 'btn', 'Download .ics Reminder');
  icsBtn.type = 'button';
  icsBtn.addEventListener('click', () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([card.icsEvent], { type: 'text/calendar' }));
    a.download = 'cropsafe-ai-reminder.ics';
    a.click();
  });
  const printBtn = el('button', 'btn', 'Print / Save PDF');
  printBtn.type = 'button';
  printBtn.addEventListener('click', () => window.print());
  const place = `${card.weather.districtName} ${card.weather.state}`;
  const kvkMap = buildMapLink('Nearest Krishi Kendra (Maps)', `Krishi Vigyan Kendra ${place}`);
  const hospMap = buildMapLink('Nearest Hospital (Maps)', `Government Hospital ${place}`);
  for (const b of [smsBtn, icsBtn, printBtn, kvkMap, hospMap]) {
    exportRow.appendChild(b);
  }
  return exportRow;
}

/** @param {import('./types.js').ActionCardData} card */
function buildHelplinesPanel(card) {
  const panel = el('div', 'tab-panel');
  panel.hidden = true;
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
  panel.appendChild(contactsBox);
  panel.appendChild(buildExportRow(card));
  return panel;
}

/**
 * @param {HTMLElement} cardOutput
 * @param {Array<{ label: string, panel: HTMLElement }>} tabs
 */
function renderCardTabs(cardOutput, tabs) {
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
  for (const t of tabs) {
    cardOutput.appendChild(t.panel);
  }
}

/**
 * Render the 4-tab Verified Action Card and update local triage history.
 * @param {import('./types.js').ActionCardData} card
 * @param {{ cardOutput: HTMLElement | null, historyBox: HTMLElement | null, state: import('./types.js').AppState, onRerender: (card: import('./types.js').ActionCardData) => void }} ctx
 */
export function renderActionCard(card, { cardOutput, historyBox, state, onRerender }) {
  if (!cardOutput) {
    return;
  }
  state.currentCard = card;
  const active = card.translations[state.language] || card.translations.en;
  cardOutput.textContent = '';

  const headerRow = el('div', 'demo-row');
  headerRow.appendChild(el('span', `badge badge-${card.severity}`, `Severity: ${card.severity}`));
  headerRow.appendChild(el('span', 'badge badge-ok', `Grounding: ${card.groundingScorePct}%`));
  headerRow.appendChild(el('span', 'badge badge-ok', `Mode: ${card.mode}`));
  cardOutput.appendChild(headerRow);

  if (card.requiresRiskAck && !card.riskAcknowledged) {
    cardOutput.appendChild(buildRiskGate(card, state, onRerender));
  }

  const chatPanel = el('div', 'tab-panel');
  chatPanel.hidden = true;
  chatPanel.appendChild(buildFollowUpAssistant(card, state));
  renderCardTabs(cardOutput, [
    { label: 'Action Plan', panel: buildPlanPanel(card, active, state.language) },
    { label: `Safety & Evidence (${card.hazards.length})`, panel: buildSafetyPanel(card) },
    { label: `Helplines & Maps (${card.contacts.length})`, panel: buildHelplinesPanel(card) },
    { label: 'Ask AI', panel: chatPanel },
  ]);
  saveToHistory(card, historyBox, onRerender);
}
