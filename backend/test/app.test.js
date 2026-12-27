import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createApp, readConfig, corsHeaders, checkDatabase, EXPECTED_TABLES } from '../src/app.js';

const FRONT = 'https://freshloop-dev.up.railway.app';
const config = readConfig({ APP_ENV: 'dev', RAILWAY_GIT_COMMIT_SHA: 'abcdef1234', FRONTEND_URL: `${FRONT}/`, DATABASE_URL: 'x' });

const allTables = async () => ({ rows: EXPECTED_TABLES.map((table_name) => ({ table_name })) });

/** Start the app on a random port, run fn(baseUrl), then stop it. */
async function withServer(deps, fn) {
  const server = createServer(createApp(deps));
  await new Promise((r) => server.listen(0, r));
  try {
    await fn(`http://127.0.0.1:${server.address().port}`);
  } finally {
    await new Promise((r) => server.close(r));
  }
}

test('readConfig: defaults, short commit, trailing slash removed', () => {
  assert.deepEqual(readConfig({}), { env: 'local', commit: 'unknown', frontendUrl: '', hasDatabase: false, openaiKey: '', openaiModel: 'gpt-4o-mini' });
  assert.equal(config.commit, 'abcdef1');
  assert.equal(config.frontendUrl, FRONT);
});

test('health: 200 with env and commit when every table exists', () =>
  withServer({ config, query: allTables }, async (url) => {
    const r = await fetch(`${url}/api/health`);
    assert.equal(r.status, 200);
    const body = await r.json();
    assert.equal(body.status, 'ok');
    assert.equal(body.env, 'dev');
    assert.equal(body.commit, 'abcdef1');
    assert.deepEqual(body.db.missingTables, []);
  }));

test('health: 503 and names the missing tables', () =>
  withServer({ config, query: async () => ({ rows: [{ table_name: 'users' }] }) }, async (url) => {
    const r = await fetch(`${url}/api/health`);
    assert.equal(r.status, 503);
    assert.deepEqual((await r.json()).db.missingTables, ['history', 'items', 'notifications', 'receipts']);
  }));

test('health: 503 without a database, and no crash', () =>
  withServer({ config: readConfig({}), query: undefined }, async (url) => {
    const r = await fetch(`${url}/api/health`);
    assert.equal(r.status, 503);
    assert.equal((await r.json()).db.error, 'DATABASE_URL is not set');
  }));

test('health: a database error does not leak its message', async () => {
  const secret = 'connect ECONNREFUSED ep-secret-host.neon.tech user=neondb_owner';
  const db = await checkDatabase(async () => {
    const e = new Error(secret);
    e.code = 'ECONNREFUSED';
    throw e;
  });
  assert.equal(db.ok, false);
  assert.equal(db.error, 'database unreachable');
  assert.ok(!JSON.stringify(db).includes('neon.tech'));
});

test('CORS: only the frontend of the same environment is allowed', () => {
  assert.equal(corsHeaders(FRONT, config)['Access-Control-Allow-Origin'], FRONT);
  assert.deepEqual(corsHeaders('https://freshloop-production.up.railway.app', config), {});
  assert.deepEqual(corsHeaders('https://evil.example', config), {});
  assert.deepEqual(corsHeaders(undefined, config), {});
  assert.deepEqual(corsHeaders(FRONT, readConfig({})), {}, 'no FRONTEND_URL means no browser access');
});

test('CORS preflight: 204 for our frontend, 403 for others', () =>
  withServer({ config, query: allTables }, async (url) => {
    assert.equal((await fetch(`${url}/api/health`, { method: 'OPTIONS', headers: { Origin: FRONT } })).status, 204);
    assert.equal((await fetch(`${url}/api/health`, { method: 'OPTIONS', headers: { Origin: 'https://evil.example' } })).status, 403);
  }));

test('unknown paths: 404 JSON', () =>
  withServer({ config, query: allTables }, async (url) => {
    const r = await fetch(`${url}/nope`);
    assert.equal(r.status, 404);
    assert.equal((await r.json()).error, 'not found');
  }));
