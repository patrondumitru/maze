// server/protocol.js — WebSocket message dispatch (the big switch on msg.t).
'use strict';

const { WebSocketServer } = require('ws');
const config = require('./config');
const log = require('./log');
const { ipConns, clientIp, allowRoomCreate, verifyClient } = require('./abuse');
const { rooms, makeRoom, touch, send, safeClose, broadcastAll, lobbyPayload, addPlayer } = require('./rooms');
const { handleMove, handleItem, handleUseInventory, handleDropInventory, startRound, startPayload, forfeit, sendView, spectatePayload, sendSpectateState } = require('./game');
const { handleDisconnect } = require('./reconnect');

let wss; // hoisted so gracefulShutdown can close it

function attachWs(server) {
  wss = new WebSocketServer({ server, path: '/ws', maxPayload: config.MAX_MSG_BYTES, verifyClient });

  wss.on('connection', (ws, req) => {
    const ip = clientIp(req);
    const count = (ipConns.get(ip) || 0) + 1;
    if (count > config.MAX_CONN_PER_IP) {
      log.info('connection rejected — per-IP cap', { ip, count, cap: config.MAX_CONN_PER_IP });
      send(ws, { t: 'error', text: 'Too many connections from your network.' });
      safeClose(ws);
      return;
    }
    ipConns.set(ip, count);

    ws.isAlive = true;
    ws.on('pong', () => { ws.isAlive = true; });

    let room = null;
    let player = null;
    let spectating = false;

    ws.on('message', (raw) => {
      let msg;
      try { msg = JSON.parse(raw); } catch { return; }
      if (!msg || typeof msg.t !== 'string') return;

      switch (msg.t) {
        case 'create': {
          if (room) return;
          if (!allowRoomCreate(ip)) {
            log.info('room create rejected — rate limit', { ip, max: config.ROOM_CREATE_MAX, windowMs: config.ROOM_CREATE_WINDOW_MS });
            return send(ws, { t: 'error', text: 'Too many rooms created — wait a minute and try again.' });
          }
          // Sanitize options: only accept known boolean keys to prevent prototype pollution
          const rawOpts = msg.options && typeof msg.options === 'object' ? msg.options : {};
          room = makeRoom({
            compass: !!rawOpts.compass,
            portals: rawOpts.portals !== false,
            patrol:  !!rawOpts.patrol,
            team:    !!rawOpts.team,
          });
          player = addPlayer(room, ws, msg.name);
          room.hostId = player.id;
          send(ws, { t: 'joined', code: room.code, id: player.id, color: player.color.hex, colorName: player.color.name, host: true, specToken: room.spectatorToken, resumeToken: player.resumeToken });
          broadcastAll(room, lobbyPayload(room));
          break;
        }
        case 'join': {
          if (room) return;
          const target = rooms.get(String(msg.code || '').toUpperCase());
          if (!target) return send(ws, { t: 'error', text: 'Room not found. Check the code.' });
          if (target.players.size >= config.MAX_PLAYERS_PER_ROOM) return send(ws, { t: 'error', text: 'Room is full (8 players max).' });
          if (target.racing) return send(ws, { t: 'error', text: 'Race in progress — join after this round.' });
          room = target;
          player = addPlayer(room, ws, msg.name);
          send(ws, { t: 'joined', code: room.code, id: player.id, color: player.color.hex, colorName: player.color.name, host: room.hostId === player.id, resumeToken: player.resumeToken });
          broadcastAll(room, lobbyPayload(room));
          broadcastAll(room, { t: 'event', text: `${player.name} joined as ${player.color.name}`, color: player.color.hex });
          break;
        }
        case 'resume': {
          if (room) return; // already bound to a room on this socket
          const target = rooms.get(String(msg.code || '').toUpperCase());
          if (!target) return send(ws, { t: 'error', text: 'Session expired — rejoin the room.' });
          const id = parseInt(msg.id, 10);
          const cand = Number.isInteger(id) ? target.players.get(id) : null;
          // Constant-ish checks: player must exist, be in the grace window, and
          // the token must match exactly. A bad/expired token falls back to join.
          if (!cand || !cand.disconnected || typeof msg.resumeToken !== 'string' ||
              msg.resumeToken !== cand.resumeToken) {
            log.info('resume rejected', { code: target.code, id });
            return send(ws, { t: 'error', text: 'Could not resume your session.' });
          }
          // Success: re-bind the live socket to the existing player object.
          room = target;
          player = cand;
          if (player.graceTimer) { clearTimeout(player.graceTimer); player.graceTimer = null; }
          player.disconnected = false;
          player.ws = ws;
          log.info('player resumed', { code: room.code, id: player.id });
          send(ws, {
            t: 'joined', code: room.code, id: player.id,
            color: player.color.hex, colorName: player.color.name,
            host: room.hostId === player.id, resumeToken: player.resumeToken, resumed: true,
          });
          send(ws, lobbyPayload(room));
          if (room.racing && room.maze && !player.finished) {
            send(ws, startPayload(room, player));
            sendView(room, player); // re-send only THIS player's fog-of-war viewport
          } else if (!room.racing && room.maze) {
            // Round is over for everyone: the post-round reveal is public, so the
            // full maze is fine here. (Never reveal it while others still race —
            // a finished/forfeited player must not get the layout mid-round.)
            send(ws, spectatePayload(room));
          } else if (room.racing && room.maze && player.finished) {
            // Finished/forfeited but others still race: lobby only, no maze.
            send(ws, lobbyPayload(room));
          }
          broadcastAll(room, { t: 'event', text: `${player.name} reconnected`, color: player.color.hex });
          touch(room);
          break;
        }
        case 'spectate': {
          if (room) return;
          const target = rooms.get(String(msg.code || '').toUpperCase());
          if (!target) return send(ws, { t: 'error', text: 'Room not found. Check the code.' });
          // Spectating reveals the whole maze, so it requires the host's pass.
          // Players only ever have the join code, never this token — that's the lock.
          if (msg.token !== target.spectatorToken) {
            return send(ws, { t: 'error', text: 'Spectator pass required. Ask the host for the big-screen link.' });
          }
          room = target;
          spectating = true;
          room.spectators.add(ws);
          send(ws, { t: 'joined', code: room.code, spectator: true });
          send(ws, lobbyPayload(room));
          if (room.maze) send(ws, spectatePayload(room));
          touch(room);
          break;
        }
        case 'start':
        case 'again': {
          if (!room || !player || player.id !== room.hostId || room.racing) return;
          if (room.options.team && room.players.size < 2) {
            return send(ws, { t: 'error', text: 'Team escape needs at least 2 players.' });
          }
          startRound(room);
          break;
        }
        case 'move':
          if (room && player) handleMove(room, player, msg.dir);
          break;
        case 'item':
          if (room && player) handleItem(room, player, msg.action);
          break;
        case 'use_inv': {
          if (!room || !player) break;
          const slot = parseInt(msg.slot);
          handleUseInventory(room, player, slot);
          break;
        }
        case 'drop_inv': {
          if (!room || !player) break;
          const slot = parseInt(msg.slot);
          handleDropInventory(room, player, slot);
          break;
        }
        case 'hidden':
          // Player backgrounded the tab / switched away mid-race. Leaving the
          // game forfeits the round — this is the deterrent against peeking at
          // a spectator screen on a second device.
          // Team escape has nothing to peek at, so a glance at another app is fine.
          if (room && player && !room.options.team) forfeit(room, player, 'left the game');
          break;
      }
    });

    ws.on('close', () => {
      // Decrement the per-IP connection count for every socket that got past
      // the cap (i.e. reached this connection handler).
      const left = (ipConns.get(ip) || 1) - 1;
      if (left <= 0) ipConns.delete(ip); else ipConns.set(ip, left);

      if (!room) return;
      if (spectating) {
        room.spectators.delete(ws);
        return;
      }
      // Ignore stale close events from a socket the player already moved off of
      // (e.g. after a successful resume re-bound them to a new socket).
      if (player && player.ws === ws) handleDisconnect(room, player);
    });
  });

  // Heartbeat: drop dead sockets (phones that locked, boards that browned out).
  // terminate() emits 'close', which funnels into handleDisconnect — so a player
  // killed by the heartbeat mid-race gets the reconnect grace window, not a hard
  // forfeit.
  setInterval(() => {
    for (const ws of wss.clients) {
      if (!ws.isAlive) { ws.terminate(); continue; }
      ws.isAlive = false;
      ws.ping();
    }
  }, 30 * 1000);
}

function getWss() { return wss; }

module.exports = { attachWs, getWss };
