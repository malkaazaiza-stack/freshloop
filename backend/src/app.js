// FRESHLOOP API. Kept free of Node's network setup so tests can call it directly.
import { validateRequest, buildMessages, askOpenAI, createRateLimiter, InputError, LIMITS } from './assistant.js';

/** The tables db/schema.sql creates; /api/health reports if any is missing. */
export const EXPECTED_TABLES = ['history', 'items', 'notifications', 'receipts', 'users'];

/** Settings that come from the environment (Railway variables). */
export function readConfig(env = process.env) {
  return {
    env: env.APP_ENV || 'local',
    // Railway sets this to the commit it deployed.
    commit: (env.RAILWAY_GIT_COMMIT_SHA || env.GIT_COMMIT || 'unknown').slice(0, 7),
    // Only the frontend of the same environment may call this API from a browser.
    frontendUrl: (env.FRONTEND_URL || '').replace(/\/+$/, ''),
    hasDatabase: Boolean(env.DATABASE_URL),
    // AI assistant (optional): without a key the endpoint answers 503.
    openaiKey: env.OPENAI_API_KEY || '',
    openaiModel: env.OPENAI_MODEL || 'gpt-4o-mini',
  };
}

function send(res, status, body, headers = {}) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...headers,
  });
  res.end(JSON.stringify(body));
}

/** CORS headers: only for the frontend of this environment, never "*". */
export function corsHeaders(origin, config) {
  if (!origin || !config.frontendUrl || origin !== config.frontendUrl) return {};
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    Vary: 'Origin',
  };
}

/** Check the database: reachable, and all schema tables present. Never throws. */
export async function checkDatabase(query) {
  if (!query) return { ok: false, error: 'DATABASE_URL is not set' };
  const started = Date.now();
  try {
    const { rows } = await query(
      "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_name = ANY($1)",
      [EXPECTED_TABLES],
    );
    const found = rows.map((r) => r.table_name);
    const missing = EXPECTED_TABLES.filter((t) => !found.includes(t));
    return { ok: missing.length === 0, latencyMs: Date.now() - started, missingTables: missing };
  } catch (e) {
    // Don't leak connection details (host names, users) to the client.
    return { ok: false, error: 'database unreachable', latencyMs: Date.now() - started, detail: e.code || undefined };
  }
}

/** Read a JSON body, refusing anything over `limit` bytes. */
function readJson(req, limit) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    // Past the limit, keep reading but drop the data, so the client still gets a clean answer.
    req.on('data', (c) => {
      size += c.length;
      if (size <= limit) chunks.push(c);
    });
    req.on('end', () => {
      if (size > limit) return reject(Object.assign(new InputError('body too large'), { status: 413 }));
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'));
      } catch {
        reject(new InputError('invalid JSON'));
      }
    });
    req.on('error', reject);
  });
}

/** The client address, also behind Railway's proxy. */
const clientKey = (req) => String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();

/**
 * Build the request handler.
 * @param {{ config: ReturnType<typeof readConfig>, query?: (sql: string, params?: unknown[]) => Promise<{rows: any[]}>, fetchImpl?: typeof fetch, rateLimit?: (key: string) => boolean }} deps
 */
export function createApp({ config, query, fetchImpl = fetch, rateLimit = createRateLimiter() }) {
  return async function handle(req, res) {
    const path = req.url.split('?')[0];
    const cors = corsHeaders(req.headers.origin, config);

    if (req.method === 'OPTIONS') {
      res.writeHead(cors['Access-Control-Allow-Origin'] ? 204 : 403, cors).end();
      return;
    }

    if (req.method === 'GET' && path === '/api/health') {
      const db = await checkDatabase(query);
      send(
        res,
        db.ok ? 200 : 503,
        { status: db.ok ? 'ok' : 'degraded', service: 'freshloop-backend', env: config.env, commit: config.commit, db },
        cors,
      );
      return;
    }

    if (req.method === 'POST' && path === '/api/assistant') {
      // Browsers may call it only from this environment's frontend.
      if (req.headers.origin && !cors['Access-Control-Allow-Origin']) return send(res, 403, { error: 'origin not allowed' });
      if (!config.openaiKey) return send(res, 503, { error: 'assistant not configured' }, cors);
      if (!String(req.headers['content-type'] || '').includes('application/json')) return send(res, 415, { error: 'use application/json' }, cors);
      if (!rateLimit(clientKey(req))) return send(res, 429, { error: 'too many requests, try again later' }, cors);
      let input;
      try {
        input = validateRequest(await readJson(req, LIMITS.bodyBytes));
      } catch (e) {
        return send(res, e instanceof InputError ? e.status || 400 : 500, { error: e instanceof InputError ? e.message : 'bad request' }, cors);
      }
      try {
        const answer = await askOpenAI(buildMessages(input), { apiKey: config.openaiKey, model: config.openaiModel, fetchImpl });
        return send(res, 200, { answer }, cors);
      } catch {
        return send(res, 502, { error: 'the assistant is not available right now' }, cors);
      }
    }

    send(res, 404, { error: 'not found' }, cors);
  };
}
