// server/rooms.js — room CRUD, lobby payload, idle-room reaper, addPlayer,
// messaging helpers (send, broadcast, safeClose).
'use strict';

const crypto = require('crypto');
const config = require('./config');

// ---- Rooms ----------------------------------------------------------------
const rooms = new Map(); // code → room

function makeRoomCode() {
  // 4 chars, unambiguous alphabet, collision-checked.
  const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  for (;;) {
    let code = '';
    for (let i = 0; i < 4; i++) code += alphabet[crypto.randomInt(alphabet.length)];
    if (!rooms.has(code)) return code;
  }
}

function makeRoom(options = {}) {
  const room = {
    code: makeRoomCode(),
    spectatorToken: crypto.randomBytes(6).toString('hex'), // host-only pass for the big screen
    players: new Map(),     // id → player
    spectators: new Set(),  // ws
    hostId: null,
    racing: false,
    round: 0,
    runnerId: null,         // team escape: the one player who moves; everyone else guides
    maze: null,             // {cells, cols, rows, goal, items}
    lastActivity: Date.now(),
    options: {              // host-configured room features
      compass: !!options.compass,
      portals: options.portals !== false, // default ON
      patrol:  !!options.patrol,
      team:    !!options.team,
    },
  };
  rooms.set(room.code, room);
  return room;
}

function touch(room) { room.lastActivity = Date.now(); }

// ---- Messaging helpers ----------------------------------------------------
function send(ws, msg) {
  if (ws && ws.readyState === ws.OPEN) ws.send(JSON.stringify(msg));
}
function safeClose(ws) { try { ws.close(); } catch { /* already gone */ } }

function broadcastPlayers(room, msg) {
  for (const p of room.players.values()) send(p.ws, msg);
}
function broadcastSpectators(room, msg) {
  for (const ws of room.spectators) send(ws, msg);
}
function broadcastAll(room, msg) {
  broadcastPlayers(room, msg);
  broadcastSpectators(room, msg);
}

function lobbyPayload(room) {
  return {
    t: 'lobby',
    racing: room.racing,
    team: room.options.team,
    players: [...room.players.values()].map((p) => ({
      id: p.id, name: p.name, color: p.color.hex, colorName: p.color.name,
      host: p.id === room.hostId, finished: p.finished, score: p.score, moves: p.moves,
    })),
  };
}

// ---- addPlayer -----------------------------------------------------------
function sanitizeName(raw, fallback) {
  // Letters of any alphabet; nothing that means something in HTML.
  const name = String(raw || '').normalize('NFC').replace(/[^\p{L}\p{M}\p{N}_\s\-']/gu, '').trim().slice(0, 16);
  return name || fallback;
}

let nextPlayerId = 1;
function addPlayer(room, ws, rawName) {
  const used = new Set([...room.players.values()].map((p) => p.color.name));
  const color = config.PLAYER_COLORS.find((c) => !used.has(c.name)) || config.PLAYER_COLORS[0];
  const player = {
    id: nextPlayerId++,
    ws,
    resumeToken: crypto.randomBytes(8).toString('hex'), // per-session secret for reconnect/resume
    disconnected: false,    // true while in the reconnect grace window
    graceTimer: null,       // pending forfeit timer during grace window
    name: sanitizeName(rawName, `Player ${color.name}`),
    color,
    x: 0, y: 0, moves: 0, score: 0,
    finished: false, pendingItem: null,
    effects: { vision: 0, confusion: 0, rotation: 0 },
    inventory: [],
    lastMoveAt: 0,
  };
  room.players.set(player.id, player);
  touch(room);
  return player;
}

// ---- Idle room reaper ----------------------------------------------------
setInterval(() => {
  const now = Date.now();
  for (const [code, room] of rooms) {
    const empty = room.players.size === 0 && room.spectators.size === 0;
    if (empty || now - room.lastActivity > config.ROOM_IDLE_MS) {
      for (const p of room.players.values()) safeClose(p.ws);
      for (const ws of room.spectators) safeClose(ws);
      rooms.delete(code);
    }
  }
}, 60 * 1000);

module.exports = {
  rooms,
  makeRoom,
  touch,
  send,
  safeClose,
  broadcastPlayers,
  broadcastSpectators,
  broadcastAll,
  lobbyPayload,
  addPlayer,
};
