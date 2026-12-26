// server/game.js — handleMove, handleItem, startRound, endRound, forfeit,
// sendView, spectator payloads, inventory use/drop.
'use strict';

const crypto = require('crypto');
const E = require('../shared/engine');
const config = require('./config');
const { send, broadcastPlayers, broadcastSpectators, broadcastAll, lobbyPayload, touch } = require('./rooms');

// Multiplayer item pool — server applies effects, clients just display.
// deliverable:true items target all opponents instead of the caster.
function applyToOpponents(sender, room, text, fn) {
  for (const p of room.players.values()) {
    if (p.id === sender.id || p.finished) continue;
    fn(p);
    send(p.ws, { t: 'msg', text: `${text} (from ${sender.name})`, good: false });
  }
}

const MP_ITEMS = {
  speed:        { label: 'Speed Boost',    good: true,  apply: (p) => { p.score += 15; return '⚡ Speed Boost! +15 pts'; } },
  vision:       { label: 'Vision Boost',   good: true,  apply: (p) => { p.effects.vision = config.VISION_DURATION; p.effects.confusion = 0; return `👁 Vision Boost! 5x5 view for ${config.VISION_DURATION} moves`; } },
  confusion:    { label: 'Confusion Trap', good: false, apply: (p) => { p.effects.confusion = config.CONFUSION_DURATION; p.effects.vision = 0; return `💫 Confusion Trap! Blinded for ${config.CONFUSION_DURATION} moves`; } },
  slow:         { label: 'Slow Trap',      good: false, apply: (p) => { p.score = Math.max(0, p.score - 10); return '🐌 Slow Trap! -10 pts'; } },
  lucky:        { label: 'Lucky Star',     good: true,  apply: (p) => { const b = 15 + Math.max(0, 20 - p.moves); p.score += b; return `⭐ Lucky Star! +${b} pts`; } },
  // Deliverable traps — activated from inventory, hit all opponents
  trap_rotate:  { label: 'Rotation Curse', good: false, deliverable: true, apply: (p, room) => {
    applyToOpponents(p, room, '🔄 Rotation Curse! Your view is upside down', (opp) => { opp.effects.rotation = config.ROTATION_DURATION; });
    return '🔄 Rotation Curse sent to all opponents!';
  } },
  trap_slow:    { label: 'Slow Curse',     good: false, deliverable: true, apply: (p, room) => {
    applyToOpponents(p, room, '🐌 Slow Curse! -10 pts', (opp) => { opp.score = Math.max(0, opp.score - 10); });
    return '🐌 Slow Curse sent to all opponents!';
  } },
  trap_blind:   { label: 'Blind Curse',    good: false, deliverable: true, apply: (p, room) => {
    applyToOpponents(p, room, '💫 Blind Curse!', (opp) => { opp.effects.confusion = config.CONFUSION_DURATION; opp.effects.vision = 0; });
    return '💫 Blind Curse sent to all opponents!';
  } },
};
const MP_POOL = Object.keys(MP_ITEMS);

// ---- Per-player viewport ----------------------------------------------------
function radiusFor(p) {
  if (p.effects.confusion > 0) return 0;
  if (p.effects.vision > 0) return config.VISION_RADIUS;
  return config.BASE_RADIUS;
}

// ---- Team escape ------------------------------------------------------------
// One maze, split knowledge. The runner moves, and alone sees stars and the
// ghost, but only the walls of their own tile. Guides see every wall and the
// exit, but not the danger. Nobody can do it well without talking.
const isGuide = (room, p) => !!room.runnerId && p.id !== room.runnerId;

function sendGuideMap(room, p) {
  const { cells, cols, rows, goal } = room.maze;
  const runner = room.players.get(room.runnerId);
  if (!runner) return;
  send(p.ws, { t: 'guide_map', cols, rows, walls: E.packWalls(cells, cols, rows), goal, x: runner.x, y: runner.y, color: runner.color.hex, moves: runner.moves, score: runner.score });
}

function sendHint(room, guide, dir) {
  const runner = room.players.get(room.runnerId);
  if (runner) send(runner.ws, { t: 'hint', dir });
  send(guide.ws, { t: 'hint', dir });
}

function startPayload(room, p) {
  const runner = room.players.get(room.runnerId);
  return {
    t: 'start', cols: room.maze.cols, rows: room.maze.rows, round: room.round, options: room.options,
    role: !runner ? null : isGuide(room, p) ? 'guide' : 'runner', runnerName: runner ? runner.name : null,
  };
}

