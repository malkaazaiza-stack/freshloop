// Expiry-date logic (spec §6–7).

/** Reminder window: three days before the expiry date (spec §7). */
export const SOON_DAYS = 3;

export const DATE_TYPES = ['use_by', 'best_before'];

export function toISODate(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isValidISODate(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

/** Whole calendar days from `now` to the ISO date (0 = today, negative = past). */
export function daysUntil(iso, now = new Date()) {
  const [y, m, d] = iso.split('-').map(Number);
  const target = Date.UTC(y, m - 1, d);
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((target - today) / 86400000);
}

/**
 * Product status:
 *  - 'nodate' : no expiry date entered yet
 *  - 'fresh'  : more than SOON_DAYS left
 *  - 'soon'   : 1..SOON_DAYS days left
 *  - 'check'  : expiry day reached or passed → "Needs check" (never auto-deleted)
 */
export function itemStatus(item, now = new Date()) {
  if (!item.expiryDate) return 'nodate';
  const d = daysUntil(item.expiryDate, now);
  if (d <= 0) return 'check';
  if (d <= SOON_DAYS) return 'soon';
  return 'fresh';
}

export function addDays(iso, n) {
  const [y, m, d] = iso.split('-').map(Number);
  return toISODate(new Date(y, m - 1, d + n));
}

export function formatDate(iso, lang = 'he') {
  if (!iso) return '';
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(lang === 'he' ? 'he-IL' : 'en-GB', {
    day: 'numeric',
    month: 'short',
    year: y === new Date().getFullYear() ? undefined : 'numeric',
  });
}
