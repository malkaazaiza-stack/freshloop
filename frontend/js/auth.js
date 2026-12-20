// Registration & login with email + password (MVP, spec §4 / §15.1).
import { db, save, uid } from './storage.js';
import { sha256Hex } from './sha256.js';

const ITERATIONS = 4000;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function hashPassword(password, salt) {
  let h = sha256Hex(`${salt}:${password}`);
  for (let i = 0; i < ITERATIONS; i++) h = sha256Hex(h + salt);
  return h;
}

export const normalizeEmail = (e) => String(e || '').trim().toLowerCase();

/** Returns an i18n error key, or null when valid. */
export function validateRegistration({ email, password, confirm }) {
  if (!EMAIL_RE.test(normalizeEmail(email))) return 'auth.err.email';
  if (!password || password.length < 8) return 'auth.err.short';
  if (password !== confirm) return 'auth.err.match';
  if (db().users.some((u) => u.email === normalizeEmail(email))) return 'auth.err.exists';
  return null;
}

export function register({ name, email, password, confirm, notifications = true }) {
  const err = validateRegistration({ email, password, confirm });
  if (err) throw new Error(err);
  const salt = uid() + uid();
  const user = {
    id: uid(),
    name: String(name || '').trim(),
    email: normalizeEmail(email),
    salt,
    hash: hashPassword(password, salt),
    createdAt: new Date().toISOString(),
    settings: { notifications: !!notifications },
  };
  const d = db();
  d.users.push(user);
  d.session = user.id;
  save();
  return user;
}

export function login(email, password) {
  const user = db().users.find((u) => u.email === normalizeEmail(email));
  if (!user || user.hash !== hashPassword(password, user.salt)) throw new Error('auth.err.invalid');
  db().session = user.id;
  save();
  return user;
}

export function logout() {
  db().session = null;
  save();
}

export function currentUser() {
  const d = db();
  return d.session ? d.users.find((u) => u.id === d.session) || null : null;
}

export function updateSettings(patch) {
  const user = currentUser();
  if (!user) return;
  user.settings = { ...user.settings, ...patch };
  save();
}
