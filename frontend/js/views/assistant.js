// AI assistant screen: chat about the user's own inventory (recipes, what to use
// first, storage tips). The chat is kept in memory only and is gone after a reload.
import { icon } from '../icons.js';
import { esc } from '../ui.js';
import { t, getLang } from '../i18n.js';
import { listItems } from '../inventory.js';
import { toISODate } from '../dates.js';
import { ask, assistantAvailable, MAX_MESSAGE } from '../assistant.js';
import { announce } from '../a11y.js';

const SUGGESTIONS = ['assistant.suggest.cook', 'assistant.suggest.first', 'assistant.suggest.store'];
let messages = []; // { role: 'user' | 'assistant' | 'error', content }

export function resetChat() {
  messages = [];
}

const bubble = (m) => {
  if (m.role === 'error') return `<div class="bubble bubble-error" role="alert">${icon('alert')}<span>${esc(m.content)}</span></div>`;
  const who = m.role === 'user' ? t('assistant.you') : t('assistant.name');
  return `<div class="bubble bubble-${m.role}"><span class="sr-only">${esc(who)}: </span>${esc(m.content)}</div>`;
};

export async function render(el) {
  el.innerHTML = `
    <header class="page-head"><div>
      <h1>${esc(t('assistant.title'))}</h1>
      <p class="muted">${esc(t('assistant.sub'))}</p>
    </div></header>
    <div class="chat" data-chat role="log" tabindex="0" aria-live="polite" aria-label="${esc(t('assistant.title'))}"></div>
    <div class="chips" data-chips></div>
    <form class="chat-form" data-form novalidate>
      <label for="chat-input" class="sr-only">${esc(t('assistant.placeholder'))}</label>
      <textarea id="chat-input" name="message" rows="2" maxlength="${MAX_MESSAGE}" placeholder="${esc(t('assistant.placeholder'))}"></textarea>
      <button type="submit" class="btn btn-primary" data-send>${icon('send', 'flip-rtl')}<span>${esc(t('assistant.send'))}</span></button>
    </form>
    <p class="muted small assistant-note">${icon('shield')}${esc(t('assistant.privacy'))}</p>`;

  const chat = el.querySelector('[data-chat]');
  const chips = el.querySelector('[data-chips]');
  const form = el.querySelector('[data-form]');
  const input = form.querySelector('textarea');
  const sendBtn = form.querySelector('[data-send]');

  const draw = () => {
    chat.innerHTML = messages.length
      ? messages.map(bubble).join('')
      : `<div class="empty small">${icon('sparkle')}<p>${esc(t('assistant.empty'))}</p></div>`;
    chips.innerHTML = messages.length
      ? ''
      : SUGGESTIONS.map((k) => `<button type="button" class="chip" data-suggest="${k}">${esc(t(k))}</button>`).join('');
    chips.querySelectorAll('[data-suggest]').forEach((b) => b.addEventListener('click', () => send(t(b.dataset.suggest))));
    chat.scrollTop = chat.scrollHeight;
  };

  const setBusy = (busy) => {
    sendBtn.disabled = busy;
    input.disabled = busy;
    chat.setAttribute('aria-busy', busy ? 'true' : 'false');
    const typing = chat.querySelector('[data-typing]');
    if (busy && !typing) chat.insertAdjacentHTML('beforeend', `<div class="bubble bubble-assistant typing" data-typing>${esc(t('assistant.thinking'))}</div>`);
    if (!busy && typing) typing.remove();
  };

  async function send(text) {
    const message = text.trim();
    if (!message) return input.focus();
    const history = messages.filter((m) => m.role !== 'error');
    messages.push({ role: 'user', content: message });
    input.value = '';
    draw();
    setBusy(true);
    const r = await ask({ message, items: listItems(), history, lang: getLang(), today: toISODate() });
    setBusy(false);
    if (r.ok) {
      messages.push({ role: 'assistant', content: r.answer });
      announce(t('assistant.answered'));
    } else {
      messages.push({ role: 'error', content: t(`assistant.err.${r.reason}`) });
    }
    draw();
    input.focus();
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    send(input.value);
  });
  input.addEventListener('keydown', (e) => {
    // Enter sends, Shift+Enter adds a new line.
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      send(input.value);
    }
  });

  draw();
  if (!(await assistantAvailable())) {
    messages = [{ role: 'error', content: t('assistant.err.noServer') }];
    draw();
    sendBtn.disabled = true;
    input.disabled = true;
  }
}
