// Starts the FRESHLOOP API. On Railway, PORT, APP_ENV, DATABASE_URL and
// FRONTEND_URL come from the service's variables (see docs/infrastructure.md).
import { createServer } from 'node:http';
import pg from 'pg';
import { createApp, readConfig } from './app.js';

const config = readConfig();
const port = Number(process.env.PORT) || 3000;

// Neon needs TLS; the connection string from Neon already has sslmode=require.
const pool = config.hasDatabase
  ? new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 5, idleTimeoutMillis: 30_000 })
  : null;
// A dropped idle connection (e.g. Neon scaling to zero) must not crash the server.
pool?.on('error', (e) => console.error('database pool error:', e.message));

const server = createServer(createApp({ config, query: pool ? (sql, params) => pool.query(sql, params) : undefined }));
server.listen(port, () => console.log(`FRESHLOOP backend on :${port} (${config.env}, ${config.commit})`));

const shutdown = () => server.close(() => pool?.end().finally(() => process.exit(0)));
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
