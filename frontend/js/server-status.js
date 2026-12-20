// Shows which environment the app runs in and whether its backend and database
// answer. /config.js is served by frontend/server.js on Railway; when the app is
// opened from a plain static server it is missing, and the app works offline as before.

/** The runtime config, or null when there is no backend (local / offline use). */
export async function loadConfig() {
  try {
    const { CONFIG } = await import('/config.js');
    return CONFIG && CONFIG.apiUrl ? CONFIG : null;
  } catch {
    return null;
  }
}

/**
 * Ask the backend for /api/health.
 * Returns { state: 'none' | 'ok' | 'degraded' | 'offline', env, commit }.
 */
export async function checkServer(config, fetchImpl = fetch, timeoutMs = 6000) {
  if (!config) return { state: 'none' };
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetchImpl(`${config.apiUrl}/api/health`, { signal: ctrl.signal });
    const body = await res.json().catch(() => ({}));
    return { state: res.ok && body.status === 'ok' ? 'ok' : 'degraded', env: body.env || config.env, commit: body.commit };
  } catch {
    return { state: 'offline', env: config.env };
  } finally {
    clearTimeout(timer);
  }
}
