// Race rules, tested directly against server/game.js with fake sockets.
'use strict';
for (const k of ['SENTRY_DSN', 'DB_URL', 'FEEDBACK_WEBHOOK']) process.env[k] = ''; // blank beats .env
const { test, after } = require('node:test');
const assert = require('node:assert');
const { makeRoom, addPlayer } = require('../server/rooms');
const G = require('../server/game');
const E = require('../shared/engine');

after(() => setImmediate(() => process.exit())); // the idle-room reaper keeps the loop alive

function race(options = {}, names = ['Ann', 'Bob']) {
  const room = makeRoom({ portals: false, ...options });
  const players = names.map((name) => {
    const ws = { OPEN: 1, readyState: 1, log: [], send(m) { this.log.push(JSON.parse(m)); } };
    return addPlayer(room, ws, name);
  });
  room.hostId = players[0].id;
  G.startRound(room);
  return { room, players };
}
const last = (p, t) => p.ws.log.filter((m) => m.t === t).pop();
const go = (room, p, dir) => { p.lastMoveAt = 0; G.handleMove(room, p, dir); };
const openDir = (m, p) => E.DIRECTIONS.find((d) => !E.isBlocked(m.cells, m.cols, m.rows, p.x, p.y, d));
// Put p next to `to`, returning the direction that steps onto it.
function besides(m, p, to) {
  const d = openDir(m, to);
  p.x = to.x + E.DELTA[d].dx; p.y = to.y + E.DELTA[d].dy;
  return E.OPPOSITE[d];
}

test('stepping on a portal teleports, and portal tiles never touch', () => {
  for (let i = 0; i < 50; i++) {
    const { room, players: [p] } = race({ portals: true });
    const ends = room.maze.portals.flat();
    assert.equal(ends.length, 4);
    ends.forEach((a, n) => ends.slice(n + 1).forEach((b) => assert.ok(Math.abs(a.x - b.x) + Math.abs(a.y - b.y) > 1)));
    const [a, b] = room.maze.portals[0];
    go(room, p, besides(room.maze, p, a));
    assert.deepEqual([p.x, p.y], [b.x, b.y]);
    room.racing = false;
  }
});

test('patrol sends a racer back to start, whoever moves', async () => {
  const { room, players: [p, q] } = race({ patrol: true });
  p.score = 50;
  go(room, p, besides(room.maze, p, room.maze.hazard));
  assert.deepEqual([p.x, p.y, p.score], [0, 0, 30]);
  const start = room.maze.hazard;
  Object.assign(q, { x: start.x, y: start.y });
  await new Promise((r) => setTimeout(r, 800));
  assert.notDeepEqual(room.maze.hazard, start, 'patrol walks by itself');
  room.racing = false;
});

test('rivals nearby are refreshed when you move', () => {
  const { room, players: [p, q] } = race();
  const seen = q.ws.log.length;
  room.maze.items.clear();
  go(room, p, openDir(room.maze, p));
  assert.ok(q.ws.log.slice(seen).some((m) => m.t === 'view'));
});

test('curses hit rivals, tell them why, and do nothing after the round', () => {
  const { room, players: [p, q] } = race();
  const curse = () => p.inventory.push({ type: 'trap_rotate', expiryMoves: 99 });
  curse();
  G.handleUseInventory(room, p, 0);
  assert.ok(q.effects.rotation > 0 && p.effects.rotation === 0);
  assert.match(last(q, 'msg').text, /from Ann/);
  curse(); q.effects.rotation = 0;
  room.racing = false;
  G.handleUseInventory(room, p, 0);
  assert.equal(q.effects.rotation, 0);
});

test('held items count down and expire', () => {
  const { room, players: [p] } = race();
  room.maze.items.clear();
  p.inventory = [{ type: 'speed', expiryMoves: 2 }];
  const dir = openDir(room.maze, p);
  go(room, p, dir);
  assert.equal(last(p, 'view').inventory[0].timer, 1);
  go(room, p, E.OPPOSITE[dir]);
  assert.equal(p.inventory.length, 0);
});

test('bumping a wall keeps the item choice; junk directions are ignored', () => {
  const { room, players: [p] } = race();
  p.pendingItem = '0,0';
  go(room, p, 'N');
  go(room, p, 'constructor');
  go(room, p, { a: 1 });
  assert.equal(p.pendingItem, '0,0');
  assert.deepEqual([p.x, p.y], [0, 0]);
});

test('the winner is listed first even when a rival has more points', () => {
  const { room, players: [p, q] } = race();
  q.score = 999;
  go(room, p, besides(room.maze, p, room.maze.goal));
  const { winnerId, standings } = last(q, 'over');
  assert.equal(winnerId, p.id);
  assert.deepEqual(standings.map((s) => s.name), ['Ann', 'Bob']);
});
