// Talks to the AI assistant on the backend (POST /api/assistant).
// Only what the assistant needs is sent: item names, quantities and dates.
import { loadConfig } from './server-status.js';

export const MAX_MESSAGE = 1000;
export const MAX_HISTORY = 6;

/** The inventory as the backend expects it, without ids, prices or user data. */
export function inventoryPayload(items) {
  return items.map((i) => ({
    name: i.name,
    quantity: i.quantity,
    unit: i.unit,
    expiryDate: i.expiryDate || null,
    dateType: i.dateType,
    dateSource: i.dateSource || null,
  }));
}

/** The last turns of the chat, so follow-up questions make sense. */
export function historyPayload(messages) {
  return messages
    .filter((m) => m.role === 'user' || m.role === 'assistant')
    .slice(-MAX_HISTORY)
    .map((m) => ({ role: m.role, content: m.content }));
}

/** Map a backend answer to { ok, answer } or { ok: false, reason }. */
export function readAnswer(status, body) {
  if (status === 200 && typeof body?.answer === 'string') return { ok: true, answer: body.answer };
  if (status === 503) return { ok: false, reason: 'notConfigured' };
  if (status === 429) return { ok: false, reason: 'tooMany' };
  if (status === 400 || status === 413) return { ok: false, reason: 'badInput' };
  return { ok: false, reason: 'unavailable' };
}

/** Is there a backend to ask? (Not when the app is opened from a plain static server.) */
export async function assistantAvailable() {
  return Boolean(await loadConfig());
}

export async function ask({ message, items, history, lang, today }, fetchImpl = fetch) {
  const config = await loadConfig();
  if (!config) return { ok: false, reason: 'noServer' };
  try {
    const res = await fetchImpl(`${config.apiUrl}/api/assistant`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: message.slice(0, MAX_MESSAGE), inventory: inventoryPayload(items), history: historyPayload(history), lang, today }),
    });
    return readAnswer(res.status, await res.json().catch(() => ({})));
  } catch {
    return { ok: false, reason: 'offline' };
  }
}
