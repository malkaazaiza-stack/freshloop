// Turns OCR text from a supermarket receipt into candidate food items
// (name, quantity, price) for the user to review (spec §5, §15.2–15.3).
// Pure functions only — covered by tests/tests.js.

const PRICE_RE = /(?<![\d.,])-?\d{1,4}[.,]\d{2}(?!\d)/g;
const LETTER_RE = /[A-Za-z֐-׿؀-ۿЀ-ӿ]/g;
const TOTAL_RE = /\b(total|amount due)\b|סה["״'׳]?\s?כ|לתשלום/i;

// Lines that are not food products (payment, tax, store details...).
const IGNORE_RES = [
  /\b(sub\s?total|tax|vat|change|cash|visa|mastercard|amex|credit|debit|card|payment|paid|balance|discount|coupon|thank|receipt|tel|phone|fax|www|date|time|cashier|store|branch|invoice|address)\b/i,
  /מע["״'׳]?מ|עודף|מזומן|אשראי|תשלום|הנחה|קופה|קופאי|תודה|קבלה|חשבונית|טלפון|טל[:.׳']|תאריך|שעה|סניף|כתובת|ויזה|כרטיס|ח\.?פ|עוסק|מבצע/,
];

const CURRENCY_RE = /₪|NIS|ש["״'׳]?ח|\$|€/gi;

const toNumber = (s) => parseFloat(String(s).replace(',', '.'));

/** Pull a quantity (and unit for weights) out of a receipt line. */
export function extractQuantity(line) {
  let rest = line;
  let m = rest.match(/(\d+(?:[.,]\d{1,3})?)\s*(kg|ק["״'׳]?ג)/i);
  if (m) return { quantity: toNumber(m[1]), unit: 'kg', rest: rest.replace(m[0], ' ') };

  m = rest.match(/^\s*(\d{1,3})\s*[xX×*]\s*/); // "2 x Hummus" / "2 x 5.90 11.80"
  if (m) return { quantity: parseInt(m[1], 10), unit: 'pcs', rest: rest.replace(m[0], ' ') };

  m = rest.match(/(?:^|\s)[xX×*]\s*(\d{1,3})(?=\s|$)/); // "Eggs x12"
  if (m) return { quantity: parseInt(m[1], 10), unit: 'pcs', rest: rest.replace(m[0], ' ') };

  m = rest.match(/(?:^|\s)(\d{1,3})\s*[xX×*]\s*(?=\d)/); // "Yogurt 3 x 4.20 12.60"
  if (m) return { quantity: parseInt(m[1], 10), unit: 'pcs', rest: rest.replace(m[0], ' ') };

  return { quantity: 1, unit: 'pcs', rest };
}

export function cleanName(text) {
  return String(text)
    .replace(PRICE_RE, ' ')
    .replace(CURRENCY_RE, ' ')
    .replace(/\b\d{5,}\b/g, ' ') // barcodes / item codes
    .replace(/[|_=~#*•·]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s\-–—:.,]+|[\s\-–—:.,]+$/g, '')
    .trim();
}

const letterCount = (s) => (s.match(LETTER_RE) || []).length;

/**
 * @param {string} text raw OCR output
 * @returns {{ items: {name:string, quantity:number, unit:string, price:number}[], total: number|null }}
 */
export function parseReceipt(text) {
  const lines = String(text || '')
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  const items = [];
  let total = null;
  let pendingName = null; // name on one line, price on the next

  for (const line of lines) {
    const prices = [...line.matchAll(PRICE_RE)].map((m) => toNumber(m[0]));

    if (TOTAL_RE.test(line) && !/sub\s?total/i.test(line)) {
      if (prices.length) total = Math.max(...prices);
      pendingName = null;
      continue;
    }
    if (IGNORE_RES.some((re) => re.test(line))) {
      pendingName = null;
      continue;
    }

    const { quantity, unit, rest } = extractQuantity(line);
    let name = cleanName(rest);

    if (!prices.length) {
      pendingName = letterCount(name) >= 2 ? name : null;
      continue;
    }
    if (prices.some((p) => p < 0)) {
      pendingName = null; // discount line
      continue;
    }
    if (letterCount(name) < 2) {
      if (!pendingName) continue;
      name = pendingName;
    }
    pendingName = null;
    items.push({ name, quantity: quantity > 0 ? quantity : 1, unit, price: Math.max(...prices) });
  }

  return { items, total };
}
