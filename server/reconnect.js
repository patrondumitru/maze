// server/reconnect.js — resume token handling, grace window, handleDisconnect,
// removePlayer.
'use strict';

const config = require('./config');
const log = require('./log');
const { broadcastAll, lobbyPayload, safeClose } = require('./rooms');
const { forfeit } = require('./game');

// Remove a player from a room for good (intentional leave, or grace expired).
// Reassigns host, refreshes the lobby, and quiets a now-empty race.
function removePlayer(room, p, reason) {
  if (p.graceTimer) { clearTimeout(p.graceTimer); p.graceTimer = null; }
  if (!room.players.has(p.id)) return;
  room.players.delete(p.id);
  if (room.hostId === p.id) {
    const next = room.players.values().next().value;
    room.hostId = next ? next.id : null;
  }
  broadcastAll(room, lobbyPayload(room));
  if (reason) broadcastAll(room, { t: 'event', text: `${p.name} ${reason}`, color: '#7d8590' });
  // If the race can't continue (everyone left), end it quietly.
  if (room.racing && room.players.size === 0) room.racing = false;
}

// A socket dropped. Mid-race (and not finished) we keep the slot alive for a
// grace window so the player can reconnect with their resume token; otherwise
// (lobby, or already finished) we fall back to the normal leave behavior.
function handleDisconnect(room, p) {
  if (!room.players.has(p.id)) return;
  if (room.racing && !p.finished) {
    if (p.disconnected) return; // already in the grace window
    p.disconnected = true;
    p.disconnectedAt = Date.now();
    p.ws = null; // stop sending to the dead socket; resume re-binds a fresh one
    log.info('player disconnected mid-race', { code: room.code, id: p.id, graceMs: config.RECONNECT_GRACE_MS });
    broadcastAll(room, { t: 'event', text: `${p.name} dropped — reconnecting…`, color: '#7d8590' });
    p.graceTimer = setTimeout(() => {
      p.graceTimer = null;
      if (!p.disconnected) return; // resumed in time
      log.info('reconnect grace expired — forfeiting', { code: room.code, id: p.id });
      forfeit(room, p, 'lost connection');
      removePlayer(room, p, null); // forfeit() already announced; remove silently
    }, config.RECONNECT_GRACE_MS);
    return;
  }
  removePlayer(room, p, 'left');
}

module.exports = {
  removePlayer,
  handleDisconnect,
};
