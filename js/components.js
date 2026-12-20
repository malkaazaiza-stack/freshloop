// Shared UI pieces: item cards, status badges, the item sheet (view / update / finish).
import { icon } from './icons.js';
import { esc, openSheet, toast, formatMoney } from './ui.js';
import { reduceMotion } from './a11y.js';
import { t, getLang } from './i18n.js';
import { itemStatus, daysUntil, formatDate, toISODate } from './dates.js';
import { UNITS, getItem, updateItem, finishItem, addItem } from './inventory.js';

export function qtyText(item) {
  const q = Number.isInteger(item.quantity) ? item.quantity : item.quantity.toFixed(2).replace(/\.?0+$/, '');
  return `${q} ${t(`unit.${item.unit}`)}`;
}

export function dueText(item, now = new Date()) {
  if (!item.expiryDate) return t('status.nodate.long');
  const d = daysUntil(item.expiryDate, now);
  if (d === 0) return t('days.today');
  if (d === 1) return t('days.tomorrow');
  if (d > 1) return t('days.in', { n: d });
  if (d === -1) return t('days.yesterday');
  return t('days.ago', { n: -d });
}

export function statusBadge(item, now = new Date()) {
  const s = itemStatus(item, now);
  const label = s === 'soon' ? dueText(item, now) : t(`status.${s}`);
  return `<span class="badge badge-${s}">${s === 'check' ? '<i class="pulse" aria-hidden="true"></i>' : ''}${esc(label)}</span>`;
}

export function verifiedBadge(item) {
  if (item.dateSource === 'user') return `<span class="chip chip-verified">${icon('shield')}${esc(t('date.verified'))}</span>`;
  return '';
}

export function itemCard(item, now = new Date(), { action = true } = {}) {
  const s = itemStatus(item, now);
  const dateLine = item.expiryDate
    ? `${esc(t(`dateType.short.${item.dateType}`))} ${esc(formatDate(item.expiryDate, getLang()))}`
    : esc(t('item.addDate'));
  const needsAction = action && (s === 'soon' || s === 'check' || s === 'nodate');
  return `
    <article class="item-card status-${s}" data-item="${esc(item.id)}" tabindex="0" role="button">
      <div class="avatar" aria-hidden="true">${esc(item.name.trim().charAt(0).toUpperCase())}</div>
      <div class="item-main">
        <div class="item-top">
          <h3>${esc(item.name)}</h3>
        </div>
        <div class="item-meta">
          <span class="qty">${esc(qtyText(item))}</span>
          <span class="dot" aria-hidden="true">•</span>
          <span>${dateLine}</span>
        </div>
        <div class="item-badges">${statusBadge(item, now)}${verifiedBadge(item)}</div>
      </div>
      ${needsAction ? `<span class="item-cta">${esc(t(s === 'nodate' ? 'item.cta.date' : 'item.cta.update'))}</span>` : `<span class="chev">${icon('chevron')}</span>`}
    </article>`;
}

/** Make every .item-card inside `root` open the item sheet. */
export function bindItemCards(root) {
  root.querySelectorAll('[data-item]').forEach((el) => {
    const open = () => openItemSheet(el.dataset.item);
    el.addEventListener('click', open);
    el.addEventListener('keydown', (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), open()));
  });
}

function unitOptions(selected) {
  return UNITS.map((u) => `<option value="${u}" ${u === selected ? 'selected' : ''}>${esc(t(`unit.${u}`))}</option>`).join('');
}

function dateTypeToggle(name, selected) {
  return `
    <div class="segmented" role="radiogroup" aria-label="${esc(t('item.dateType'))}">
      ${['use_by', 'best_before']
        .map(
          (dt) => `<label><input type="radio" name="${name}" value="${dt}" ${dt === selected ? 'checked' : ''}><span>${esc(t(`dateType.${dt}`))}</span></label>`,
        )
        .join('')}
    </div>`;
}

