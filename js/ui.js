// Small UI helpers: escaping, toasts, bottom sheets.
import { icon } from './icons.js';
import { t } from './i18n.js';

export function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

export function toast(message, kind = 'ok') {
  const root = document.getElementById('toast-root');
  const el = document.createElement('div');
  el.className = `toast toast-${kind}`;
  el.setAttribute('role', 'status');
  el.innerHTML = `${icon(kind === 'ok' ? 'check' : 'info')}<span>${esc(message)}</span>`;
  root.appendChild(el);
  requestAnimationFrame(() => el.classList.add('show'));
  setTimeout(() => {
    el.classList.remove('show');
    setTimeout(() => el.remove(), 300);
  }, 2600);
}

let closeCurrent = null;

/**
 * Open a bottom sheet. `build(body, close)` fills the sheet body.
 * Returns the close function.
 */
export function openSheet(title, build) {
  if (closeCurrent) closeCurrent();
  const root = document.getElementById('sheet-root');
  const wrap = document.createElement('div');
  wrap.className = 'sheet-wrap';
  wrap.innerHTML = `
    <div class="sheet-backdrop" data-close></div>
    <section class="sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <div class="sheet-handle"></div>
      <header class="sheet-head">
        <h2>${esc(title)}</h2>
        <button class="icon-btn" data-close aria-label="${esc(t('common.close'))}">${icon('x')}</button>
      </header>
      <div class="sheet-body"></div>
    </section>`;
  root.appendChild(wrap);
  document.body.classList.add('no-scroll');

  const onKey = (e) => e.key === 'Escape' && close();
  const close = () => {
    document.removeEventListener('keydown', onKey);
    wrap.classList.remove('open');
    document.body.classList.remove('no-scroll');
    setTimeout(() => wrap.remove(), 250);
    if (closeCurrent === close) closeCurrent = null;
  };
  closeCurrent = close;
  wrap.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', close));
  document.addEventListener('keydown', onKey);
  build(wrap.querySelector('.sheet-body'), close);
  requestAnimationFrame(() => wrap.classList.add('open'));
  return close;
}

export function closeSheet() {
  if (closeCurrent) closeCurrent();
}

export function formatMoney(n) {
  return n == null ? '' : `₪${Number(n).toFixed(2)}`;
}
