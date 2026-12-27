// Browser unit tests for FRESHLOOP's core logic. Open /tests/ in the browser while the app is served.
import { parseReceipt, extractQuantity, cleanName } from '../js/receipt-parser.js';
import { daysUntil, itemStatus, isValidISODate, addDays, toISODate, SOON_DAYS } from '../js/dates.js';
import { sha256Hex } from '../js/sha256.js';
import { dueNotifications } from '../js/notifications.js';
import { normalizeItem } from '../js/inventory.js';
import { STRINGS } from '../js/i18n.js';
import { normalizeA11y, a11yClasses, DEFAULT_A11Y } from '../js/a11y.js';
import { checkServer } from '../js/server-status.js';
import { inventoryPayload, historyPayload, readAnswer, MAX_HISTORY } from '../js/assistant.js';

const groups = [];
let current;
const group = (name) => groups.push((current = { name, tests: [] }));
const test = (name, fn) => current.tests.push({ name, fn });
const eq = (a, b, msg = '') => {
  const A = JSON.stringify(a);
  const B = JSON.stringify(b);
  if (A !== B) throw new Error(`${msg}\nexpected ${B}\n     got ${A}`);
};
const ok = (v, msg = 'expected truthy') => {
  if (!v) throw new Error(msg);
};

// A fixed "today" so tests don't depend on the real date.
const NOW = new Date(2026, 10, 22, 10, 0, 0); // 22 Nov 2026
const today = toISODate(NOW);
const item = (over = {}) => ({ name: 'Milk', expiryDate: null, dateSource: null, notified: { soon: false, today: false }, ...over });
const dated = (days, over = {}) => item({ expiryDate: addDays(today, days), dateSource: 'user', ...over });

