// End-to-end smoke test for the multiplayer server.
// Boots server.js on a random port, then drives a real race:
//   host creates room → player joins → spectator joins → host starts →
//   both players walk (random walk constrained by their viewport walls,
//   biased toward the heat gauge) → someone wins → 'over' broadcast checked
//   on players AND spectator → host starts round 2.
// Exits 0 on success, 1 on any failure or 60s timeout.

'use strict';

process.env.PORT = 0; // not used — we pass the port below
const { spawn } = require('child_process');
const path = require('path');
const WebSocket = require('ws');

const PORT = 8123;
const GRACE_MS = 1500;       // short reconnect grace window so the forfeit-on-expiry case is fast
const MAX_CONN = 16;         // per-IP connection cap (high enough for the main flow's sockets)
const ROOM_CREATE_MAX = 5;   // room-create rate limit per IP / minute
const server = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
  env: {
    ...process.env, PORT,
    // Blank beats .env: tests must never load or reach live telemetry or the DB.
    SENTRY_DSN: '', DB_URL: '', POSTHOG_KEY: '', FEEDBACK_WEBHOOK: '', ALLOWED_ORIGIN: '',
    RECONNECT_GRACE_MS: GRACE_MS,
    MAX_CONN_PER_IP: MAX_CONN,
    ROOM_CREATE_MAX,
  },
  stdio: ['ignore', 'pipe', 'inherit'],
});

const fail = (why) => { console.error('FAIL:', why); server.kill(); process.exit(1); };
setTimeout(() => fail('timeout'), 60_000);

const WALL = { N: 1, E: 2, S: 4, W: 8 };
const DIRS = ['N', 'E', 'S', 'W'];

function bot(name) {
  const b = { name, ws: null, view: null, racing: false, done: false, id: null, resumeToken: null, code: null };
  const onMessage = (raw) => {
    const m = JSON.parse(raw);
    if (m.t === 'joined') { b.id = m.id; b.code = m.code; if (m.resumeToken) b.resumeToken = m.resumeToken; }
    if (m.t === 'view') b.view = m;
    if (m.t === 'prompt') b.ws.send(JSON.stringify({ t: 'item', action: 'discard' }));
    if (m.t === 'start') { b.racing = true; }
    if (m.t === 'over') { b.racing = false; b.over = m; }
    if (m.t === 'error') { b.lastError = m; if (!b.expectError) fail(`${name} got error: ${m.text}`); }
    b.onmsg && b.onmsg(m);
  };
  // Open a (possibly new) socket and wire the shared message handler to it.
  b.openSocket = () => {
    b.ws = new WebSocket(`ws://127.0.0.1:${PORT}/ws`);
    b.ws.on('message', onMessage);
    return b.ws;
  };
  b.openSocket();
  return b;
}

// Greedy descent on a BFS distance field computed from the spectator's
// full-maze payload — also validates the packed-walls wire format.
function buildDistanceField(spec) {
  const { cols, rows, walls, goal } = spec;
  const DELTA = { N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0] };
  const dist = new Array(cols * rows).fill(Infinity);
  const q = [[goal.x, goal.y]];
  dist[goal.y * cols + goal.x] = 0;
  let head = 0;
  while (head < q.length) {
    const [x, y] = q[head++];
    const d = dist[y * cols + x];
    for (const dir of DIRS) {
      if (walls[y * cols + x] & WALL[dir]) continue;
      const [dx, dy] = DELTA[dir];
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      if (dist[ny * cols + nx] > d + 1) { dist[ny * cols + nx] = d + 1; q.push([nx, ny]); }
    }
  }
  return { dist, cols, rows, walls };
}

function step(b, field) {
  if (!b.racing || !b.view || !field) return;
  const { dist, cols, walls } = field;
  const DELTA = { N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0] };
  const { x, y } = b.view;
  let best = null, bestD = dist[y * cols + x];
  for (const dir of DIRS) {
    if (walls[y * cols + x] & WALL[dir]) continue;
    const [dx, dy] = DELTA[dir];
    const d = dist[(y + dy) * cols + (x + dx)];
    if (d < bestD) { bestD = d; best = dir; }
  }
  if (best) b.ws.send(JSON.stringify({ t: 'move', dir: best }));
}