/** Form fields shared by "add item" and "edit details". */
function itemFormFields(item = {}) {
  return `
    <label class="field"><span>${esc(t('item.name'))}</span>
      <input name="name" required maxlength="80" value="${esc(item.name || '')}" placeholder="${esc(t('item.name.ph'))}" autocomplete="off"></label>
    <div class="row-2">
      <label class="field"><span>${esc(t('item.quantity'))}</span>
        <input name="quantity" type="number" inputmode="decimal" min="0" step="any" value="${esc(item.quantity ?? 1)}"></label>
      <label class="field"><span>${esc(t('item.unit'))}</span>
        <select name="unit">${unitOptions(item.unit || 'pcs')}</select></label>
    </div>
    <label class="field"><span>${esc(t('item.expiry'))} <em>${esc(t('common.optional'))}</em></span>
      <input name="expiryDate" type="date" value="${esc(item.expiryDate || '')}"></label>
    <div class="field"><span>${esc(t('item.dateType'))}</span>${dateTypeToggle('dateType', item.dateType || 'use_by')}</div>
    <label class="field"><span>${esc(t('item.price'))} <em>${esc(t('common.optional'))}</em></span>
      <input name="price" type="number" inputmode="decimal" min="0" step="0.01" value="${esc(item.price ?? '')}" placeholder="₪"></label>`;
}

function readForm(form) {
  const f = new FormData(form);
  return Object.fromEntries(f.entries());
}

export function openAddItemSheet() {
  openSheet(t('item.add.title'), (body, close) => {
    body.innerHTML = `
      <form class="form" novalidate>
        ${itemFormFields()}
        <p class="hint">${icon('info')}${esc(t('item.add.hint'))}</p>
        <button class="btn btn-primary btn-block" type="submit">${icon('plus')}${esc(t('item.add.submit'))}</button>
      </form>`;
    const form = body.querySelector('form');
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const fields = readForm(form);
      if (!fields.name.trim()) {
        nameInput(form).focus();
        nameInput(form).classList.add('invalid');
        return;
      }
      addItem(fields, { source: 'manual' });
      close();
      toast(t('item.added', { name: fields.name.trim() }));
    });
    setTimeout(() => nameInput(form).focus(), 250);
  });
}

function dateInfo(item, now) {
  if (!item.expiryDate) return { cls: 'info-muted', text: t('info.nodate') };
  const past = daysUntil(item.expiryDate, now) < 0;
  if (item.dateType === 'use_by') return past ? { cls: 'info-danger', text: t('info.use_by.past') } : { cls: 'info-muted', text: t('info.use_by') };
  return { cls: past ? 'info-warn' : 'info-muted', text: t('info.best_before') };
}

/**
 * Item details: update remaining quantity, edit details, finish (consumed / thrown / remove).
 * opts.check = opened from a reminder → emphasise "how much is left?"
 */