// ---------------------------------------------------------------
group('SHA-256 (password hashing)');
test('empty string', () => eq(sha256Hex(''), 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'));
test('"abc"', () => eq(sha256Hex('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'));
test('multi-block input', () =>
  eq(sha256Hex('abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq'), '248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1'));
test('unicode (Hebrew)', () => eq(sha256Hex('שלום').length, 64));

// ---------------------------------------------------------------
group('Dates & product status');
test('daysUntil today / tomorrow / yesterday', () => {
  eq(daysUntil(today, NOW), 0);
  eq(daysUntil(addDays(today, 1), NOW), 1);
  eq(daysUntil(addDays(today, -1), NOW), -1);
});
test('daysUntil across month boundary', () => eq(daysUntil('2026-12-01', NOW), 9));
test('no date → "nodate"', () => eq(itemStatus(item(), NOW), 'nodate'));
test('more than 3 days → "fresh"', () => eq(itemStatus(dated(SOON_DAYS + 1), NOW), 'fresh'));
test('3 days → "soon"', () => eq(itemStatus(dated(3), NOW), 'soon'));
test('1 day → "soon"', () => eq(itemStatus(dated(1), NOW), 'soon'));
test('expiry day → "check" (Needs check)', () => eq(itemStatus(dated(0), NOW), 'check'));
test('past date → still "check" (never auto-deleted)', () => eq(itemStatus(dated(-5), NOW), 'check'));
test('date validation', () => {
  ok(isValidISODate('2026-02-28'));
  ok(!isValidISODate('2026-02-30'));
  ok(!isValidISODate('22/11/2026'));
  ok(!isValidISODate(''));
});

// ---------------------------------------------------------------
group('Expiry notifications');
test('3 days before → "soon" reminder', () => {
  const due = dueNotifications([dated(3)], NOW);
  eq(due.map((d) => d.kind), ['soon']);
});
test('4 days before → nothing yet', () => eq(dueNotifications([dated(4)], NOW).length, 0));
test('on the expiry day → "today" notification', () => eq(dueNotifications([dated(0)], NOW).map((d) => d.kind), ['today']));
test('not sent twice', () => {
  eq(dueNotifications([dated(2, { notified: { soon: true, today: false } })], NOW).length, 0);
  eq(dueNotifications([dated(0, { notified: { soon: true, today: true } })], NOW).length, 0);
});
test('after the soon reminder, expiry day still notifies', () =>
  eq(dueNotifications([dated(0, { notified: { soon: true, today: false } })], NOW).map((d) => d.kind), ['today']));
test('items without a date never notify', () => eq(dueNotifications([item()], NOW).length, 0));
test('only user-verified dates trigger reminders (MVP)', () =>
  eq(dueNotifications([dated(1, { dateSource: 'estimated' })], NOW).length, 0));

// ---------------------------------------------------------------
group('Item normalization');
test('defaults', () => {
  const n = normalizeItem({ name: '  Bread ' });
  eq([n.name, n.quantity, n.unit, n.price, n.expiryDate, n.dateType, n.dateSource], ['Bread', 1, 'pcs', null, null, 'use_by', null]);
});
test('entered date is marked as verified (user)', () => eq(normalizeItem({ name: 'x', expiryDate: '2026-12-01' }).dateSource, 'user'));
test('invalid values are cleaned', () => {
  const n = normalizeItem({ name: 'x', quantity: 'abc', unit: 'tons', price: '-3', expiryDate: '2026-13-01', dateType: 'whatever' });
  eq([n.quantity, n.unit, n.price, n.expiryDate, n.dateType], [1, 'pcs', null, null, 'use_by']);
});
test('comma decimals', () => eq(normalizeItem({ name: 'x', quantity: '1,5', price: '6,90' }).price, 6.9));

// ---------------------------------------------------------------
group('Receipt parsing (OCR text → items)');
const EN_RECEIPT = `FRESH MARKET
Branch: Campus 14/11/2026 18:53
-----------------------------
Milk 3% 1L 6.90
Whole wheat bread 8.50
Natural yogurt 4.20
Eggs L x12 21.90
Cherry tomatoes 11.60
White cheese 5% 9.90
Green onion 5.30
2 x Hummus 400g 15.80
-----------------------------
SUBTOTAL 84.10
TOTAL 84.10
VISA ****1234 84.10
Thank you!`;

test('English sample: 8 items, total 84.10', () => {
  const r = parseReceipt(EN_RECEIPT);
  eq(r.items.length, 8);
  eq(r.total, 84.1);
  eq(r.items.map((i) => i.name), ['Milk 3% 1L', 'Whole wheat bread', 'Natural yogurt', 'Eggs L', 'Cherry tomatoes', 'White cheese 5%', 'Green onion', 'Hummus 400g']);
});
test('English sample: prices & quantities', () => {
  const r = parseReceipt(EN_RECEIPT);
  eq(r.items[0].price, 6.9);
  eq(r.items[7].quantity, 2);
  eq(r.items[7].price, 15.8);
  eq(r.items[3].quantity, 12);
});
test('Hebrew receipt', () => {
  const r = parseReceipt(`שופרסל דיל
סניף: רמת גן
חלב תנובה 3% 6.90
לחם אחיד 8.50 ₪
2 x יוגורט טבעי 8.40
עגבניות שרי 1.250 ק"ג 12.38
מע"מ 17% 5.20
סה"כ לתשלום 36.18
אשראי 36.18`);
  eq(r.items.map((i) => i.name), ['חלב תנובה 3%', 'לחם אחיד', 'יוגורט טבעי', 'עגבניות שרי']);
  eq(r.items[2].quantity, 2);
  eq([r.items[3].quantity, r.items[3].unit, r.items[3].price], [1.25, 'kg', 12.38]);
  eq(r.total, 36.18);
});
test('name on one line, price on the next', () => {
  const r = parseReceipt('Organic apples\n3 x 2.50 7.50');
  eq(r.items, [{ name: 'Organic apples', quantity: 3, unit: 'pcs', price: 7.5 }]);
});
test('discount lines and barcodes are ignored', () => {
  const r = parseReceipt('Pasta 7290000066318 5.90\nDiscount -2.00\nRice -1.00');
  eq(r.items.map((i) => [i.name, i.price]), [['Pasta', 5.9]]);
});
test('empty / garbage input', () => {
  eq(parseReceipt('').items, []);
  eq(parseReceipt('#### ---- 12/12').items, []);
});
test('extractQuantity variants', () => {
  eq(extractQuantity('2 x Hummus').quantity, 2);
  eq(extractQuantity('Eggs x12').quantity, 12);
  eq(extractQuantity('Yogurt 3 x 4.20 12.60').quantity, 3);
  eq(extractQuantity('Bananas 0.850 kg 6.70').unit, 'kg');
});
test('cleanName strips prices and currency', () => eq(cleanName('Milk ₪ 6.90 '), 'Milk'));

// ---------------------------------------------------------------
group('Translations');
test('Hebrew and English have the same keys', () => {
  const he = Object.keys(STRINGS.he).sort();
  const en = Object.keys(STRINGS.en).sort();
  eq(he.filter((k) => !en.includes(k)), [], 'missing in en');
  eq(en.filter((k) => !he.includes(k)), [], 'missing in he');
});

// ---------------------------------------------------------------
// Colours are read from the real stylesheet, so this group fails if
// someone changes a colour in css/styles.css to one that is too light.
const css = await (await fetch('../css/styles.css')).text();
const cssVar = (name) => {
  const m = css.match(new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`));
  if (!m) throw new Error(`--${name} not found in styles.css`);
  return m[1];
};
const luminance = (hex) => {
  const ch = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const [r, g, b] = ch.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
const atLeast = (fg, bg, min) => {
  const c = contrast(fg.startsWith('#') ? fg : cssVar(fg), bg.startsWith('#') ? bg : cssVar(bg));
  ok(c >= min, `${fg} on ${bg}: ${c.toFixed(2)}:1, needs ${min}:1`);
};

group('Colour contrast (WCAG AA)');
test('contrast() matches known values', () => {
  eq(contrast('#000000', '#ffffff').toFixed(1), '21.0');
  eq(contrast('#ffffff', '#ffffff').toFixed(1), '1.0');
});
const TEXT_PAIRS = [
  ['text', 'bg'], ['text-2', 'surface'], ['muted', 'bg'], ['muted', 'bg-2'], ['muted', 'gray-bg'],
  ['faint', 'surface'], ['primary', 'surface'], ['primary', 'sage'], ['primary', 'sage-2'],
  ['#ffffff', 'primary'], ['#ffffff', 'forest'], ['forest', 'sage'],
  ['amber', 'amber-bg'], ['red', 'red-bg'], ['red', 'surface'], ['#ffffff', 'red'], ['muted', 'sage-2'], ['forest', 'sage-2'],
];
for (const [fg, bg] of TEXT_PAIRS) test(`text ${fg} on ${bg} ≥ 4.5:1`, () => atLeast(fg, bg, 4.5));
test('input borders ≥ 3:1 on white', () => atLeast('input-border', 'surface', 3));
test('focus ring ≥ 3:1 on page and white', () => { atLeast('focus', 'bg', 3); atLeast('focus', 'surface', 3); });
test('switch "off" track ≥ 3:1 on white', () => atLeast('muted', 'surface', 3));
test('white icons on primary-2 ≥ 3:1', () => atLeast('#ffffff', 'primary-2', 3));

// ---------------------------------------------------------------
group('Accessibility menu settings');
test('defaults when nothing is saved', () => eq(normalizeA11y(undefined), DEFAULT_A11Y));
test('unknown text sizes fall back to 100%', () => eq(normalizeA11y({ textSize: 999 }).textSize, 100));
test('only real true values turn options on', () =>
  eq(normalizeA11y({ contrast: 'yes', links: 1, motion: true }), { textSize: 100, contrast: false, links: false, motion: true }));
test('unknown keys are dropped', () => eq(Object.keys(normalizeA11y({ evil: true, textSize: 115 })).sort(), ['contrast', 'links', 'motion', 'textSize']));
test('no classes for default settings', () => eq(a11yClasses(DEFAULT_A11Y), []));
test('classes for every option', () =>
  eq(a11yClasses({ textSize: 130, contrast: true, links: true, motion: true }), ['a11y-text-130', 'a11y-contrast', 'a11y-links', 'a11y-no-motion']));
test('every menu option has a style in styles.css', () => {
  for (const c of a11yClasses({ textSize: 115, contrast: true, links: true, motion: true }).concat('a11y-text-130'))
    ok(css.includes(`html.${c}`), `no CSS rule for .${c}`);
});

// ---------------------------------------------------------------
group('Server status');
const CFG = { apiUrl: 'https://api.example', env: 'dev' };
const fakeFetch = (status, body) => async () => ({ ok: status < 400, json: async () => body });
const serverResults = {
  none: await checkServer(null),
  ok: await checkServer(CFG, fakeFetch(200, { status: 'ok', env: 'dev', commit: 'abc1234' })),
  degraded: await checkServer(CFG, fakeFetch(503, { status: 'degraded', env: 'dev' })),
  offline: await checkServer(CFG, async () => { throw new TypeError('Failed to fetch'); }),
};
test('no backend configured -> none', () => eq(serverResults.none.state, 'none'));
test('healthy backend -> ok, with env and commit', () => eq(serverResults.ok, { state: 'ok', env: 'dev', commit: 'abc1234' }));
test('database problem -> degraded', () => eq(serverResults.degraded.state, 'degraded'));
test('network error -> offline, keeps the env from config', () => eq(serverResults.offline, { state: 'offline', env: 'dev' }));

// ---------------------------------------------------------------
group('AI assistant');
test('only names, quantities and dates are sent (no ids, prices or receipts)', () => {
  const sent = inventoryPayload([{ id: 'x1', name: 'חלב', quantity: 1, unit: 'l', price: 7.9, receiptId: 'r9', expiryDate: '2026-12-30', dateType: 'use_by', dateSource: 'user', userId: 'u1' }]);
  eq(sent, [{ name: 'חלב', quantity: 1, unit: 'l', expiryDate: '2026-12-30', dateType: 'use_by', dateSource: 'user' }]);
});
test('items without a date are sent with null', () => eq(inventoryPayload([{ name: 'לחם', quantity: 1, unit: 'pcs', dateType: 'use_by' }])[0].expiryDate, null));
test('history keeps only the last turns and drops error bubbles', () => {
  const msgs = Array.from({ length: 10 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', content: `m${i}` })).concat([{ role: 'error', content: 'x' }]);
  const h = historyPayload(msgs);
  eq(h.length, MAX_HISTORY);
  ok(h.every((m) => m.role !== 'error'), 'no error bubbles');
  eq(h.at(-1).content, 'm9');
});
test('server answers map to clear messages', () => {
  eq(readAnswer(200, { answer: 'hi' }), { ok: true, answer: 'hi' });
  eq(readAnswer(503, {}).reason, 'notConfigured');
  eq(readAnswer(429, {}).reason, 'tooMany');
  eq(readAnswer(413, {}).reason, 'badInput');
  eq(readAnswer(502, {}).reason, 'unavailable');
  eq(readAnswer(200, {}).reason, 'unavailable');
});

// ---------------------------------------------------------------
let pass = 0;
let fail = 0;
const out = document.getElementById('results');
for (const g of groups) {
  const h = document.createElement('h2');
  h.textContent = g.name;
  out.appendChild(h);
  const ul = document.createElement('ul');
  for (const tc of g.tests) {
    const li = document.createElement('li');
    li.textContent = tc.name;
    try {
      tc.fn();
      li.className = 'pass';
      pass++;
    } catch (err) {
      li.className = 'failed';
      const pre = document.createElement('pre');
      pre.textContent = err.message;
      li.appendChild(pre);
      fail++;
    }
    ul.appendChild(li);
  }
  out.appendChild(ul);
}
const summary = document.getElementById('summary');
summary.textContent = `${pass} passed, ${fail} failed`;
summary.className = fail ? 'fail' : 'ok';
window.__testResults = { pass, fail };
