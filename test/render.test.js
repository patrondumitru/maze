// Headless test of the solo game: loads the real page and scripts into jsdom
// (canvas stubbed) and plays it through the keyboard, as a player would.
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { test, after } = require('node:test');
const assert = require('node:assert');
const { JSDOM, VirtualConsole } = require('jsdom');

const read = (...p) => fs.readFileSync(path.join(__dirname, '..', ...p), 'utf8');
const html = read('public', 'index.html');
const scripts = ['public/js/i18n.js', 'shared/engine.js', 'public/js/common.js', 'public/js/gift.js', 'public/js/viewport-renderer.js', 'public/game.js'].map((f) => read(f));

const windows = [];
after(() => windows.forEach((w) => w.close())); // running game clocks would keep node alive

function load(query = '', saved = {}, giftCode = '') {
  const dom = new JSDOM(html, {
    runScripts: 'outside-only', url: `http://localhost/index.html${query}`,
    virtualConsole: new VirtualConsole(),
  });
  const { window } = dom;
  windows.push(window);
  // Run as real scripts (not eval) so top-level const/let are shared, as in a page.
  const ev = (code) => vm.runInContext(code, dom.getInternalVMContext());
  const ctx = new Proxy({}, { get: () => () => {}, set: () => true });
  window.HTMLCanvasElement.prototype.getContext = () => ctx;
  window.frames_ = [];
  window.requestAnimationFrame = (cb) => window.frames_.push(cb);
  window.cancelAnimationFrame = () => {};
  window.matchMedia = () => ({ matches: false });
  window.AudioContext = function () {
    const param = { setValueAtTime() {}, exponentialRampToValueAtTime() {} };
    const node = () => ({ connect() {}, start() {}, stop() {}, frequency: param, gain: param });
    return { createOscillator: node, createGain: node, destination: {}, currentTime: 0, state: 'running' };
  };
  for (const [k, v] of Object.entries(saved)) window.localStorage.setItem(k, JSON.stringify(v));
  window.GIFT_CODE = giftCode; // set by the inline script in index.html
  scripts.forEach(ev); // a load error fails the test here
  const $ = (id) => window.document.getElementById(id);
  const key = (k, opts = {}, target = window.document.body) => {
    const e = new window.KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...opts });
    target.dispatchEvent(e);
    return e;
  };
  const maze = () => ev('JSON.stringify([state.cells, state.goal, [...state.items], state.portals, state.door, state.hazard])');
  const saves = (k) => JSON.parse(window.localStorage.getItem(k));
  // Walk the shortest path to the exit, ignoring items on the way.
  const win = () => {
    ev('state.items.clear(); state.portals = []; state.hazard = null;');
    for (let i = 0; i < 2000 && !ev('state.won'); i++) {
      key({ N: 'ArrowUp', S: 'ArrowDown', E: 'ArrowRight', W: 'ArrowLeft' }[ev(`(() => {
        const d = bfsDistances(state.goal.x, state.goal.y), at = (x, y) => d.get(keyOf(x, y));
        const { x, y } = state.player;
        return DIRECTIONS.find((k) => !state.cells[y][x][k] && at(x + DELTA[k].dx, y + DELTA[k].dy) < at(x, y));
      })()`)]);
    }
    assert.ok(ev('state.won'), 'reached the exit');
  };
  return { window, $, key, maze, win, saves, ev };
}
const PLAYED = { ledMazeSettings: { sound: false } }; // skips the first-visit chooser
const openDir = `DIRECTIONS.find((d) => !isBlocked(state.player.x, state.player.y, d))`;
const wallDir = `DIRECTIONS.find((d) => isBlocked(state.player.x, state.player.y, d))`;

test('both renderers draw every item, portal, hazard and door without throwing', () => {
  const g = load('', { ledMazeSettings: { portals: true, patrol: true, keysAndDoors: true } });
  g.ev(`state.level = 8; buildLevel(1); state.portals = [[{x:1,y:0},{x:4,y:4}]]; canvasDraw(0.016);
    triggerFlashMap(); canvasDraw(0.016); state.flashActive = false;`);
  const sel = g.$('rendererSelect');
  sel.value = 'grid'; sel.dispatchEvent(new g.window.Event('change'));
  assert.equal(g.$('grid').querySelectorAll('.cell').length, 9);
});

test('restart replays the same maze and score; new game does not', () => {
  const g = load('', PLAYED);
  const before = g.maze();
  g.ev(`tryMove(${openDir}); state.score += 500;`);
  g.$('restartBtn').click();
  assert.equal(g.maze(), before);
  assert.equal(g.ev('state.score'), 0);
  g.$('newGameBtn').click();
  assert.notEqual(g.maze(), before);
});

