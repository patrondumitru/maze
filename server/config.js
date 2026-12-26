// server/config.js — tunables, env loader, Sentry init, ALLOWED_ORIGIN.
'use strict';

const fs = require('fs');
const path = require('path');
const pkg = require('../package.json');
const log = require('./log');

// Minimal .env loader (no dependency): populate process.env from a .env file if
// present. Docker/compose pass env directly; this makes `node server.js` locally
// pick up the same values. Existing env always wins.
try {
  const envPath = path.join(__dirname, '..', '.env');
  if (fs.existsSync(envPath)) {
    for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
      const m = line.match(/^\s*([\w.-]+)\s*=\s*(.*)\s*$/);
      if (m && !(m[1] in process.env)) {
        process.env[m[1]] = m[2].trim().replace(/^["']|["']$/g, '');
      }
    }
  }
} catch { /* no .env — fine */ }

// Sentry (server-side error tracking) — optional. Only initialises if SENTRY_DSN
// is set AND @sentry/node is installed (it is in production via the Dockerfile's
// npm install). Locally without the package, the server runs fine and logs a hint.
let Sentry = null;
if (process.env.SENTRY_DSN) {
  try {
    Sentry = require('@sentry/node');
    Sentry.init({
      dsn: process.env.SENTRY_DSN,
      release: `led-matrix-maze@${pkg.version}`,
      environment: process.env.NODE_ENV || 'development',
    });
  } catch {
    Sentry = null;
    console.warn('[telemetry] SENTRY_DSN is set but @sentry/node is not installed — run: npm install');
  }
}

const PORT = process.env.PORT || 8000;
const PUBLIC_DIR = path.join(__dirname, '..', 'public');
const SHARED_DIR = path.join(__dirname, '..', 'shared');

// ---- Tunables -------------------------------------------------------------
const MAX_PLAYERS_PER_ROOM = 8;
const ROOM_IDLE_MS = 30 * 60 * 1000;     // empty/idle rooms are reaped
const RECONNECT_GRACE_MS = Number(process.env.RECONNECT_GRACE_MS) || 30 * 1000; // dropped mid-race: keep slot alive this long
const MOVE_MIN_INTERVAL_MS = 60;          // server-side rate limit per player
const MAX_MSG_BYTES = 1024;               // drop oversized frames
const BASE_RADIUS = 1;                    // 3x3 fog-of-war window
const VISION_RADIUS = 2;                  // 5x5 while boosted
const VISION_DURATION = 10;               // moves
const CONFUSION_DURATION = 6;             // moves
const RACE_MAZE = { size: 13, braid: 0.18 }; // shared race maze tuning
const MAX_CONN_PER_IP = Number(process.env.MAX_CONN_PER_IP) || 10; // concurrent sockets per IP
const ROOM_CREATE_MAX = Number(process.env.ROOM_CREATE_MAX) || 5;  // rooms per IP ...
const ROOM_CREATE_WINDOW_MS = 60 * 1000;                           // ... per this window
const MAX_INVENTORY = 3;
const INVENTORY_ITEM_LIFETIME = 30;         // moves until item expires in inventory
const ROTATION_DURATION = 10;               // moves a Rotation Curse lasts
const PORTAL_PAIRS = 2;                     // linked teleport pairs per race maze
const TEAM_MAZE = { size: 11, braid: 0.3 };  // team escape: smaller, more ways round the ghost
const TEAM_STARS = 8;
const STAR_SCORE = 10;
const PATROL_STEP_MS = 700;                 // how often the patrol takes a step
const PATROL_PENALTY = 20;                  // points lost when it catches you

const PLAYER_COLORS = [
  { name: 'Green',  hex: '#39ff88' },
  { name: 'Amber',  hex: '#ffb84d' },
  { name: 'Cyan',   hex: '#66e0ff' },
  { name: 'Violet', hex: '#c264ff' },
  { name: 'Red',    hex: '#ff5d5d' },
  { name: 'Gold',   hex: '#ffd23f' },
  { name: 'Pink',   hex: '#ff7ad9' },
  { name: 'White',  hex: '#f4f7ff' },
];

// Origin lockdown (P0-03). When ALLOWED_ORIGIN is set we reject upgrades whose
// Origin header doesn't match exactly (CSWSH defence behind Caddy). When it's
// UNSET we allow everything — preserves local/LAN dev and the smoke test, which
// connect with no Origin header.
const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || '';
const DB_URL = process.env.DB_URL || '';

module.exports = {
  Sentry,
  PORT,
  PUBLIC_DIR,
  SHARED_DIR,
  DB_URL,
  MAX_PLAYERS_PER_ROOM,
  ROOM_IDLE_MS,
  RECONNECT_GRACE_MS,
  MOVE_MIN_INTERVAL_MS,
  MAX_MSG_BYTES,
  BASE_RADIUS,
  VISION_RADIUS,
  VISION_DURATION,
  CONFUSION_DURATION,
  RACE_MAZE,
  MAX_CONN_PER_IP,
  ROOM_CREATE_MAX,
  ROOM_CREATE_WINDOW_MS,
  MAX_INVENTORY,
  INVENTORY_ITEM_LIFETIME,
  ROTATION_DURATION,
  PORTAL_PAIRS,
  TEAM_MAZE,
  TEAM_STARS,
  STAR_SCORE,
  PATROL_STEP_MS,
  PATROL_PENALTY,
  PLAYER_COLORS,
  ALLOWED_ORIGIN,
  pkg,
};