function portalAt(maze, x, y) {
  for (const [a, b] of maze.portals) {
    if (a.x === x && a.y === y) return b;
    if (b.x === x && b.y === y) return a;
  }
  return null;
}

const sameTile = (a, b) => !!a && !!b && a.x === b.x && a.y === b.y;

// Something changed on these tiles: refresh every racer who can see one, so
// rivals and the patrol move on screen even while you stand still.
function refreshWatchers(room, tiles, exceptId) {
  for (const q of room.players.values()) {
    if (q.id === exceptId || q.finished || isGuide(room, q)) continue;
    const r = radiusFor(q);
    if (tiles.some((t) => Math.abs(t.x - q.x) <= r && Math.abs(t.y - q.y) <= r)) sendView(room, q);
  }
}

function sendView(room, p) {
  if (isGuide(room, p)) { sendGuideMap(room, p); return; }
  const { cells, cols, rows, goal, items, hazard } = room.maze;
  const r = radiusFor(p);
  const size = r * 2 + 1;
  const tiles = new Array(size * size);

  // Index other players by tile for the marker overlay.
  const others = new Map();
  for (const q of room.players.values()) {
    if (q.id === p.id) continue;
    const k = E.keyOf(q.x, q.y);
    if (!others.has(k)) others.set(k, []);
    others.get(k).push(q.color.hex);
  }

  for (let vy = 0; vy < size; vy++) {
    for (let vx = 0; vx < size; vx++) {
      const mx = p.x + (vx - r), my = p.y + (vy - r);
      if (mx < 0 || my < 0 || mx >= cols || my >= rows) {
        tiles[vy * size + vx] = { w: -1 };
        continue;
      }
      const k = E.keyOf(mx, my);
      tiles[vy * size + vx] = {
        w: room.runnerId && (mx !== p.x || my !== p.y) ? 0 : E.wallMask(cells[my][mx]),
        g: mx === goal.x && my === goal.y ? 1 : 0,
        i: items.has(k) ? 1 : 0,
        o: portalAt(room.maze, mx, my) ? 1 : undefined,
        h: sameTile(hazard, { x: mx, y: my }) ? 1 : undefined,
        p: others.get(k) || undefined,
      };
    }
  }

  const opts = room.options || {};
  send(p.ws, {
    t: 'view',
    x: p.x, y: p.y, radius: r, tiles,
    moves: p.moves, score: p.score,
    effects: p.effects,
    inventory: p.inventory.map((item) => ({
      deliverable: !!(MP_ITEMS[item.type] && MP_ITEMS[item.type].deliverable),
      timer: item.expiryMoves - p.moves,
    })),
    // Heat: 0..100 proximity to exit (no direction revealed)
    heat: room.runnerId ? null : heatFor(room, p),
    // Compass: angle in degrees (0=N, 90=E) when room has compass enabled
    compassDir: opts.compass && !room.runnerId ? compassAngle(p, room.maze.goal) : null,
  });
  if (room.runnerId) {
    for (const q of room.players.values()) {
      if (isGuide(room, q)) send(q.ws, { t: 'guide', x: p.x, y: p.y, moves: p.moves, score: p.score });
    }
  }
}

function heatFor(room, p) {
  const { cols, rows, goal } = room.maze;
  const dx = goal.x - p.x, dy = goal.y - p.y;
  const dist = Math.sqrt(dx * dx + dy * dy);
  const maxDist = Math.sqrt(cols * cols + rows * rows);
  return Math.round((1 - dist / maxDist) * 100);
}

/** Returns bearing in degrees (0=N, 90=E, 180=S, 270=W) from player to goal. */
function compassAngle(p, goal) {
  const dx = goal.x - p.x, dy = goal.y - p.y;
  return Math.round((Math.atan2(dx, -dy) * 180 / Math.PI + 360) % 360);
}

