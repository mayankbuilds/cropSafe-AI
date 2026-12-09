import { el } from './location.js';

const HISTORY_KEY = 'cropsafe_triage_history_v1';
const MAX_HISTORY_ITEMS = 4;

/**
 * Render recent triage cards stored in localStorage.
 * @param {import('./types.js').ActionCardData[]} cards
 * @param {HTMLElement | null} historyBox
 * @param {(card: import('./types.js').ActionCardData) => void} onSelect
 */
export function renderHistory(cards, historyBox, onSelect) {
  if (!historyBox || !Array.isArray(cards) || cards.length === 0) {
    return;
  }
  historyBox.textContent = '';
  historyBox.appendChild(el('h3', '', 'Recent Triage History'));
  const row = el('div', 'demo-row');
  for (const c of cards) {
    const btn = el('button', 'btn', `${c.cropOrContext} (${c.severity.toUpperCase()})`);
    btn.type = 'button';
    btn.addEventListener('click', () => onSelect(c));
    row.appendChild(btn);
  }
  historyBox.appendChild(row);
}

/**
 * Save the current Action Card into localStorage history and re-render.
 * @param {import('./types.js').ActionCardData} card
 * @param {HTMLElement | null} historyBox
 * @param {(card: import('./types.js').ActionCardData) => void} onSelect
 */
export function saveToHistory(card, historyBox, onSelect) {
  try {
    const raw = localStorage.getItem(HISTORY_KEY) || '[]';
    const existing = /** @type {import('./types.js').ActionCardData[]} */ (JSON.parse(raw));
    const updated = [card, ...existing.filter((c) => c.auditHash !== card.auditHash)].slice(
      0,
      MAX_HISTORY_ITEMS,
    );
    localStorage.setItem(HISTORY_KEY, JSON.stringify(updated));
    renderHistory(updated, historyBox, onSelect);
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Load previously saved Action Cards from localStorage.
 * @param {HTMLElement | null} historyBox
 * @param {(card: import('./types.js').ActionCardData) => void} onSelect
 */
export function loadSavedHistory(historyBox, onSelect) {
  try {
    const raw = localStorage.getItem(HISTORY_KEY) || '[]';
    const parsed = /** @type {import('./types.js').ActionCardData[]} */ (JSON.parse(raw));
    renderHistory(parsed, historyBox, onSelect);
  } catch {
    // Ignore invalid storage
  }
}
