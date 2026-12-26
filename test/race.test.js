// Race rules, tested directly against server/game.js with fake sockets.
'use strict';
for (const k of ['SENTRY_DSN', 'DB_URL', 'FEEDBACK_WEBHOOK']) process.env[k] = ''; // blank beats .env
const { test, after } = require('node:test');
const assert = require('node:assert');
const { makeRoom, addPlayer } = require('../server/rooms');
const G = require('../server/game');
const E = require('../shared/engine');

after(() => setImmediate(() => process.exit())); // the idle-room reaper keeps the loop alive

test('names keep letters of any alphabet but no markup', () => {
  const { players } = race({}, ['Дима', 'Ștefan', '<b>Bob</b>', '🎉']);
  assert.deepEqual(players.map((p) => p.name).slice(0, 3), ['Дима', 'Ștefan', 'bBobb']);
  assert.match(players[3].name, /^Player /);
});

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

test('team escape: knowledge is split, guides point, stars count, roles swap', () => {
  const { room, players: [run, guide] } = race({ team: true });
  assert.equal(last(run, 'start').role, 'runner');
  assert.equal(last(guide, 'start').role, 'guide');
  assert.equal(last(run, 'guide_map'), undefined, 'runner never gets the map');
  assert.equal(last(guide, 'view'), undefined);
  assert.ok(!('hazard' in last(guide, 'guide_map')) && !('items' in last(guide, 'guide_map')), 'guide is not told about danger');
  const view = last(run, 'view');
  assert.ok(view.tiles.every((t, i) => i === 4 || t.w <= 0) && view.heat === null, 'runner only sees own walls');

  go(room, guide, 'E');
  assert.equal(last(run, 'hint').dir, 'E');
  assert.deepEqual([guide.x, guide.moves, run.x], [0, 0, 0], 'pointing moves nobody');

  room.maze.hazard = null;
  room.maze.items.clear();
  const dir = openDir(room.maze, run);
  room.maze.items.set(E.keyOf(E.DELTA[dir].dx, E.DELTA[dir].dy), 'star');
  go(room, run, dir);
  assert.equal(run.stars, 1);
  assert.equal(last(run, 'prompt'), undefined);
  assert.deepEqual([last(guide, 'guide').x, last(guide, 'guide').y], [run.x, run.y]);

  go(room, run, besides(room.maze, run, room.maze.goal));
  assert.equal(last(guide, 'over').team.stars, 1);
  G.startRound(room);
  assert.equal(last(guide, 'start').role, 'runner');
  G.forfeit(room, guide, 'left');
  assert.equal(last(run, 'over').winnerId, null, 'the round ends if the runner is gone');
});

test('the winner is listed first even when a rival has more points', () => {
  const { room, players: [p, q] } = race();
  q.score = 999;
  go(room, p, besides(room.maze, p, room.maze.goal));
  const { winnerId, standings } = last(q, 'over');
  assert.equal(winnerId, p.id);
  assert.deepEqual(standings.map((s) => s.name), ['Ann', 'Bob']);
});
