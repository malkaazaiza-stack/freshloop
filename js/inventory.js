// Personal food inventory (spec §6, §15.4–15.7).
import { userData, save, uid } from './storage.js';
import { currentUser } from './auth.js';
import { DATE_TYPES, isValidISODate, itemStatus } from './dates.js';

export const UNITS = ['pcs', 'g', 'kg', 'ml', 'l', 'pack'];

function data() {
  const user = currentUser();
  if (!user) throw new Error('Not logged in');
  return userData(user.id);
}

export function emit() {
  window.dispatchEvent(new CustomEvent('fl:data'));
}

/** Clean and validate item fields coming from forms or the receipt scanner. */
export function normalizeItem(fields) {
  const name = String(fields.name || '').trim().slice(0, 80);
  const quantity = Number(String(fields.quantity ?? 1).replace(',', '.'));
  const priceRaw = fields.price === '' || fields.price == null ? null : Number(String(fields.price).replace(',', '.'));
  const expiryDate = isValidISODate(fields.expiryDate) ? fields.expiryDate : null;
  return {
    name,
    quantity: Number.isFinite(quantity) && quantity >= 0 ? Math.round(quantity * 1000) / 1000 : 1,
    unit: UNITS.includes(fields.unit) ? fields.unit : 'pcs',
    price: Number.isFinite(priceRaw) && priceRaw >= 0 ? Math.round(priceRaw * 100) / 100 : null,
    expiryDate,
    dateType: DATE_TYPES.includes(fields.dateType) ? fields.dateType : 'use_by',
    // In the MVP every date is entered/confirmed by the user ("verified").
    // 'estimated' is reserved for a later stage (AI shelf-life estimates, spec §5).
    dateSource: expiryDate ? 'user' : null,
  };
}

export function listItems() {
  return data().items;
}

export function getItem(id) {
  return data().items.find((i) => i.id === id) || null;
}

export function addItems(list, { source = 'manual', receiptId = null } = {}) {
  const now = new Date().toISOString();
  const added = list
    .map(normalizeItem)
    .filter((f) => f.name)
    .map((f) => ({
      id: uid(),
      ...f,
      source,
      receiptId,
      createdAt: now,
      updatedAt: now,
      lastQtyCheck: null,
      notified: { soon: false, today: false },
    }));
  data().items.push(...added);
  save();
  emit();
  return added;
}

export function addItem(fields, opts) {
  return addItems([fields], opts)[0];
}

export function updateItem(id, patch) {
  const item = getItem(id);
  if (!item) return null;
  const next = normalizeItem({ ...item, ...patch });
  if (!next.name) next.name = item.name;
  // A new date (or date type) means reminders should run again for it.
  if (next.expiryDate !== item.expiryDate || next.dateType !== item.dateType) {
    item.notified = { soon: false, today: false };
  }
  if ('quantity' in patch && next.quantity !== item.quantity) item.lastQtyCheck = new Date().toISOString();
  Object.assign(item, next, { updatedAt: new Date().toISOString() });
  save();
  emit();
  return item;
}

/**
 * Take an item out of the inventory.
 * outcome: 'consumed' | 'thrown' | null (reporting the reason is optional, spec §6).
 */
export function finishItem(id, outcome = null) {
  const d = data();
  const idx = d.items.findIndex((i) => i.id === id);
  if (idx === -1) return;
  const [item] = d.items.splice(idx, 1);
  if (outcome === 'consumed' || outcome === 'thrown') {
    d.history.push({
      id: uid(),
      itemId: item.id,
      name: item.name,
      quantity: item.quantity,
      unit: item.unit,
      price: item.price,
      outcome,
      at: new Date().toISOString(),
    });
  }
  save();
  emit();
}

export function history() {
  return data().history;
}

export function addReceipt(record) {
  const rec = { id: uid(), ...record };
  data().receipts.push(rec);
  save();
  return rec;
}

const ORDER = { check: 0, soon: 1, fresh: 2, nodate: 3 };

export function sortItems(items, now = new Date()) {
  return [...items].sort((a, b) => {
    const sa = ORDER[itemStatus(a, now)];
    const sb = ORDER[itemStatus(b, now)];
    if (sa !== sb) return sa - sb;
    if (a.expiryDate && b.expiryDate && a.expiryDate !== b.expiryDate) return a.expiryDate < b.expiryDate ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
}

export function countByStatus(items, now = new Date()) {
  const c = { total: items.length, fresh: 0, soon: 0, check: 0, nodate: 0 };
  for (const i of items) c[itemStatus(i, now)]++;
  return c;
}
