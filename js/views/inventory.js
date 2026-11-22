// Inventory list: search, filter by status, open items to update them (spec §6).
import { icon } from '../icons.js';
import { esc } from '../ui.js';
import { t } from '../i18n.js';
import { listItems, sortItems, countByStatus } from '../inventory.js';
import { itemStatus } from '../dates.js';
import { itemCard, bindItemCards, openAddItemSheet } from '../components.js';

const FILTERS = ['all', 'soon', 'check', 'nodate', 'fresh'];
const state = { q: '', filter: 'all' };

export function render(el, { params }) {
  if (params.get('f') && FILTERS.includes(params.get('f'))) state.filter = params.get('f');
  const now = new Date();
  const items = listItems();
  const c = countByStatus(items, now);
  c.all = items.length;

  el.innerHTML = `
    <header class="page-head">
      <div>
        <h1>${esc(t('inv.title'))}</h1>
        <p class="muted">${esc(t('inv.count', { n: items.length }))}</p>
      </div>
      <button class="btn btn-primary btn-small" data-act="add">${icon('plus')}${esc(t('inv.add'))}</button>
    </header>

    <label class="search">${icon('search')}
      <input type="search" placeholder="${esc(t('inv.search'))}" value="${esc(state.q)}" aria-label="${esc(t('inv.search'))}">
    </label>

    <div class="chips" role="tablist">
      ${FILTERS.map(
        (f) => `<button role="tab" class="filter-chip ${state.filter === f ? 'active' : ''} fc-${f}" data-f="${f}" aria-selected="${state.filter === f}">
          ${esc(t(`inv.filter.${f}`))}<span>${c[f]}</span></button>`,
      ).join('')}
    </div>

    <div class="list" data-list></div>`;

  const listEl = el.querySelector('[data-list]');
  const draw = () => {
    const q = state.q.trim().toLowerCase();
    const shown = sortItems(items, now).filter(
      (i) => (state.filter === 'all' || itemStatus(i, now) === state.filter) && (!q || i.name.toLowerCase().includes(q)),
    );
    listEl.innerHTML = shown.length
      ? shown.map((i) => itemCard(i, now)).join('')
      : items.length
        ? `<div class="empty small">${icon('search')}<p>${esc(t('inv.noMatch'))}</p></div>`
        : `<div class="empty">
             <div class="empty-ic">${icon('box')}</div>
             <h3>${esc(t('home.empty.title'))}</h3><p>${esc(t('home.empty.sub'))}</p>
             <a class="btn btn-primary" href="#/scan">${icon('camera')}${esc(t('home.scan.btn'))}</a>
           </div>`;
    bindItemCards(listEl);
  };
  draw();

  el.querySelector('input[type="search"]').addEventListener('input', (e) => {
    state.q = e.target.value;
    draw();
  });
  el.querySelectorAll('[data-f]').forEach((b) =>
    b.addEventListener('click', () => {
      state.filter = b.dataset.f;
      el.querySelectorAll('[data-f]').forEach((x) => {
        x.classList.toggle('active', x === b);
        x.setAttribute('aria-selected', x === b);
      });
      if (location.hash.includes('?')) history.replaceState(null, '', '#/inventory');
      draw();
    }),
  );
  el.querySelector('[data-act="add"]').addEventListener('click', openAddItemSheet);
}