test('daily maze is identical for everyone, whatever their own settings', () => {
  const a = load('?daily=1', PLAYED);
  const b = load('?daily=1', { ledMazeSettings: { difficulty: 'expert', previewSize: 2, patrol: true, customSize: 30 } });
  assert.equal(a.maze(), b.maze());
  assert.equal(b.ev('effectiveRadius()'), 1);
  b.ev('saveSettings()');
  assert.equal(b.saves('ledMazeSettings').difficulty, 'expert', 'own settings survive a daily run');
  assert.equal(b.saves('ledMazeSettings').patrol, true);
});

test('daily streak grows, resets after a gap, and only the first finish counts', () => {
  const streakAfter = (offset) => {
    const probe = load('', PLAYED);
    const g = load('?daily=1', { ...PLAYED, ledMazeDaily: { date: probe.ev(`dateKey(${offset})`), streak: 4, moves: 9, time: 9, stars: 1 } });
    g.win();
    return g.saves('ledMazeDaily');
  };
  assert.equal(streakAfter(-1).streak, 5);
  assert.equal(streakAfter(-2).streak, 1);
  assert.equal(streakAfter(0).moves, 9);
});

test('challenge link rebuilds the sender\'s maze, and bad links are harmless', () => {
  const g = load('', { ledMazeSettings: { difficulty: 'hard', portals: true, patrol: true, keysAndDoors: true, inventory: true } });
  const maze = g.maze();
  g.win();
  const url = new URL(g.ev('challengeUrl()'));
  const friend = load(url.search);
  assert.equal(friend.maze(), maze);
  assert.match(friend.$('subtitle').textContent, /beat \d+ moves/);
  friend.win();
  assert.match(friend.$('winResult').textContent, /tie|beaten|stands/);
  const bad = load('?seed=99&level=1e9&size=-4&diff=__proto__&view=77&rules=x.y&moves=NaN', PLAYED);
  assert.ok(bad.ev('state.cols') >= 3 && bad.ev('state.cols') <= 40);
  assert.equal(load('?seed=<script>', PLAYED).ev('run'), null);
});

test('winning saves progress, stars and shows achievements in the overlay', () => {
  const g = load('', PLAYED);
  g.win();
  assert.equal(g.$('winStars').textContent, '★★★');
  assert.match(g.$('winAchievements').textContent, /First Steps/);
  assert.equal(g.saves('ledMazeProgress').level, 2);
  assert.equal(load('', { ...PLAYED, ledMazeProgress: g.saves('ledMazeProgress') }).ev('state.level'), 2);
});

test('bumping a wall keeps the item prompt; a real step dismisses it', () => {
  const g = load('', PLAYED);
  g.ev(`state.items.set(keyOf(0, 0), 'speed'); showItemPrompt(keyOf(0, 0)); tryMove(${wallDir});`);
  assert.ok(g.$('itemPrompt').classList.contains('show'));
  g.ev(`state.items.delete(keyOf(1, 0)); state.items.delete(keyOf(0, 1)); tryMove(${openDir});`);
  assert.ok(!g.$('itemPrompt').classList.contains('show'));
});

test('keyboard: moves after ticking a setting, never steals dropdown or browser keys', () => {
  const g = load('', PLAYED);
  const k = { N: 'ArrowUp', S: 'ArrowDown', E: 'ArrowRight', W: 'ArrowLeft' }[g.ev(openDir)];
  assert.equal(g.key(k, {}, g.$('difficultySelect')).defaultPrevented, false);
  assert.equal(g.key(k, { altKey: true }).defaultPrevented, false);
  assert.equal(g.ev('state.moves'), 0);
  g.$('set-sound').click();
  g.key(k, {}, g.$('set-sound'));
  assert.equal(g.ev('state.moves'), 1);
});

test('first visit offers play styles; Explorer has no traps and a wide view', () => {
  const g = load();
  assert.ok(!g.$('styleOverlay').classList.contains('hidden'));
  g.window.document.querySelector('[data-style="explorer"]').click();
  assert.ok(g.$('styleOverlay').classList.contains('hidden'));
  assert.equal(g.ev('effectiveRadius()'), 2);
  assert.equal(g.ev('buildItemPool().some((t) => ITEM_TYPES[t].trap)'), false);
  assert.ok(load('', PLAYED).$('styleOverlay').classList.contains('hidden'));
});