// ---- Spectator payloads -------------------------------------------------------
function spectatePayload(room) {
  const { cells, cols, rows, goal, items } = room.maze;
  return {
    t: 'spectate',
    cols, rows,
    walls: E.packWalls(cells, cols, rows),
    goal,
    items: [...items.keys()],
    portals: room.maze.portals,
    hazard: room.maze.hazard,
    players: specPlayers(room),
    racing: room.racing,
    round: room.round,
  };
}
function specPlayers(room) {
  return [...room.players.values()].filter((p) => !isGuide(room, p)).map((p) => ({
    id: p.id, name: p.name, color: p.color.hex,
    x: p.x, y: p.y, score: p.score, moves: p.moves, finished: p.finished,
  }));
}
function sendSpectateState(room) {
  if (!room.maze) return;
  broadcastSpectators(room, spectatePayload(room));
}
function sendSpectateUpdate(room) {
  if (!room.maze) return;
  broadcastSpectators(room, {
    t: 'spec_update',
    players: specPlayers(room),
    items: [...room.maze.items.keys()],
    hazard: room.maze.hazard,
  });
}

// ---- Patrol hazard ----------------------------------------------------------
function catchIfTouching(room, p) {
  if (p.finished || !sameTile(room.maze.hazard, p)) return false;
  p.x = 0; p.y = 0;
  p.pendingItem = null;
  p.score = Math.max(0, p.score - config.PATROL_PENALTY);
  send(p.ws, { t: 'msg', text: `👻 The sentinel caught you! Back to start. -${config.PATROL_PENALTY} pts`, good: false });
  return true;
}

function startPatrol(room) {
  const maze = room.maze;
  const timer = setInterval(() => {
    if (!room.racing || room.maze !== maze) { clearInterval(timer); return; }
    const from = maze.hazard;
    // Stay off the start, the exit and portals so it can't camp them.
    const steps = E.DIRECTIONS
      .filter((dir) => !E.isBlocked(maze.cells, maze.cols, maze.rows, from.x, from.y, dir))
      .map((dir) => ({ x: from.x + E.DELTA[dir].dx, y: from.y + E.DELTA[dir].dy }))
      .filter((t) => (t.x || t.y) && !sameTile(t, maze.goal) && !portalAt(maze, t.x, t.y));
    if (!steps.length) return;
    maze.hazard = steps[crypto.randomInt(steps.length)];
    const touched = [from, maze.hazard];
    for (const p of room.players.values()) {
      if (catchIfTouching(room, p)) touched.push({ x: 0, y: 0 });
    }
    refreshWatchers(room, touched);
    sendSpectateUpdate(room);
  }, config.PATROL_STEP_MS);
  timer.unref();
}

// ---- Round lifecycle --------------------------------------------------------
function startRound(room) {
  const opts = room.options || {};
  const { size, braid } = opts.team ? config.TEAM_MAZE : config.RACE_MAZE;
  const cols = size, rows = size;
  const seed = crypto.randomInt(2 ** 31);
  const rng = E.makeRng(seed);

  const cells = E.generateMazeCells(cols, rows, rng);
  E.braidMaze(cells, cols, rows, braid, rng);
  const goal = E.placeGoal(cells, cols, rows, rng);

  const occupied = new Set([E.keyOf(0, 0), E.keyOf(goal.x, goal.y)]);
  // Free tiles for portals and the patrol; at least 4 steps from the start.
  const free = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      if (x + y >= 4 && !occupied.has(E.keyOf(x, y))) free.push({ x, y });
    }
  }
  E.shuffle(free, rng);
  const take = (ok = () => true) => {
    const [t] = free.splice(free.findIndex(ok), 1);
    occupied.add(E.keyOf(t.x, t.y));
    return t;
  };
  // Portal tiles never touch, or a dead end could bounce a player forever.
  const ends = [];
  while (opts.portals && !opts.team && ends.length < config.PORTAL_PAIRS * 2) {
    ends.push(take((t) => ends.every((p) => Math.abs(p.x - t.x) + Math.abs(p.y - t.y) > 1)));
  }
  const portals = [];
  for (let i = 0; i < ends.length; i += 2) portals.push([ends[i], ends[i + 1]]);
  const hazard = opts.patrol || opts.team ? take() : null;

  const count = opts.team ? config.TEAM_STARS : E.calculateTotalItems(cols, rows, room.players.size);
  const items = E.placeItems(cols, rows, count, occupied, opts.team ? ['star'] : MP_POOL, rng);

  room.maze = { cells, cols, rows, goal, items, portals, hazard, seed };
  room.racing = true;
  room.round++;
  room.startedAt = Date.now();
  // Roles rotate every round, so everybody gets to run.
  const ids = [...room.players.keys()];
  room.runnerId = opts.team ? ids[(room.round - 1) % ids.length] : null;

  for (const p of room.players.values()) {
    p.x = 0; p.y = 0;
    p.moves = 0;
    p.score = 0;
    p.finished = false;
    p.forfeit = false;
    p.pendingItem = null;
    p.stars = 0;
    p.inventory = [];
    p.effects = { vision: 0, confusion: 0, rotation: 0 };
    p.lastMoveAt = 0;
  }

  for (const p of room.players.values()) send(p.ws, startPayload(room, p));
  broadcastAll(room, { t: 'event', text: `Round ${room.round} — race to the exit!`, color: '#ffd23f' });
  for (const p of room.players.values()) sendView(room, p);
  sendSpectateState(room);
  if (hazard) startPatrol(room);
  touch(room);
}

