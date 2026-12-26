// server/db.js — thin Postgres pool wrapper (P2-01).
//
// If DB_URL is set, creates a pg.Pool and exports query/getPool/close.
// If DB_URL is unset, exports no-op stubs that log a warning so the server
// can boot and pass tests without a database.
'use strict';

const DB_URL = process.env.DB_URL;

if (DB_URL) {
  const { Pool } = require('pg');

  const pool = new Pool({
    connectionString: DB_URL,
    ssl: { rejectUnauthorized: false },
  });

  // Log pool-level errors (lost connections, etc.) instead of crashing.
  pool.on('error', (err) => {
    console.error(JSON.stringify({ level: 'error', msg: 'pg pool error', err: err.message, ts: Date.now() }));
  });

  module.exports = {
    /** Run a parameterised query: db.query('SELECT ...', [val]) */
    query: (text, params) => pool.query(text, params),

    /** Get the raw pool (useful for transactions via pool.connect()). */
    getPool: () => pool,

    /** Drain the pool for graceful shutdown. */
    close: () => pool.end(),
  };
} else {
  let warned = false;
  const warn = () => {
    if (!warned) {
      console.warn('[db] DB_URL is not set — database calls are no-ops.');
      warned = true;
    }
  };

  module.exports = {
    query: () => { warn(); return Promise.resolve({ rows: [], rowCount: 0 }); },
    getPool: () => { warn(); return null; },
    close: () => Promise.resolve(),
  };
}
