import { el } from './location.js';

const HISTORY_KEY = 'cropsafe_triage_history_v1';

/** Render recent triage cards stored in localStorage. */
export function renderHistory(cards, historyBox, onSelect) {
  if (!historyBox || !Array.isArray(cards) || cards.length === 0) return;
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

/** Save the current Action Card into localStorage history and re-render. */
export function saveToHistory(card, historyBox, onSelect) {
  try {
    const existing = JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]');
    const updated = [card, ...existing.filter((c) => c.auditHash !== card.auditHash)].slice(0, 4);
    localStorage.setItem(HISTORY_KEY, JSON.stringify(updated));
    renderHistory(updated, historyBox, onSelect);
  } catch {
    // Ignore storage quota errors
  }
}

/** Load previously saved Action Cards from localStorage. */
export function loadSavedHistory(historyBox, onSelect) {
  try {
    renderHistory(JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]'), historyBox, onSelect);
  } catch {
    // Ignore invalid storage
  }
}
