// Local data layer. The MVP keeps everything in the browser (localStorage),
// separated per user account. See README → "Data & limitations".

const KEY = 'freshloop.db.v1';
let cache = null;

function emptyDb() {
  return { version: 1, users: [], data: {}, session: null, prefs: { lang: 'he' } };
}

export function db() {
  if (!cache) {
    try {
      cache = JSON.parse(localStorage.getItem(KEY)) || emptyDb();
    } catch {
      cache = emptyDb();
    }
    cache.prefs ||= { lang: 'he' };
    cache.data ||= {};
    cache.users ||= [];
  }
  return cache;
}

export function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(db()));
  } catch (err) {
    console.error('FRESHLOOP: could not save data', err);
  }
}

/** Per-user collections: items (inventory), history (consumed/thrown), notifications, receipts. */
export function userData(userId) {
  const d = db();
  if (!d.data[userId]) d.data[userId] = { items: [], history: [], notifications: [], receipts: [] };
  return d.data[userId];
}

export function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

/** Re-read from localStorage (e.g. another tab changed it). */
export function reload() {
  cache = null;
  return db();
}