export function openItemSheet(id, opts = {}) {
  const item = getItem(id);
  if (!item) {
    toast(t('item.gone'), 'info');
    return;
  }
  const now = new Date();
  openSheet(item.name, (body, close) => {
    let qty = item.quantity;
    const info = dateInfo(item, now);
    const s = itemStatus(item, now);
    const step = item.unit === 'kg' || item.unit === 'l' ? 0.25 : item.unit === 'g' || item.unit === 'ml' ? 50 : 1;

    body.innerHTML = `
      <div class="detail-badges">${statusBadge(item, now)}${verifiedBadge(item)}
        ${item.source === 'receipt' ? `<span class="chip">${icon('receipt')}${esc(t('item.fromReceipt'))}</span>` : ''}</div>
      <dl class="facts">
        <div><dt>${esc(t('item.expiry'))}</dt><dd>${item.expiryDate ? `${esc(formatDate(item.expiryDate, getLang()))} · ${esc(dueText(item, now))}` : '—'}</dd></div>
        <div><dt>${esc(t('item.dateType'))}</dt><dd>${item.expiryDate ? esc(t(`dateType.${item.dateType}`)) : '—'}</dd></div>
        ${item.price != null ? `<div><dt>${esc(t('item.price'))}</dt><dd>${esc(formatMoney(item.price))}</dd></div>` : ''}
      </dl>
      <p class="info ${info.cls}">${icon(info.cls === 'info-danger' ? 'alert' : 'info')}<span>${esc(info.text)}</span></p>

      <section class="panel ${opts.check || s === 'soon' || s === 'check' ? 'panel-accent' : ''}">
        <h3>${esc(t('item.left.title'))}</h3>
        <p class="muted">${esc(t('item.left.sub'))}</p>
        <div class="stepper" role="group" aria-label="${esc(t('item.quantity'))}">
          <button type="button" class="step-btn" data-step="-1" aria-label="${esc(t('a11y.decrease'))}">${icon('minus')}</button>
          <input class="step-val" type="number" inputmode="decimal" min="0" step="any" value="${esc(qty)}" aria-label="${esc(t('item.quantity'))} (${esc(t(`unit.${item.unit}`))})">
          <span class="step-unit">${esc(t(`unit.${item.unit}`))}</span>
          <button type="button" class="step-btn" data-step="1" aria-label="${esc(t('a11y.increase'))}">${icon('plus')}</button>
        </div>
        <button class="btn btn-primary btn-block" data-act="saveQty">${icon('check')}${esc(t('item.left.save'))}</button>
      </section>

      <section class="panel" data-finish>
        <h3>${esc(t('finish.title'))}</h3>
        <p class="muted">${esc(t('finish.sub'))}</p>
        <div class="finish-grid">
          <button class="btn btn-soft" data-out="consumed">${icon('utensils')}${esc(t('finish.consumed'))}</button>
          <button class="btn btn-warn" data-out="thrown">${icon('trash')}${esc(t('finish.thrown'))}</button>
        </div>
        <button class="btn btn-ghost btn-block" data-out="none">${esc(t('finish.remove'))}</button>
      </section>

      <details class="panel edit-panel" ${!item.expiryDate ? 'open' : ''}>
        <summary>${icon('edit')}${esc(t('item.edit'))}</summary>
        <form class="form" novalidate>
          ${itemFormFields(item)}
          <button class="btn btn-secondary btn-block" type="submit">${esc(t('common.save'))}</button>
        </form>
      </details>`;

    const input = body.querySelector('.step-val');
    body.querySelectorAll('[data-step]').forEach((b) =>
      b.addEventListener('click', () => {
        const v = Math.max(0, (Number(input.value) || 0) + Number(b.dataset.step) * step);
        input.value = Math.round(v * 1000) / 1000;
      }),
    );

    body.querySelector('[data-act="saveQty"]').addEventListener('click', () => {
      const v = Number(String(input.value).replace(',', '.'));
      if (!Number.isFinite(v) || v < 0) return input.focus();
      if (v === 0) {
        // Nothing left → ask how it ended (optional).
        body.querySelector('[data-finish]').classList.add('panel-accent', 'flash');
        body.querySelector('[data-finish]').scrollIntoView({ behavior: reduceMotion() ? 'auto' : 'smooth', block: 'center' });
        toast(t('finish.prompt'), 'info');
        return;
      }
      updateItem(item.id, { quantity: v });
      close();
      toast(t('item.qtySaved'));
    });

    body.querySelectorAll('[data-out]').forEach((b) =>
      b.addEventListener('click', () => {
        const out = b.dataset.out === 'none' ? null : b.dataset.out;
        finishItem(item.id, out);
        close();
        toast(t(out ? `finish.done.${out}` : 'finish.done.none', { name: item.name }));
      }),
    );

    const form = body.querySelector('.edit-panel form');
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const fields = readForm(form);
      if (!fields.name.trim()) {
        nameInput(form).classList.add('invalid');
        return nameInput(form).focus();
      }
      updateItem(item.id, fields);
      close();
      toast(t('item.saved'));
    });

    if (opts.check) setTimeout(() => input.focus(), 300);
  });
}

export const todayISO = () => toISODate(new Date());

// Note: `form.name` is the form's own name attribute, so look the input up explicitly.
function nameInput(form) {
  return form.querySelector('[name="name"]');
}
