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
let lastOpener = null;
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';

/**
 * Open a bottom sheet. `build(body, close)` fills the sheet body.
 * Returns the close function.
 */
export function openSheet(title, build) {
  // Return focus to the opener of the first sheet even when one sheet replaces another.
  const opener = closeCurrent ? lastOpener : document.activeElement;
  if (closeCurrent) closeCurrent({ restoreFocus: false });
  lastOpener = opener;
  const root = document.getElementById('sheet-root');
  const wrap = document.createElement('div');
  wrap.className = 'sheet-wrap';
  wrap.innerHTML = `
    <div class="sheet-backdrop" data-close></div>
    <section class="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title" tabindex="-1">
      <div class="sheet-handle"></div>
      <header class="sheet-head">
        <h2 id="sheet-title">${esc(title)}</h2>
        <button class="icon-btn" data-close aria-label="${esc(t('common.close'))}">${icon('x')}</button>
      </header>
      <div class="sheet-body"></div>
    </section>`;
  root.appendChild(wrap);
  document.body.classList.add('no-scroll');
  // The page behind the sheet can't be reached with the keyboard or a screen reader.
  document.getElementById('app')?.setAttribute('inert', '');

  const sheet = wrap.querySelector('.sheet');
  const onKey = (e) => {
    if (e.key === 'Escape') return close();
    if (e.key !== 'Tab') return;
    // Keep keyboard focus inside the sheet.
    const items = [...sheet.querySelectorAll(FOCUSABLE)].filter((el) => el.offsetParent !== null);
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (e.shiftKey && (document.activeElement === first || document.activeElement === sheet)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };
  const close = ({ restoreFocus = true } = {}) => {
    document.removeEventListener('keydown', onKey);
    wrap.classList.remove('open');
    document.body.classList.remove('no-scroll');
    document.getElementById('app')?.removeAttribute('inert');
    setTimeout(() => wrap.remove(), 250);
    if (closeCurrent === close) closeCurrent = null;
    if (restoreFocus && lastOpener && document.contains(lastOpener)) lastOpener.focus();
  };
  closeCurrent = close;
  wrap.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', close));
  document.addEventListener('keydown', onKey);
  build(wrap.querySelector('.sheet-body'), close);
  requestAnimationFrame(() => wrap.classList.add('open'));
  sheet.focus();
  return close;
}

export function closeSheet() {
  if (closeCurrent) closeCurrent();
}

export function formatMoney(n) {
  return n == null ? '' : `₪${Number(n).toFixed(2)}`;
}