test('gift maze: hides the name, always solvable and short, then reveals the message', () => {
  const maker = load('', PLAYED);
  const code = (name, message = 'Te iubesc ❤ <b>x</b>') => maker.ev(`mazeGift.encode(${JSON.stringify({ name, message, from: 'Dima' })})`);
  for (const name of ['I', 'Ștefan', 'MAXIMILIAN', '❤️ 100%', 'Ann-Marie', 'Андрей', 'ЩЮЪЖ']) {
    const g = load('?gift=1', { ledMazeSettings: { reduceMotion: true, patrol: true } }, code(name));
    const n = [...g.ev('run.gift.name')].length;
    assert.equal(g.ev('state.cols'), n * 6 + 1);
    assert.ok(g.ev('state.par') < n * 14 + 20, `${name}: ${g.ev('state.par')} steps`);
    assert.equal(g.ev('state.hazard'), null);
    g.win();
    assert.equal(g.$('giftText').textContent, 'Te iubesc ❤ <b>x</b>');
    assert.ok(g.$('giftCard').classList.contains('show'));
    assert.equal(g.saves('ledMazeProgress'), null, 'a gift never touches solo progress');
  }
  assert.equal(load('?gift=1', PLAYED, code('Ștefan')).ev('run.gift.name'), 'STEFAN');
  assert.equal(load('?gift=1', PLAYED, code('Андрей')).ev('run.gift.name'), 'АНДРЕЙ');
  for (const bad of ['', '%%%', 'bnVsbA', code('漢字')]) assert.equal(load('?gift=1', PLAYED, bad).ev('run'), null);
});

test('every fixed text on every page has a Romanian and Russian translation', () => {
  const { translate } = load('', PLAYED).ev('mazeI18n');
  const missing = new Set();
  const check = (text) => {
    text = text.trim().replace(/\s+/g, ' ');
    if (!/[a-z]{2}/i.test(text) || /^(LED MATRIX MAZE|Shift|Ctrl|Escape|WASD|Dev)/.test(text)) return;
    // Same in both languages means nothing was found (words shared by one language are fine).
    if (translate(text, 'ro') === text && translate(text, 'ru') === text) missing.add(text);
  };
  for (const page of ['index.html', 'menu.html', 'mp.html', 'gift.html', 'spectator.html']) {
    const { document, NodeFilter } = new JSDOM(read('public', page)).window;
    document.querySelectorAll('script, style').forEach((el) => el.remove());
    const walk = document.createTreeWalker(document.documentElement, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) check(walk.currentNode.data);
    document.querySelectorAll('[title], [placeholder], [aria-label]').forEach((el) => ['title', 'placeholder', 'aria-label'].forEach((a) => check(el.getAttribute(a) || '')));
  }
  const g = load('', PLAYED);
  JSON.parse(g.ev('JSON.stringify([...SETTINGS_DEFS, ...Object.values(ACHIEVEMENTS)])')).forEach((d) => { check(d.label); check(d.desc); });
  // Messages written in code, with numbers and names filled in.
  for (const file of ['public/game.js', 'public/mp.js', 'server/game.js', 'server/protocol.js']) {
    for (const [, , text] of read(file).matchAll(/(?:showMessage\(|t: 'error', text: |t: 'msg', text: |setConn\()(?:\w+ \? )?(['"`])(.+?)\1/g)) {
      if (!text.startsWith('${') && !text.startsWith('🏆')) check(text.replace(/\$\{[^}]+\}/g, '7').replace(/\\'/g, "'"));
    }
  }
  assert.deepEqual([...missing], []);
});

test('translations keep numbers and names, and never touch player text', async () => {
  const g = load('', { ledMazeSettings: { sound: false } });
  const ro = (t) => g.ev(`mazeI18n.translate(${JSON.stringify(t)}, 'ro')`);
  assert.equal(ro('⭐ Lucky Star! +27 pts'), '⭐ Stea norocoasă! +27 puncte');
  assert.equal(ro('👁 Vision x3 · 🔑 Key'), '👁 Vedere x3 · 🔑 Cheie');
  assert.equal(ro('🏆 🏁 First Steps'), '🏆 🏁 Primii pași');
  assert.match(ro('🎁 Dima hid something for you in a maze. Can you find it?\nhttp://x/g.html#abc'), /^🎁 Dima a ascuns.*\nhttp:\/\/x\/g\.html#abc$/s);
  assert.equal(ro('Solo found a Lucky Star!'), 'Solo a găsit: Steaua norocoasă!');
  assert.equal(ro('$& {1} hello'), '$& {1} hello');
  const page = new JSDOM('<!DOCTYPE html><html><body></body></html>', { runScripts: 'outside-only', url: 'http://localhost/' });
  windows.push(page.window);
  page.window.localStorage.setItem('ledMazeLang', 'ru');
  vm.runInContext(read('public', 'js', 'i18n.js'), page.getInternalVMContext());
  page.window.document.body.innerHTML = '<b>Settings</b><i translate="no">Settings</i>';
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(page.window.document.body.textContent, 'НастройкиSettings');
});

test('portals never touch, across many seeds', () => {
  const g = load('', { ledMazeSettings: { portals: true, customSize: 5 } });
  const bad = g.ev(`(() => { let n = 0; state.level = 5;
    for (let s = 0; s < 300; s++) { buildLevel(s); for (const [a, b] of state.portals) if (Math.abs(a.x - b.x) + Math.abs(a.y - b.y) < 2) n++; }
    return n; })()`);
  assert.equal(bad, 0);
});
