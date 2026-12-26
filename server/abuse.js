// server/abuse.js — per-IP connection cap, room-create rate limit, feedback
// rate limit, clientIp helper, verifyClient for WebSocket origin lockdown.
'use strict';

const config = require('./config');
const log = require('./log');

// ---- Per-IP abuse limits (P0-02) ------------------------------------------
// In-memory only — fine pre-scale; revisit with Redis in Phase 6.
const ipConns = new Map();      // ip → live socket count
const ipCreateLog = new Map();  // ip → array of room-create timestamps (sliding window)
const ipFeedbackLog = new Map(); // ip → array of feedback timestamps (P1-01)

// Behind Caddy the real client IP is the FIRST hop of X-Forwarded-For; the
// rest of the chain is untrusted. Fall back to the direct socket address.
function clientIp(req) {
  const xff = req.headers && req.headers['x-forwarded-for'];
  if (xff) {
    const first = String(xff).split(',')[0].trim();
    if (first) return first;
  }
  return (req.socket && req.socket.remoteAddress) || 'unknown';
}

// Returns true if this IP is allowed another room-create within the window.
function allowRoomCreate(ip) {
  const now = Date.now();
  const entries = ipCreateLog.get(ip) || [];
  const recent = entries.filter((t) => now - t < config.ROOM_CREATE_WINDOW_MS);
  if (recent.length >= config.ROOM_CREATE_MAX) { ipCreateLog.set(ip, recent); return false; }
  recent.push(now);
  ipCreateLog.set(ip, recent);
  return true;
}

// Feedback rate limit (P1-01): max 3 submissions per IP per 5 minutes.
const FEEDBACK_MAX = 3;
const FEEDBACK_WINDOW_MS = 5 * 60 * 1000;

function allowFeedback(ip) {
  const now = Date.now();
  const entries = ipFeedbackLog.get(ip) || [];
  const recent = entries.filter((t) => now - t < FEEDBACK_WINDOW_MS);
  if (recent.length >= FEEDBACK_MAX) { ipFeedbackLog.set(ip, recent); return false; }
  recent.push(now);
  ipFeedbackLog.set(ip, recent);
  return true;
}

// Origin lockdown (P0-03).
function verifyClient(info) {
  if (!config.ALLOWED_ORIGIN) return true; // dev/LAN: no restriction
  const origin = info.req.headers.origin;
  if (origin === config.ALLOWED_ORIGIN) return true;
  log.info('ws upgrade rejected — origin not allowed', { origin: origin || null, allowed: config.ALLOWED_ORIGIN });
  return false;
}

module.exports = {
  ipConns,
  clientIp,
  allowRoomCreate,
  allowFeedback,
  verifyClient,
};
