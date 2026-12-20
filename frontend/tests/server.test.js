// Tests for the static server that hosts the frontend (node --test).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { configModule, resolvePath, handle } from '../server.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

async function withServer(fn) {
  const server = createServer(handle);
  await new Promise((r) => server.listen(0, r));
  try {
    await fn(`http://127.0.0.1:${server.address().port}`);
  } finally {
    await new Promise((r) => server.close(r));
  }
}

test('config.js carries the API URL and environment, without a trailing slash', () => {
  const js = configModule({ API_URL: 'https://api-dev.example/', APP_ENV: 'dev' });
  assert.equal(js, 'export const CONFIG = {"apiUrl":"https://api-dev.example","env":"dev"};\n');
  assert.match(configModule({}), /"apiUrl":"","env":"local"/);
});

test('config.js cannot be broken out of with a crafted variable', () => {
  const js = configModule({ API_URL: '"};alert(1);x' });
  assert.equal(JSON.parse(js.slice('export const CONFIG = '.length, -2)).apiUrl, '"};alert(1);x');
});

test('paths stay inside the frontend folder', () => {
  assert.equal(resolvePath('/', ROOT), join(ROOT, 'index.html'));
  assert.equal(resolvePath('/js/app.js?v=2', ROOT), join(ROOT, 'js/app.js'));
  assert.equal(resolvePath('/../backend/src/server.js', ROOT), null, 'cannot climb out of the folder');
  assert.equal(resolvePath('/%2e%2e/%2e%2e/etc/passwd', ROOT), null);
  assert.equal(resolvePath('/%E0%A4%A', ROOT), null, 'bad URL encoding');
  assert.equal(resolvePath('/js/app.js%00.html', ROOT), null, 'null byte');
});

test('server code, package files and dot-files are never served', () => {
  for (const p of ['/server.js', '/package.json', '/.env', '/.git/config', '/node_modules/x.js']) assert.equal(resolvePath(p, ROOT), null, p);
});

test('serves the app, config.js and 404s', () =>
  withServer(async (url) => {
    const home = await fetch(`${url}/`);
    assert.equal(home.status, 200);
    assert.match(home.headers.get('content-type'), /text\/html/);
    assert.equal(home.headers.get('x-content-type-options'), 'nosniff');
    assert.match(await home.text(), /FRESHLOOP/);

    const cfg = await fetch(`${url}/config.js`);
    assert.equal(cfg.status, 200);
    assert.equal(cfg.headers.get('cache-control'), 'no-store');

    assert.equal((await fetch(`${url}/server.js`)).status, 404);
    assert.equal((await fetch(`${url}/missing.js`)).status, 404);
    assert.equal((await fetch(`${url}/`, { method: 'POST' })).status, 405);
  }));
