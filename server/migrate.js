#!/usr/bin/env node
// server/migrate.js — standalone migration runner for LED Matrix Maze.
//
// Usage:  node server/migrate.js
//
// Reads DB_URL from environment (or .env via config.js), connects to Postgres,
// creates the _migrations tracking table if needed, then applies any pending
// .sql files from server/migrations/ in sorted order. Each migration runs
// inside a transaction together with its _migrations record so it is atomic.
//
// Idempotent: safe to re-run — already-applied files are skipped.
// Exit codes: 0 = success, 1 = error.
'use strict';

// Load .env (config.js handles this) so DB_URL is available.
require('./config');

const fs = require('fs');
const path = require('path');
const { Client } = require('pg');

const MIGRATIONS_DIR = path.join(__dirname, 'migrations');

async function run() {
  const dbUrl = process.env.DB_URL;
  if (!dbUrl) {
    console.log('[migrate] DB_URL is not set — nothing to do.');
    console.log('[migrate] Set DB_URL in .env or environment to run migrations.');
    process.exit(0);
  }

  const client = new Client({
    connectionString: dbUrl,
    ssl: { rejectUnauthorized: false },
  });

  try {
    console.log('[migrate] Connecting to database...');
    await client.connect();
    console.log('[migrate] Connected.');

    // Ensure the _migrations tracking table exists.
    await client.query(`
      CREATE TABLE IF NOT EXISTS _migrations (
        id         SERIAL PRIMARY KEY,
        name       TEXT NOT NULL UNIQUE,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
    `);

    // Read which migrations have already been applied.
    const { rows: applied } = await client.query(
      'SELECT name FROM _migrations ORDER BY name'
    );
    const appliedSet = new Set(applied.map((r) => r.name));

    // Discover .sql files in the migrations directory, sorted by filename.
    const files = fs
      .readdirSync(MIGRATIONS_DIR)
      .filter((f) => f.endsWith('.sql'))
      .sort();

    let count = 0;
    for (const file of files) {
      if (appliedSet.has(file)) {
        console.log(`[migrate] ${file} — already applied, skipping.`);
        continue;
      }

      const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8');
      console.log(`[migrate] Applying ${file}...`);

      // Run the migration and its tracking record inside a single transaction.
      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query(
          'INSERT INTO _migrations (name) VALUES ($1)',
          [file]
        );
        await client.query('COMMIT');
        console.log(`[migrate] ${file} — applied.`);
        count++;
      } catch (err) {
        await client.query('ROLLBACK');
        console.error(`[migrate] ${file} — FAILED:`, err.message);
        process.exit(1);
      }
    }

    if (count === 0) {
      console.log('[migrate] All migrations already applied — nothing to do.');
    } else {
      console.log(`[migrate] Done. ${count} migration(s) applied.`);
    }
  } catch (err) {
    console.error('[migrate] Error:', err.message);
    process.exit(1);
  } finally {
    await client.end();
  }
}

run();
