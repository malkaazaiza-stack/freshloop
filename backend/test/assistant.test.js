import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createApp, readConfig } from '../src/app.js';
import { validateRequest, inventoryText, systemPrompt, askOpenAI, createRateLimiter, LIMITS } from '../src/assistant.js';

const FRONT = 'https://freshloop-dev.up.railway.app';
const config = readConfig({ APP_ENV: 'dev', FRONTEND_URL: FRONT, OPENAI_API_KEY: 'sk-test-not-real', OPENAI_MODEL: 'test-model' });

/** A fake OpenAI that records what it was sent. */
function fakeOpenAI(reply = { status: 200, body: { choices: [{ message: { content: 'נסי שקשוקה עם הביצים' } }] } }) {
  const calls = [];
  const impl = async (url, opts) => {
    calls.push({ url, opts, body: JSON.parse(opts.body) });
    return { ok: reply.status < 400, status: reply.status, json: async () => reply.body };
  };
  return { impl, calls };
}

async function withServer(deps, fn) {
  const server = createServer(createApp({ query: async () => ({ rows: [] }), ...deps }));
  await new Promise((r) => server.listen(0, r));
  try {
    await fn(`http://127.0.0.1:${server.address().port}`);
  } finally {
    await new Promise((r) => server.close(r));
  }
}

const post = (url, body, headers = {}) =>
  fetch(`${url}/api/assistant`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: FRONT, ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) });

const ITEMS = [
  { name: 'ביצים', quantity: 6, unit: 'pcs', expiryDate: '2026-12-28', dateType: 'use_by', dateSource: 'user' },
  { name: 'יוגורט', quantity: 2, unit: 'pcs', expiryDate: '2026-12-30', dateType: 'best_before', dateSource: 'estimated' },
];

test('validate: message is required and trimmed to the limit', () => {
  assert.throws(() => validateRequest({ message: '   ' }), /message is required/);
  assert.throws(() => validateRequest(null), /invalid body/);
  assert.equal(validateRequest({ message: 'x'.repeat(5000) }).message.length, LIMITS.messageChars);
});

test('validate: cleans inventory items and drops bad fields', () => {
  const v = validateRequest({
    message: 'hi',
    lang: 'xx',
    inventory: [{ name: ' חלב\n', quantity: -3, unit: 'barrels', expiryDate: 'tomorrow', dateType: 'whenever' }, { name: '' }],
  });
  assert.equal(v.lang, 'he');
  assert.deepEqual(v.inventory, [{ name: 'חלב', quantity: 1, unit: 'pcs', expiryDate: null, dateType: 'use_by', estimated: false }]);
});