server.stdout.on('data', (d) => {
  if (!String(d).includes('LED Matrix Maze server')) return;
  run().catch((e) => fail(e.message));
});

const wait = (ms) => new Promise((res) => setTimeout(res, ms));
const until = async (cond, why, ms = 15000) => {
  const t0 = Date.now();
  while (!cond()) {
    if (Date.now() - t0 > ms) fail('waiting for: ' + why);
    await wait(20);
  }
};
// Non-fatal variant: resolves true if cond() becomes true within ms, else false.
const tryUntil = async (cond, ms = 2000) => {
  const t0 = Date.now();
  while (!cond()) {
    if (Date.now() - t0 > ms) return false;
    await wait(20);
  }
  return true;
};

async function run() {
  const host = bot('Host');
  await until(() => host.ws.readyState === WebSocket.OPEN, 'host socket open');

  let code = null;
  let specToken = null;
  host.onmsg = (m) => { if (m.t === 'joined') { code = m.code; specToken = m.specToken; } };
  host.ws.send(JSON.stringify({ t: 'create', name: 'Alice', options: { portals: false } }));
  await until(() => code && specToken, 'room code + spectator token');
  console.log('room created:', code, '| spec pass present:', !!specToken);

  const p2 = bot('P2');
  await until(() => p2.ws.readyState === WebSocket.OPEN, 'p2 socket open');
  p2.ws.send(JSON.stringify({ t: 'join', code, name: 'Bob' }));
  await until(() => p2.id, 'p2 joined');

  // A spectator WITHOUT the pass must be rejected (anti-cheat lock)
  const sneak = new WebSocket(`ws://127.0.0.1:${PORT}/ws`);
  let sneakRejected = false;
  sneak.on('message', (raw) => { if (JSON.parse(raw).t === 'error') sneakRejected = true; });
  await until(() => sneak.readyState === WebSocket.OPEN, 'sneak open');
  sneak.send(JSON.stringify({ t: 'spectate', code })); // no token
  await until(() => sneakRejected, 'spectator without pass rejected');
  console.log('spectator without pass rejected OK');

  // Spectator WITH the host pass
  const spec = new WebSocket(`ws://127.0.0.1:${PORT}/ws`);
  let specState = null, specOver = null, specUpdates = 0;
  spec.on('message', (raw) => {
    const m = JSON.parse(raw);
    if (m.t === 'spectate') specState = m;
    if (m.t === 'spec_update') specUpdates++;
    if (m.t === 'over') specOver = m;
  });
  await until(() => spec.readyState === WebSocket.OPEN, 'spectator open');
  spec.send(JSON.stringify({ t: 'spectate', code, token: specToken }));

  // Start race
  host.ws.send(JSON.stringify({ t: 'start' }));
  await until(() => host.racing && p2.racing, 'race started for both');
  await until(() => specState, 'spectator received full maze');
  if (specState.walls.length !== specState.cols * specState.rows) fail('packed walls size mismatch');
  console.log(`race started: ${specState.cols}x${specState.rows}, ${specState.items.length} items`);

  // Drive both bots along the BFS field until someone wins
  const field = buildDistanceField(specState);
  const driver = setInterval(() => { step(host, field); step(p2, field); }, 70);
  await until(() => host.over && p2.over, 'race over on both players', 40000);
  clearInterval(driver);
  await until(() => specOver, 'race over on spectator');

  console.log('winner:', host.over.winnerName, '| standings:', JSON.stringify(host.over.standings));
  if (specUpdates < 5) fail('spectator received too few updates: ' + specUpdates);
  if (!host.over.standings.some((s) => s.winner)) fail('no winner in standings');

  // Round 2 must work
  host.racing = p2.racing = false;
  host.over = p2.over = null; // clear round-1 results before reusing these flags
  host.ws.send(JSON.stringify({ t: 'again' }));
  await until(() => host.racing && p2.racing, 'round 2 started');
  console.log('round 2 started OK');

  // ---- P0-01: drop → reconnect → resume ------------------------------------
  // p2 takes a few real steps (away from the finish), then we simulate its
  // socket dropping mid-race. The server must keep the slot alive; reconnecting
  // with the resume token must restore p2's exact position/score and the round
  // must NOT be forfeited.
  await until(() => p2.view, 'p2 has a viewport');
  const WALL = { N: 1, E: 2, S: 4, W: 8 };
  // Take a few real steps so the resumed state is clearly non-initial. Pick an
  // open, in-bounds direction that is NOT the goal tile (so the round can't end
  // mid-test); wait for the server to echo each new viewport before the next.
  let moved = 0;
  for (let i = 0; i < 6 && moved < 3; i++) {
    const v = p2.view;
    const size = v.radius * 2 + 1;
    const center = Math.floor((size * size) / 2);
    const dir = DIRS.find((d) => {
      if (v.tiles[center].w & WALL[d]) return false; // wall in the way
      const off = { N: -size, S: size, E: 1, W: -1 }[d];
      const t = v.tiles[center + off];
      return t && t.w !== -1 && !t.g; // in-bounds and not the goal
    });
    if (!dir) break;
    const before = v.moves;
    p2.ws.send(JSON.stringify({ t: 'move', dir }));
    // Move may be a no-op if rate-limited; tolerate by re-trying on next loop.
    const ok = await tryUntil(() => p2.view && p2.view.moves > before, 2000);
    if (ok) moved++;
    await wait(80); // clear the 60ms move rate limit before the next attempt
  }
  if (moved === 0) fail('p2 could not make any move before the drop test');
  if (!p2.resumeToken) fail('p2 never received a resumeToken');
  const snapshot = { x: p2.view.x, y: p2.view.y, score: p2.view.score, moves: p2.view.moves };
  console.log('p2 pre-drop state:', JSON.stringify(snapshot), '| token present:', !!p2.resumeToken);

  // Simulate the socket dropping (hard kill, like a network tab going offline).
  p2.racing = false; p2.view = null;
  p2.ws.terminate();
  // The server should mark p2 disconnected but keep the round alive.
  await wait(300);
  if (!host.racing) fail('round forfeited immediately on p2 drop (no grace window)');
  if (host.over) fail('round ended on p2 drop — grace window not honored');

  // Reconnect with the resume token.
  p2.openSocket();
  await until(() => p2.ws.readyState === WebSocket.OPEN, 'p2 reconnect socket open');
  p2.ws.send(JSON.stringify({ t: 'resume', code: p2.code, id: p2.id, resumeToken: p2.resumeToken }));
  await until(() => p2.racing && p2.view, 'p2 resumed (start + view replayed)');
  if (p2.view.x !== snapshot.x || p2.view.y !== snapshot.y) {
    fail(`resume position mismatch: got (${p2.view.x},${p2.view.y}) want (${snapshot.x},${snapshot.y})`);
  }
  if (p2.view.score !== snapshot.score || p2.view.moves !== snapshot.moves) {
    fail(`resume score/moves mismatch: got ${p2.view.score}/${p2.view.moves} want ${snapshot.score}/${snapshot.moves}`);
  }
  if (host.over) fail('round was forfeited during the reconnect grace window');
  console.log('reconnect → resume OK: position/score/moves preserved, round still live');

  // A bad resume token must be rejected (no session hijack).
  const hijack = bot('Hijack');
  hijack.expectError = true;
  await until(() => hijack.ws.readyState === WebSocket.OPEN, 'hijack socket open');
  hijack.ws.send(JSON.stringify({ t: 'resume', code: p2.code, id: p2.id, resumeToken: 'deadbeefdeadbeef' }));
  await until(() => hijack.lastError, 'bad resume token rejected');
  hijack.ws.close();
  console.log('bad resume token rejected OK');

  // ---- P0-01: grace window expiry → forfeit (no regression) ----------------
  // Drop p2 again and do NOT reconnect. After the (short, test-tuned) grace
  // window the existing forfeit path must fire and the slot must be released —
  // so a late resume with the (previously valid) token is rejected.
  const savedToken = p2.resumeToken, savedId = p2.id, savedCode = p2.code;
  p2.racing = false; p2.view = null;
  p2.ws.terminate();
  await wait(GRACE_MS + 800); // let the grace timer expire + forfeit run
  const late = bot('Late');
  late.expectError = true;
  await until(() => late.ws.readyState === WebSocket.OPEN, 'late socket open');
  late.ws.send(JSON.stringify({ t: 'resume', code: savedCode, id: savedId, resumeToken: savedToken }));
  await until(() => late.lastError, 'late resume (after grace) rejected');
  late.ws.close();
  console.log('grace expiry → forfeit OK: stale resume rejected after window');

  // Bad join code is rejected
  const stranger = new WebSocket(`ws://127.0.0.1:${PORT}/ws`);
  let rejected = false;
  stranger.on('message', (raw) => { if (JSON.parse(raw).t === 'error') rejected = true; });
  await until(() => stranger.readyState === WebSocket.OPEN, 'stranger open');
  stranger.send(JSON.stringify({ t: 'join', code: 'XXXX', name: 'Eve' }));
  await until(() => rejected, 'bad code rejected');
  console.log('bad room code rejected OK');

  // ---- P0-02: per-IP connection cap ----------------------------------------
  // Burst well past the cap from the same loopback IP; at least one socket must
  // be told "Too many connections" and closed. (We open cap+6 fresh sockets, so
  // the cap is exceeded regardless of how many test sockets are still open.)
  const burst = [];
  let capRejected = 0;
  for (let i = 0; i < MAX_CONN + 6; i++) {
    const s = new WebSocket(`ws://127.0.0.1:${PORT}/ws`);
    s.on('message', (raw) => {
      const m = JSON.parse(raw);
      if (m.t === 'error' && /Too many connections/i.test(m.text)) capRejected++;
    });
    s.on('error', () => {}); // closing one mid-handshake below is expected
    burst.push(s);
  }
  await until(() => capRejected > 0, 'per-IP connection cap rejected an over-limit socket');
  console.log(`per-IP connection cap OK: ${capRejected} over-limit socket(s) rejected`);
  for (const s of burst) { try { s.close(); } catch {} }
  await wait(200); // let those closes release their IP slots before the next test

  // ---- P0-02: room-creation rate limit -------------------------------------
  // A single IP may create at most ROOM_CREATE_MAX rooms per window. The host
  // already created one room earlier this run from the same loopback IP, so we
  // fire ROOM_CREATE_MAX + 1 more and assert the window cap kicks in: some
  // succeed, and at least one is rejected with a clear error.
  let createOk = 0, createBlocked = false;
  for (let i = 0; i < ROOM_CREATE_MAX + 1; i++) {
    const c = bot(`Creator${i}`);
    c.expectError = true;
    await until(() => c.ws.readyState === WebSocket.OPEN, `creator ${i} open`);
    let resolved = false;
    c.onmsg = (m) => {
      if (m.t === 'joined') { createOk++; resolved = true; }
      if (m.t === 'error' && /Too many rooms/i.test(m.text)) { createBlocked = true; resolved = true; }
    };
    c.ws.send(JSON.stringify({ t: 'create', name: `C${i}` }));
    await until(() => resolved, `creator ${i} got a response`);
    c.ws.close();
  }
  if (createOk < 1) fail('room-create rate limit blocked every create');
  if (createOk >= ROOM_CREATE_MAX + 1) fail('room-create rate limit never engaged');
  if (!createBlocked) fail('room-create rate limit did not reject the over-limit create');
  console.log(`room-create rate limit OK: ${createOk} allowed before the window cap rejected further creates`);

  console.log('SMOKE TEST PASSED');
  server.kill();
  process.exit(0);
}