// Winner first, then by score: a rival with more points didn't win the race.
function standingsOf(room, winnerId) {
  return [...room.players.values()]
    .sort((a, b) => (b.id === winnerId) - (a.id === winnerId) || (b.score - a.score) || (a.moves - b.moves))
    .map((p) => ({
      name: p.name, color: p.color.hex, score: p.score, moves: p.moves,
      winner: p.id === winnerId, forfeit: !!p.forfeit,
    }));
}

// What the whole team sees at the end, whoever was running.
function teamResult(room) {
  const runner = room.players.get(room.runnerId);
  if (!runner) return undefined;
  return { moves: runner.moves, stars: runner.stars, totalStars: config.TEAM_STARS, time: Math.round((Date.now() - room.startedAt) / 1000) };
}

// A player leaving (tab hidden, navigated away) forfeits the current round.
function forfeit(room, p, reason) {
  if (!room.racing || p.finished) return;
  p.finished = true;
  p.forfeit = true;
  broadcastAll(room, { t: 'event', text: `${p.name} ${reason} — forfeited`, color: '#7d8590' });
  // If no one is still actively racing, end the round (no winner).
  const active = [...room.players.values()].filter((q) => !q.finished);
  if (active.length === 0 || p.id === room.runnerId) {
    room.racing = false;
    broadcastAll(room, { t: 'over', winnerId: null, winnerName: 'No one', winnerColor: '#7d8590', standings: standingsOf(room, null), team: teamResult(room) });
    const spec = spectatePayload(room);
    broadcastPlayers(room, spec);
    broadcastPlayers(room, lobbyPayload(room));
  }
  sendSpectateUpdate(room);
}

function endRound(room, winner) {
  room.racing = false;
  winner.finished = true;
  winner.score += 100;

  broadcastAll(room, {
    t: 'over',
    winnerId: winner.id, winnerName: winner.name, winnerColor: winner.color.hex,
    standings: standingsOf(room, winner.id),
    team: teamResult(room),
  });
  broadcastAll(room, { t: 'event', text: `🏁 ${winner.name} (${winner.color.name}) wins round ${room.round}!`, color: winner.color.hex });

  // Losers' phones become spectators while they wait: every player now gets
  // the full-map spectate payload until the host starts a new round.
  const spec = spectatePayload(room);
  broadcastPlayers(room, spec);
  broadcastPlayers(room, lobbyPayload(room));
}

// ---- Player actions -----------------------------------------------------------
function handleMove(room, p, dir) {
  if (!room.racing || p.finished) return;
  if (!Object.hasOwn(E.DELTA, dir)) return;

  const now = Date.now();
  if (now - p.lastMoveAt < config.MOVE_MIN_INTERVAL_MS) return; // rate limit
  p.lastMoveAt = now;
  if (isGuide(room, p)) { sendHint(room, p, dir); return; }

  const { cells, cols, rows, goal, items } = room.maze;
  if (E.isBlocked(cells, cols, rows, p.x, p.y, dir)) {
    send(p.ws, { t: 'bump' });
    return;
  }

  // Only a real step walks away from an item; bumping a wall keeps the choice open.
  if (p.pendingItem) {
    send(p.ws, { t: 'msg', text: 'Left for later.', good: true });
    p.pendingItem = null;
  }

  const { dx, dy } = E.DELTA[dir];
  const from = { x: p.x, y: p.y };
  p.x += dx; p.y += dy;
  p.moves++;
  if (p.effects.vision > 0) p.effects.vision--;
  if (p.effects.confusion > 0) p.effects.confusion--;
  if (p.effects.rotation > 0) p.effects.rotation--;
  const held = p.inventory.length;
  p.inventory = p.inventory.filter((item) => item.expiryMoves > p.moves);
  if (p.inventory.length < held) send(p.ws, { t: 'msg', text: '⌛ A held item expired.', good: false });

  const dest = portalAt(room.maze, p.x, p.y);
  if (dest) {
    p.x = dest.x; p.y = dest.y;
    send(p.ws, { t: 'msg', text: '🌀 Portal!', good: true });
  }
  catchIfTouching(room, p);
  refreshWatchers(room, [from, p], p.id);

  const k = E.keyOf(p.x, p.y);
  if (room.runnerId && items.delete(k)) {
    p.stars++;
    p.score += config.STAR_SCORE;
    send(p.ws, { t: 'msg', text: `⭐ Star! +${config.STAR_SCORE} pts`, good: true });
  }
  if (items.has(k)) {
    p.pendingItem = k;
    sendView(room, p);
    send(p.ws, { t: 'prompt' });
    sendSpectateUpdate(room);
    touch(room);
    return;
  }

  if (p.x === goal.x && p.y === goal.y) {
    sendView(room, p);
    sendSpectateUpdate(room);
    endRound(room, p);
    touch(room);
    return;
  }

  sendView(room, p);
  sendSpectateUpdate(room);
  touch(room);
}