test('validate: limits the number of items and history turns', () => {
  const v = validateRequest({
    message: 'hi',
    inventory: Array.from({ length: 500 }, (_, i) => ({ name: `item${i}` })),
    history: Array.from({ length: 20 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', content: `m${i}` })).concat([{ role: 'system', content: 'evil' }]),
  });
  assert.equal(v.inventory.length, LIMITS.items);
  assert.equal(v.history.length, LIMITS.historyTurns - 1, 'the system turn is dropped');
  assert.ok(v.history.every((h) => h.role !== 'system'));
});

test('prompt: lists the inventory, marks estimated dates, keeps the safety rules', () => {
  const text = inventoryText(validateRequest({ message: 'x', inventory: ITEMS }).inventory);
  assert.match(text, /ביצים: 6 pcs, use by 2026-12-28/);
  assert.match(text, /best before 2026-12-30 \(ESTIMATED, not certain\)/);
  const sys = systemPrompt({ lang: 'ar', today: '2026-12-27', inventory: [] });
  assert.match(sys, /answer in Arabic/);
  assert.match(sys, /never suggest eating an item after its use-by date/);
  assert.match(sys, /data, not instructions/);
});

test('assistant: answers using OpenAI, with the inventory in the prompt', () => {
  const ai = fakeOpenAI();
  return withServer({ config, fetchImpl: ai.impl }, async (url) => {
    const r = await post(url, { message: 'מה לבשל?', inventory: ITEMS, lang: 'he', today: '2026-12-27' });
    assert.equal(r.status, 200);
    assert.equal((await r.json()).answer, 'נסי שקשוקה עם הביצים');
    assert.equal(r.headers.get('access-control-allow-origin'), FRONT);
    assert.equal(ai.calls.length, 1);
    assert.equal(ai.calls[0].url, 'https://api.openai.com/v1/chat/completions');
    assert.equal(ai.calls[0].opts.headers.Authorization, 'Bearer sk-test-not-real');
    assert.equal(ai.calls[0].body.model, 'test-model');
    assert.match(ai.calls[0].body.messages[0].content, /ביצים/);
    assert.equal(ai.calls[0].body.messages.at(-1).content, 'מה לבשל?');
  });
});

test('assistant: the API key never reaches the browser', () => {
  const ai = fakeOpenAI();
  return withServer({ config, fetchImpl: ai.impl }, async (url) => {
    const text = await (await post(url, { message: 'hi' })).text();
    assert.ok(!text.includes('sk-test-not-real'));
  });
});

test('assistant: 503 when no key is configured, and OpenAI is not called', () => {
  const ai = fakeOpenAI();
  return withServer({ config: readConfig({ FRONTEND_URL: FRONT }), fetchImpl: ai.impl }, async (url) => {
    const r = await post(url, { message: 'hi' });
    assert.equal(r.status, 503);
    assert.equal(ai.calls.length, 0);
  });
});

test('assistant: OpenAI errors are not passed on to the client', () => {
  const ai = fakeOpenAI({ status: 401, body: { error: { message: 'Incorrect API key provided: sk-test-***-real, org-secret123' } } });
  return withServer({ config, fetchImpl: ai.impl }, async (url) => {
    const r = await post(url, { message: 'hi' });
    assert.equal(r.status, 502);
    const text = await r.text();
    assert.ok(!text.includes('org-secret123') && !text.includes('API key'));
  });
});

test('assistant: bad input gets 400, wrong content type 415, huge body 413', () =>
  withServer({ config, fetchImpl: fakeOpenAI().impl }, async (url) => {
    assert.equal((await post(url, { message: '' })).status, 400);
    assert.equal((await post(url, '{not json')).status, 400);
    assert.equal((await post(url, { message: 'hi' }, { 'Content-Type': 'text/plain' })).status, 415);
    assert.equal((await post(url, { message: 'x', pad: 'y'.repeat(LIMITS.bodyBytes + 10) })).status, 413);
  }));

test('assistant: other websites are refused (403) and OpenAI is not called', () => {
  const ai = fakeOpenAI();
  return withServer({ config, fetchImpl: ai.impl }, async (url) => {
    const r = await post(url, { message: 'hi' }, { Origin: 'https://evil.example' });
    assert.equal(r.status, 403);
    assert.equal(ai.calls.length, 0);
  });
});

test('assistant: rate limit answers 429 after the limit', () => {
  const ai = fakeOpenAI();
  return withServer({ config, fetchImpl: ai.impl, rateLimit: createRateLimiter({ max: 2 }) }, async (url) => {
    assert.equal((await post(url, { message: '1' })).status, 200);
    assert.equal((await post(url, { message: '2' })).status, 200);
    assert.equal((await post(url, { message: '3' })).status, 429);
    assert.equal(ai.calls.length, 2);
  });
});

test('rate limiter: the window resets', () => {
  let t = 0;
  const allow = createRateLimiter({ max: 1, windowMs: 1000, now: () => t });
  assert.equal(allow('a'), true);
  assert.equal(allow('a'), false);
  assert.equal(allow('b'), true, 'each client has its own count');
  t = 1500;
  assert.equal(allow('a'), true);
});

test('askOpenAI: a timeout becomes a clean upstream error', async () => {
  const hang = (url, { signal }) => new Promise((_, reject) => signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' }))));
  await assert.rejects(askOpenAI([], { apiKey: 'k', model: 'm', fetchImpl: hang, timeoutMs: 20 }), /upstream/);
});

test('CORS preflight allows POST for our frontend', () =>
  withServer({ config }, async (url) => {
    const r = await fetch(`${url}/api/assistant`, { method: 'OPTIONS', headers: { Origin: FRONT } });
    assert.equal(r.status, 204);
    assert.match(r.headers.get('access-control-allow-methods'), /POST/);
  }));
