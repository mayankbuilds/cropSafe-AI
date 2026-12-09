import { el } from './location.js';

const MIN_FOLLOWUP_LENGTH = 3;
const MAX_CONTEXT_SUMMARY_CHARS = 800;

const QUICK_PROMPTS = [
  'Can I use neem oil or organic spray instead?',
  'What PPE gear do I need before spraying?',
  'When is the safest time to spray today?',
];

/**
 * @param {import('./types.js').ActionCardData} card
 * @param {import('./types.js').AppState} state
 * @param {HTMLElement} replyBox
 */
function createFollowUpSender(card, state, replyBox) {
  return async (/** @type {string} */ qText) => {
    const q = qText.trim();
    if (q.length < MIN_FOLLOWUP_LENGTH) {
      return;
    }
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
    const data =
      /** @type {{ reply?: string, mode?: string, message?: string, error?: string }} */ (
        await res.json()
      );
    replyBox.textContent = res.ok
      ? `${data.reply} (${data.mode})`
      : `Error: ${data.message || data.error}`;
  };
}

/**
 * @param {HTMLInputElement} input
 * @param {(qText: string) => Promise<void>} askQuestion
 */
function buildPromptChips(input, askQuestion) {
  const chips = el('div', 'demo-row');
  for (const text of QUICK_PROMPTS) {
    const chip = el('button', 'btn', text);
    chip.type = 'button';
    chip.addEventListener('click', () => {
      input.value = text;
      askQuestion(text);
    });
    chips.appendChild(chip);
  }
  return chips;
}

/**
 * Build the inline follow-up AI assistant panel for an Action Card.
 * @param {import('./types.js').ActionCardData} card
 * @param {import('./types.js').AppState} state
 */
export function buildFollowUpAssistant(card, state) {
  const box = el('div', 'field bento-mt');
  box.appendChild(el('h3', '', 'Ask Follow-Up Assistant'));
  const input = document.createElement('input');
  input.type = 'text';
  input.placeholder = 'Ask a follow-up question about this crop or weather...';
  input.setAttribute('aria-label', 'Follow-up question');
  const replyBox = el('div', 'weather-banner', 'Tap a quick question or type above.');
  const askQuestion = createFollowUpSender(card, state, replyBox);

  const row = el('div', 'demo-row');
  const askBtn = el('button', 'btn btn-primary', 'Ask AI');
  askBtn.type = 'button';
  askBtn.addEventListener('click', () => askQuestion(input.value));
  row.appendChild(input);
  row.appendChild(askBtn);
  box.appendChild(buildPromptChips(input, askQuestion));
  box.appendChild(row);
  box.appendChild(replyBox);
  return box;
}

/**
 * @param {{ thread: HTMLElement | null, districtId: string, state: import('./types.js').AppState }} ctx
 * @param {string} question
 */
async function fetchStandaloneReply(ctx, question) {
  const summary = ctx.state.currentCard?.summary;
  const contextSummary = summary ? String(summary).slice(0, MAX_CONTEXT_SUMMARY_CHARS) : undefined;
  const res = await fetch('/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      districtId: ctx.districtId,
      question,
      language: ctx.state.language,
      contextSummary,
      locationOverride: ctx.state.customLocation || undefined,
    }),
  });
  const data = /** @type {{ reply?: string, error?: string }} */ (await res.json());
  return data.reply || data.error || 'Unable to generate response.';
}

/**
 * Send a standalone AI Assistant chat message and render the response bubble.
 * @param {{ thread: HTMLElement | null, districtId: string, state: import('./types.js').AppState }} ctx
 * @param {string} messageText
 */
export async function sendStandaloneChatMessage(ctx, messageText) {
  const trimmed = String(messageText || '').trim();
  if (trimmed.length < MIN_FOLLOWUP_LENGTH || !ctx.thread) {
    return;
  }
  ctx.thread.appendChild(el('div', 'chat-bubble chat-bubble-user', trimmed));
  const pendingBubble = el('div', 'chat-bubble chat-bubble-ai', 'Thinking...');
  ctx.thread.appendChild(pendingBubble);
  ctx.thread.scrollTop = ctx.thread.scrollHeight;

  try {
    pendingBubble.textContent = await fetchStandaloneReply(ctx, trimmed);
  } catch {
    pendingBubble.textContent = 'Network error while contacting AI Assistant.';
  }
  ctx.thread.scrollTop = ctx.thread.scrollHeight;
}

/**
 * Wire standalone AI Assistant form and quick-chat buttons.
 * @param {{ form: HTMLFormElement | null, input: HTMLInputElement | null, onSend: (msg: string) => void, onOpenAssistant: () => void }} opts
 */
export function bindStandaloneChatControls({ form, input, onSend, onOpenAssistant }) {
  form?.addEventListener('submit', (e) => {
    e.preventDefault();
    const msg = input?.value.trim() || '';
    if (!msg || !input) {
      return;
    }
    input.value = '';
    onSend(msg);
  });
  document.querySelectorAll('[data-quick-chat]').forEach((btn) =>
    btn.addEventListener('click', () => {
      onOpenAssistant();
      const q = btn.getAttribute('data-quick-chat');
      if (q) {
        onSend(q);
      }
    }),
  );
}