function handleItem(room, p, action) {
  if (!room.racing || p.finished || !p.pendingItem) return;
  const k = p.pendingItem;
  const { items, goal } = room.maze;
  const type = items.get(k);

  if (action === 'use' && type) {
    items.delete(k);
    const def = MP_ITEMS[type];
    const text = def.apply(p, room);
    send(p.ws, { t: 'msg', text, good: def.good });
    broadcastAll(room, { t: 'event', text: `${p.name} ${def.good ? 'found' : 'triggered'} a ${def.label}!`, color: p.color.hex });
    // If it targeted opponents, refresh their views too.
    if (def.deliverable) {
      for (const opp of room.players.values()) {
        if (opp.id !== p.id) sendView(room, opp);
      }
    }
  } else if (action === 'pickup' && type) {
    if (p.inventory.length < config.MAX_INVENTORY) {
      p.inventory.push({ type, expiryMoves: p.moves + config.INVENTORY_ITEM_LIFETIME });
      items.delete(k);
      send(p.ws, { t: 'msg', text: 'Picked up — check your inventory.', good: true });
    } else {
      send(p.ws, { t: 'msg', text: 'Inventory full — use or drop an item first.', good: false });
      // keep pendingItem set so prompt stays
      sendView(room, p);
      return;
    }
  } else if (action === 'discard' && type) {
    items.delete(k);
    send(p.ws, { t: 'msg', text: 'Discarded.', good: true });
  } else {
    send(p.ws, { t: 'msg', text: 'Left for later.', good: true });
  }

  p.pendingItem = null;
  sendView(room, p);
  refreshWatchers(room, [p], p.id); // the item left the board
  sendSpectateUpdate(room);

  // Standing on the exit after resolving an item still wins.
  if (room.racing && p.x === goal.x && p.y === goal.y) endRound(room, p);
}

function handleUseInventory(room, player, slot) {
  if (!room.racing || player.finished) return;
  if (isNaN(slot) || slot < 0 || slot >= player.inventory.length) return;
  const entry = player.inventory[slot];
  const def = MP_ITEMS[entry.type];
  if (!def) return;
  player.inventory.splice(slot, 1);
  const text = def.apply(player, room);
  send(player.ws, { t: 'msg', text, good: def.good });
  broadcastAll(room, { t: 'event', text: `${player.name} used a ${def.label}!`, color: player.color.hex });
  if (def.deliverable) {
    for (const opp of room.players.values()) {
      if (opp.id !== player.id) sendView(room, opp);
    }
  }
  sendView(room, player);
  sendSpectateUpdate(room);
}

function handleDropInventory(room, player, slot) {
  if (!room.racing || player.finished) return;
  if (isNaN(slot) || slot < 0 || slot >= player.inventory.length) return;
  player.inventory.splice(slot, 1);
  send(player.ws, { t: 'msg', text: 'Dropped.', good: true });
  sendView(room, player);
}

module.exports = {
  startPayload,
  MP_ITEMS,
  MP_POOL,
  startRound,
  endRound,
  forfeit,
  standingsOf,
  portalAt,
  handleMove,
  handleItem,
  handleUseInventory,
  handleDropInventory,
  sendView,
  spectatePayload,
  sendSpectateState,
  sendSpectateUpdate,
};
