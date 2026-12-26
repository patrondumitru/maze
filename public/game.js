// LED Matrix Maze - demo game logic
// The maze is a grid of cells, each tracking which sides (N/E/S/W) have a
// wall. The player only ever sees a small window of cells centered on their
// position - like a small LED matrix scrolling over a much larger maze that
// is otherwise hidden. Movement is always exactly one cell per key press.
//
// Extra mechanics (breadcrumbs, compass, inventory, keys/doors, portals,
// patrol hazard, battery, sound, shake/flash, leaderboard, reduce motion)
// are all gated behind the Settings panel so they can be toggled on/off to
// compare. Item effects live in the ITEM_TYPES registry below.

const gridEl = document.getElementById('grid');
const messageEl = document.getElementById('message');
const effectsEl = document.getElementById('effects');
const heatTrackEl = document.getElementById('heatTrack');
const heatMarkerEl = document.getElementById('heatMarker');
const heatPctEl = document.getElementById('heatPct');
const compassEl = document.getElementById('compass');
const compassArrowEl = document.getElementById('compassArrow');
const batteryEl = document.getElementById('battery');
const batteryFillEl = document.getElementById('batteryFill');
const batteryPctEl = document.getElementById('batteryPct');
const inventoryEl = document.getElementById('inventory');
const inventorySlotsEl = document.getElementById('inventorySlots');
const leaderboardEl = document.getElementById('leaderboard');
const leaderboardListEl = document.getElementById('leaderboardList');
const devMapEl = document.getElementById('devMap');
const devMapCanvasEl = document.getElementById('devMapCanvas');
const dpadEl = document.getElementById('dpad');
const newGameBtn = document.getElementById('newGameBtn');
const restartBtn = document.getElementById('restartBtn');
const nextLevelBtn = document.getElementById('nextLevelBtn');
const winRestartBtn = document.getElementById('winRestartBtn');
const pickupItemBtn = document.getElementById('pickupItemBtn');
const settingsBtn = document.getElementById('settingsBtn');
const settingsPanelEl = document.getElementById('settingsPanel');
const settingsGridEl = document.getElementById('settingsGrid');
const themeSelectEl = document.getElementById('themeSelect');
const difficultySelectEl = document.getElementById('difficultySelect');
const levelInputEl = document.getElementById('levelInput');
const goToLevelBtn = document.getElementById('goToLevelBtn');
const mazeSizeInputEl = document.getElementById('mazeSizeInput');
const achievementsBtn = document.getElementById('achievementsBtn');
const achievementsEl = document.getElementById('achievements');
const achievementsListEl = document.getElementById('achievementsList');
const itemPromptEl = document.getElementById('itemPrompt');
const useItemBtn = document.getElementById('useItemBtn');
const discardItemBtn = document.getElementById('discardItemBtn');

const VISION_DURATION = 10; // moves
const CONFUSION_DURATION = 6; // moves
const ROTATION_DURATION = 10; // moves the rotation trap remaps controls for
const FLASH_MAP_DURATION_MS = 1500; // Full Map reveal — now shows the exit
const SCOUT_DURATION_MS = 3000;     // Scout reveal — longer, but exit stays hidden
const SPEED_TIME_BONUS = 10; // seconds removed
const SLOW_TIME_PENALTY = 15; // seconds added

const TEMP_COMPASS_DURATION_MS = 10_000; // 10 seconds (time-based, not move-based)
const TEMP_BREADCRUMB_DURATION = 30; // moves
const IMMUNITY_DURATION = 12; // moves
const FREEZE_DURATION = 8; // moves the patrol is frozen for

const RADAR_PULSE_DURATION = 4; // moves the compass stays revealed
const RADAR_PULSE_ANIM_MS = 600; // length of the visual pulse

const LUCKY_STAR_BASE = 15; // flat score bonus
const LUCKY_STAR_MOVE_FACTOR = 20; // extra bonus shrinks as moves grow

const MAX_INVENTORY = 3;
const INVENTORY_ITEM_LIFETIME = 30; // moves before a held item auto-drops

const BATTERY_MAX = 100;
const BATTERY_DRAIN = 2;
const BATTERY_DRAIN_VISION = 2; // extra drain per move while vision-boosted
const BATTERY_RECHARGE = 30;
const HAZARD_PENALTY_SCORE = 20;
const MAX_LEADERBOARD = 8;

const PORTAL_LEVEL_CHANCE = 0.5; // chance a level with portals enabled actually has one
const EXIT_SHIFT_CHANCE = 0.3; // chance the rare "shift exit" item appears

// Maze sizing / level scaling, per difficulty. `sizeStep`/`baseSize` control
// how large the maze is at level 1 and how fast it grows each level (capped
// at `maxSize`). `braidChance` is the probability that any given dead-end
// cell gets an extra wall knocked out, turning the perfect maze into a
// "braided" one with loops and decoy paths - higher means more junctions
// and false leads under fog of war.
const DIFFICULTY_LEVELS = {
  easy:   { label: 'Easy',   baseSize: 6,  sizeStep: 0.75, maxSize: 14, braidChance: 0.05 },
  normal: { label: 'Normal', baseSize: 7,  sizeStep: 1,    maxSize: 16, braidChance: 0.12 },
  hard:   { label: 'Hard',   baseSize: 9,  sizeStep: 1.25, maxSize: 20, braidChance: 0.25 },
  expert: { label: 'Expert', baseSize: 11, sizeStep: 1.5,  maxSize: 24, braidChance: 0.4 },
};

// Bounds for the manual "Go to level" / "Maze size" overrides in the
// settings panel.
const MIN_LEVEL = 1;
const MAX_LEVEL_JUMP = 999;
const MIN_CUSTOM_SIZE = 3;
const MAX_CUSTOM_SIZE = 40;

// Placement distance rules
const GOAL_MIN_DISTANCE_FLOOR = 3;
const HAZARD_MIN_SPAWN_DISTANCE = 3;
const EXIT_SHIFT_MIN_DIVISOR = 4;
const EXIT_SHIFT_MAX_DIVISOR = 2;
const DOOR_SHORTCUT_RATIO = 0.6; // door must cut at least this fraction of the longest possible shortcut
const KEY_SEARCH_RADIUS_DIVISOR = 4; // key spawns within roughly cols/rows / this many tiles of the door

// Scoring
const TIME_BONUS_CAP = 100;
const LEVEL_COMPLETE_BASE_SCORE = 50;
const MOVE_BONUS_MULTIPLIER = 2;
const SPEED_SCORE_BONUS = 10;
const SLOW_SCORE_PENALTY = 5;

// Animation / message timings
const SHAKE_DURATION_MS = 400;
const GOAL_FLASH_DURATION_MS = 1000;
const MESSAGE_DURATION_MS = 2500;

// Achievements
const PORTAL_MASTER_USES = 10;
const SPEED_RUNNER_TIME = 30; // seconds
const EXPLORER_RATIO = 0.75; // fraction of tiles visited
const STREAK_GOAL = 3; // daily mazes in a row
const THREE_STAR_RATIO = 1.5; // moves allowed, as a multiple of the shortest path
const TWO_STAR_RATIO = 2.5;

const SETTINGS_KEY = 'ledMazeSettings';
const LEADERBOARD_KEY = 'ledMazeLeaderboard';
const ACHIEVEMENTS_KEY = 'ledMazeAchievements';
const PROGRESS_KEY = 'ledMazeProgress';
const DAILY_KEY = 'ledMazeDaily';

const DIRS = {
  ArrowUp: 'N', w: 'N', W: 'N',
  ArrowDown: 'S', s: 'S', S: 'S',
  ArrowLeft: 'W', a: 'W', A: 'W',
  ArrowRight: 'E', d: 'E', D: 'E',
};

// Maze generation lives in shared/engine.js, the same code the server races on.
const { DELTA, OPPOSITE, DIRECTIONS, keyOf, coordsOf } = window.MazeEngine;
const { store, dateKey, share, onSwipe, isFormTarget } = window.mazeCommon;

// Every gameplay roll draws from this seeded generator, so a seed rebuilds the
// same level: that is what makes restarts, daily mazes and challenge links work.
let rng = Math.random;
const shuffle = (arr) => window.MazeEngine.shuffle(arr, rng);

// Central registry of every mystery item: how it's labeled, whether it's
// part of the random pool (or only appears under certain settings), and
// what happens when it's used. "key" and "exitShift" are placed specially
// (not from the random pool) by placeDoorAndKey/placeExitShiftItem.
// Adjust the run clock by `deltaSeconds` (negative = bonus, positive =
// penalty). The 1s timer recomputes `elapsed` from `startTime`, so mutating
// `elapsed` alone gets overwritten on the next tick — shift `startTime`
// instead when the timer is running.
function adjustTime(deltaSeconds) {
  if (state.startTime) {
    state.startTime = Math.min(Date.now(), state.startTime - deltaSeconds * 1000);
    state.elapsed = Math.floor((Date.now() - state.startTime) / 1000);
  } else {
    state.elapsed = Math.max(0, state.elapsed + deltaSeconds);
  }
}

const ITEM_TYPES = {
  speed: {
    icon: '⚡', label: 'Speed Boost', inPool: true,
    apply(state) {
      adjustTime(-SPEED_TIME_BONUS);
      state.score += SPEED_SCORE_BONUS;
      let msg = `⚡ Speed Boost! -${SPEED_TIME_BONUS}s`;
      if (settings.battery) {
        state.battery = Math.min(BATTERY_MAX, state.battery + BATTERY_RECHARGE);
        msg += ` & battery +${BATTERY_RECHARGE}%`;
      }
      showMessage(msg);
      playSound('good');
    },
  },
  vision: {
    icon: '👁', label: 'Vision Boost', inPool: true,
    apply(state) {
      state.effects.vision = VISION_DURATION;
      state.effects.confusion = 0;
      showMessage(`👁 Vision Boost! Wider view for ${VISION_DURATION} moves`);
      playSound('good');
    },
  },
  slow: {
    icon: '🐌', label: 'Slow Trap', inPool: true, trap: true,
    apply(state) {
      adjustTime(SLOW_TIME_PENALTY);
      state.score = Math.max(0, state.score - SLOW_SCORE_PENALTY);
      showMessage(`🐌 Slow Trap! +${SLOW_TIME_PENALTY}s`);
      playSound('bad');
      triggerShake();
    },
  },
  confusion: {
    icon: '💫', label: 'Confusion Trap', inPool: true, trap: true,
    apply(state) {
      state.effects.confusion = CONFUSION_DURATION;
      state.effects.vision = 0;
      showMessage(`💫 Confusion Trap! Vision blocked for ${CONFUSION_DURATION} moves`);
      playSound('bad');
      triggerShake();
    },
  },
  rotate180: {
    icon: '🔄', label: 'Rotation Trap (180°)', inPool: true, trap: true,
    apply(state) {
      state.effects.rotation = ROTATION_DURATION;
      state.rotationAngle = 180;
      showMessage(`🔄 Rotation Trap! Controls flipped for ${ROTATION_DURATION} moves`);
      playSound('bad');
      triggerShake();
    },
  },
  rotate270: {
    icon: '🔃', label: 'Rotation Trap (270°)', inPool: true, trap: true,
    apply(state) {
      state.effects.rotation = ROTATION_DURATION;
      state.rotationAngle = 270;
      showMessage(`🔃 Rotation Trap! Controls scrambled for ${ROTATION_DURATION} moves`);
      playSound('bad');
      triggerShake();
    },
  },
  compass: {
    icon: '🧭', label: 'Compass Charm', inPool: true,
    apply(state) {
      state.effects.compassExpiry = Date.now() + TEMP_COMPASS_DURATION_MS;
      showMessage('🧭 Compass charm! Direction to exit revealed for 10 seconds');
      playSound('good');
    },
  },
  breadcrumb: {
    icon: '👣', label: 'Trail Charm', inPool: true,
    apply(state) {
      state.effects.breadcrumb = TEMP_BREADCRUMB_DURATION;
      showMessage(`👣 Trail charm! Visited tiles glow for ${TEMP_BREADCRUMB_DURATION} moves`);
      playSound('good');
    },
  },
  portal: {
    icon: '🌀', label: 'Portal Stone', inPool: true, minLevel: 3,
    apply(state) {
      const occupied = new Set([keyOf(state.player.x, state.player.y), keyOf(state.goal.x, state.goal.y)]);
      state.items.forEach((_, k) => occupied.add(k));
      if (state.hazard) occupied.add(keyOf(state.hazard.x, state.hazard.y));
      state.portals.forEach(([a, b]) => { occupied.add(keyOf(a.x, a.y)); occupied.add(keyOf(b.x, b.y)); });

      const candidates = [];
      for (let y = 0; y < state.rows; y++) {
        for (let x = 0; x < state.cols; x++) {
          const k = keyOf(x, y);
          if (occupied.has(k) || touchesPortal(x, y, [...state.portals, [state.player]])) continue;
          candidates.push({ x, y });
        }
      }
      if (candidates.length && !touchesPortal(state.player.x, state.player.y)) {
        shuffle(candidates);
        const dest = candidates[0];
        state.portals.push([{ x: state.player.x, y: state.player.y }, dest]);
        showMessage('🌀 A portal pair opened! Step on the glowing tiles to teleport.');
        playSound('portal');
      } else {
        showMessage('🌀 No clear space for a portal right now...');
      }
    },
  },
  magnet: {
    icon: '🧲', label: 'Magnet', inPool: true,
    apply(state) {
      let nearestKey = null;
      let nearestDist = Infinity;
      state.items.forEach((_, k) => {
        const { x, y } = coordsOf(k);
        const dist = Math.abs(x - state.player.x) + Math.abs(y - state.player.y);
        if (dist < nearestDist) {
          nearestDist = dist;
          nearestKey = k;
        }
      });

      if (!nearestKey) {
        showMessage('🧲 The magnet hums, but finds nothing else nearby.');
        playSound('good');
        return;
      }

      const spot = findFreeSpotNear(state.player.x, state.player.y);
      if (!spot) {
        showMessage("🧲 The magnet hums, but there's no room to pull anything closer.");
        playSound('good');
        return;
      }

      const type = state.items.get(nearestKey);
      state.items.delete(nearestKey);
      state.items.set(keyOf(spot.x, spot.y), type);
      showMessage('🧲 Magnet! Pulled a mystery item closer to you.');
      playSound('good');
    },
  },
  radar: {
    icon: '📡', label: 'Radar Ping', inPool: true,
    apply(state) {
      const addMs = RADAR_PULSE_DURATION * 1000;
      const now = Date.now();
      state.effects.compassExpiry = Math.max(state.effects.compassExpiry || 0, now) + addMs;
      compassEl.classList.add('pulse');
      setTimeout(() => compassEl.classList.remove('pulse'), RADAR_PULSE_ANIM_MS);
      showMessage('📡 Radar ping! Exit direction revealed for 4 seconds');
      playSound('good');
    },
  },
  luckyStar: {
    icon: '⭐', label: 'Lucky Star', inPool: true,
    apply(state) {
      const bonus = LUCKY_STAR_BASE + Math.max(0, LUCKY_STAR_MOVE_FACTOR - state.moves);
      state.score += bonus;
      showMessage(`⭐ Lucky Star! +${bonus} pts`);
      playSound('good');
    },
  },
  flashMap: {
    icon: '🗺', label: 'Full Map', inPool: true,
    apply(state) {
      showMessage('🗺 Full map! The whole maze and the exit flicker into view...');
      playSound('good');
      triggerFlashMap(FLASH_MAP_DURATION_MS, false); // false = reveal the exit
    },
  },
  scout: {
    icon: '🔭', label: 'Scout', inPool: true,
    apply(state) {
      showMessage('🔭 Scout! The layout holds for 3 seconds — but the exit stays dark.');
      playSound('good');
      triggerFlashMap(SCOUT_DURATION_MS, true); // true = keep the exit hidden
    },
  },
  immunity: {
    icon: '🛡', label: 'Sentinel Ward', inPool: false,
    poolCondition: () => settings.patrol,
    apply(state) {
      state.effects.immunity = IMMUNITY_DURATION;
      showMessage(`🛡 Sentinel ward! Immune to the patrol for ${IMMUNITY_DURATION} moves`);
      playSound('good');
    },
  },
  freeze: {
    icon: '❄️', label: 'Freeze', inPool: false,
    poolCondition: () => settings.patrol,
    apply(state) {
      state.effects.freeze = FREEZE_DURATION;
      showMessage(`❄️ Freeze! The patrol is frozen for ${FREEZE_DURATION} moves`);
      playSound('good');
    },
  },
  key: {
    icon: '🔑', label: 'Key', inPool: false,
    apply(state) {
      state.hasKey = true;
      showMessage('🔑 Key found! A locked shortcut awaits...');
      playSound('good');
    },
  },
  exitShift: {
    icon: '🚪', label: 'Exit Shift', inPool: false, minLevel: 5,
    apply(state) {
      const size = state.cols;
      const minDist = Math.max(2, Math.floor(size / EXIT_SHIFT_MIN_DIVISOR));
      const maxDist = Math.max(minDist + 1, Math.floor(size / EXIT_SHIFT_MAX_DIVISOR));
      const candidates = [];
      for (let y = 0; y < state.rows; y++) {
        for (let x = 0; x < state.cols; x++) {
          if (x === state.player.x && y === state.player.y) continue;
          if (state.items.has(keyOf(x, y)) || portalAt(x, y)) continue;
          const dist = Math.abs(x - state.player.x) + Math.abs(y - state.player.y);
          if (dist < minDist || dist > maxDist) continue;
          candidates.push({ x, y });
        }
      }
      if (candidates.length) {
        shuffle(candidates);
        state.goal = candidates[0];
        showMessage('🚪 The exit shifted closer to you!');
        playSound('good');
      } else {
        showMessage('🚪 The exit trembled but stayed put.');
      }
    },
  },
};

// Settings metadata: id (used for the localStorage key and the generated
// checkbox id "set-<id>"), label shown in the panel, category (for future
// grouping), and a description used as the checkbox's tooltip.
const SETTINGS_DEFS = [
  { id: 'breadcrumbs', label: 'Breadcrumb trail', category: 'Visibility', desc: "Tiles you've already visited stay dimly lit in your view." },
  { id: 'compass', label: 'Compass arrow', category: 'Visibility', desc: 'A small compass near the heatmap always points toward the exit.' },
  { id: 'inventory', label: 'Inventory (pick up items)', category: 'Items', desc: 'Choosing "Pick up" on a mystery item stores it instead of leaving it on the map.' },
  { id: 'keysAndDoors', label: 'Key & locked shortcut', category: 'Items', desc: "Adds one extra wall (a 'door') between two cells, plus a key item that opens it." },
  { id: 'portals', label: 'Portals', category: 'Items', desc: 'About half of levels get a linked teleport pair somewhere on the map.' },
  { id: 'gentle', label: 'No traps', category: 'Items', desc: 'Mystery items are always helpful. Great for younger players.' },
  { id: 'patrol', label: 'Patrol hazard', category: 'Hazards', desc: 'A wandering enemy roams the maze and sends you back to start if it catches you.' },
  { id: 'battery', label: 'Battery meter', category: 'Hazards', desc: 'A power bar drains each move; at 0% your view shrinks to your own tile until recharged.' },
  { id: 'smoothMove', label: 'Movement animation', category: 'Display', desc: 'Your tile pulses briefly each time you move.' },
  { id: 'sound', label: 'Sound effects', category: 'Display', desc: 'Short Web Audio beeps for moves, bumps, effects, portals, and wins.' },
  { id: 'shakeFlash', label: 'Shake & flash effects', category: 'Display', desc: 'The maze shakes on traps/hazard hits and flashes gold when you reach the exit.' },
  { id: 'reduceMotion', label: 'Reduce motion', category: 'Display', desc: 'Disables shake, flash, pulse, spin, and radar animations.' },
  { id: 'leaderboard', label: 'Local leaderboard', category: 'Meta', desc: 'Saves your top runs to this browser and displays them below the controls.' },
  { id: 'devMode', label: 'Dev map (full maze overview)', category: 'Dev', desc: 'Shows a small 200x200px overview of the entire maze, revealing the layout, exit, items, and your current viewport - for development/debugging only.' },
];

// Achievements: unlocked state and portal-use count are persisted to
// localStorage independent of the level/score state.
const ACHIEVEMENTS = {
  firstWin: { icon: '🏁', label: 'First Steps', desc: 'Complete your first level.' },
  speedRunner: { icon: '⚡', label: 'Speed Runner', desc: `Finish a level in under ${SPEED_RUNNER_TIME} seconds.` },
  collector: { icon: '🎒', label: 'Collector', desc: 'Find every item in a level.' },
  survivor: { icon: '🛡', label: 'Survivor', desc: 'Finish a level after being caught by the patrol.' },
  explorer: { icon: '🗺', label: 'Explorer', desc: `Visit at least ${Math.round(EXPLORER_RATIO * 100)}% of a level's tiles.` },
  portalMaster: { icon: '🌀', label: 'Portal Master', desc: `Use portals ${PORTAL_MASTER_USES} times in total.` },
  levelFive: { icon: '⭐', label: 'Going Deeper', desc: 'Complete level 5.' },
  threeStars: { icon: '🌟', label: 'Pathfinder', desc: 'Earn three stars on a level.' },
  streak: { icon: '🔥', label: 'On Fire', desc: `Finish the daily maze ${STREAK_GOAL} days in a row.` },
};

function loadSettings() {
  const defaults = {};
  SETTINGS_DEFS.forEach(({ id }) => { defaults[id] = false; });
  // A first visit should look and sound alive; anything saved still wins.
  ['breadcrumbs', 'inventory', 'smoothMove', 'sound', 'shakeFlash', 'leaderboard'].forEach((id) => { defaults[id] = true; });
  defaults.theme = 'led';
  defaults.playerColor = '';  // '' = use theme default
  defaults.difficulty = 'normal';
  defaults.customSize = 0; // 0 = auto (size driven by difficulty/level)
  defaults.previewSize = 1; // base fog-of-war radius: 1 = 3x3, 2 = 5x5 (kids mode)
  defaults.renderer = 'canvas'; // 'canvas' = smooth camera + character, 'grid' = classic
  defaults.dpad = 'auto'; // 'auto' = show on touch, hide on keyboard; 'show'/'hide' = force

  let saved = {};
  let hasSaved = false;
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) {
      saved = JSON.parse(raw) || {};
      hasSaved = true;
    }
  } catch {
    saved = {};
  }

  // Only apply the OS "reduce motion" preference as a default the very first
  // time the page loads - never override a choice the user already saved.
  if (!hasSaved && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    defaults.reduceMotion = true;
  }

  return { ...defaults, ...saved };
}

function saveSettings() {
  // A daily/challenge run borrows its own rules; never save those over the player's.
  store.set(SETTINGS_KEY, { ...settings, ...ownRules });
}

const isFirstVisit = store.get(SETTINGS_KEY, null) === null;
const settings = loadSettings();

// --- Daily maze & challenge links ---
// Both are a "run": one fixed seed plus fixed rules, so everyone who opens it
// plays exactly the same maze under the same conditions.

const RULE_FLAGS = ['gentle', 'breadcrumbs', 'compass', 'inventory', 'keysAndDoors', 'portals', 'patrol', 'battery'];
const RULE_KEYS = [...RULE_FLAGS, 'difficulty', 'customSize', 'previewSize', 'devMode'];

function rulesWith(flags, rest) {
  const rules = { devMode: false, ...rest };
  RULE_FLAGS.forEach((id) => { rules[id] = flags.includes(id); });
  return rules;
}

function hashSeed(text) {
  let h = 2166136261; // FNV-1a
  for (const ch of text) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}

// Links come from other people, so every field is range-checked here.
function parseRun(search) {
  const q = new URLSearchParams(search);
  if (q.has('daily')) {
    const date = dateKey();
    return {
      kind: 'daily', date, seed: hashSeed(`led-maze-${date}`), level: 5,
      rules: rulesWith(['breadcrumbs', 'inventory', 'portals'], { difficulty: 'normal', customSize: 10, previewSize: 1 }),
    };
  }
  if (q.has('gift')) {
    const gift = window.mazeGift.decode(window.GIFT_CODE || '');
    return gift && {
      kind: 'gift', gift, map: window.mazeGift.layout(gift.name), seed: hashSeed(gift.name), level: 1,
      rules: rulesWith(['gentle', 'breadcrumbs', 'compass'], { difficulty: 'easy', customSize: 0, previewSize: 2 }),
    };
  }
  if (!/^\d{1,10}$/.test(q.get('seed') || '')) return null;
  const int = (key, min, max) => Math.min(max, Math.max(min, parseInt(q.get(key), 10) || min));
  const size = int('size', 0, MAX_CUSTOM_SIZE);
  return {
    kind: 'challenge', seed: Number(q.get('seed')) >>> 0, level: int('level', MIN_LEVEL, MAX_LEVEL_JUMP),
    rules: rulesWith((q.get('rules') || '').split('.'), {
      difficulty: Object.keys(DIFFICULTY_LEVELS).includes(q.get('diff')) ? q.get('diff') : 'normal',
      customSize: size && Math.max(size, MIN_CUSTOM_SIZE),
      previewSize: int('view', 1, 2),
    }),
    target: { moves: int('moves', 0, 99999), time: int('time', 0, 99999) },
  };
}

const run = parseRun(location.search);
const ownRules = {};
if (run) {
  RULE_KEYS.forEach((id) => { ownRules[id] = settings[id]; });
  Object.assign(settings, run.rules);
}

function challengeUrl() {
  const q = new URLSearchParams({
    seed: state.seed, level: state.level, diff: settings.difficulty, size: settings.customSize,
    view: settings.previewSize, rules: RULE_FLAGS.filter((id) => settings[id]).join('.'),
    moves: state.moves, time: state.elapsed,
  });
  return `${location.origin}${location.pathname}?${q}`;
}

function loadAchievementStats() {
  try {
    const saved = JSON.parse(localStorage.getItem(ACHIEVEMENTS_KEY)) || {};
    return { unlocked: saved.unlocked || {}, portalUses: saved.portalUses || 0 };
  } catch {
    return { unlocked: {}, portalUses: 0 };
  }
}

function saveAchievementStats(stats) {
  store.set(ACHIEVEMENTS_KEY, stats);
}

// Solo progress survives closing the tab: { level, score, stars: { [level]: 1-3 } }
const progress = { level: 1, score: 0, stars: {}, ...store.get(PROGRESS_KEY, {}) };

const state = {
  level: run ? run.level : progress.level,
  score: run ? 0 : progress.score,
  levelStartScore: 0,
  seed: 0,
  par: 0, // shortest path from start to exit, in moves
  moves: 0,
  elapsed: 0,
  startTime: null,
  timerInterval: null,
  cols: 0,
  rows: 0,
  cells: [],
  cellEls: [],
  items: new Map(),
  player: { x: 0, y: 0 },
  goal: { x: 0, y: 0 },
  totalItems: 0,
  itemsFound: 0,
  won: false,
  effects: { vision: 0, confusion: 0, compassExpiry: 0, breadcrumb: 0, immunity: 0, freeze: 0, rotation: 0 },
  rotationAngle: 0,
  pendingItem: null,
  visited: new Set(),
  inventory: [],
  battery: BATTERY_MAX,
  hasKey: false,
  door: null,
  portals: [],
  hazard: null,
  justMoved: false,
  caughtThisLevel: false,
  flashActive: false,
  flashTimeout: null,
};

let messageTimeout = null;
let audioCtx = null;
let lastRadius = -1;

// Scales item density with maze area, plus a flat amount per player (for a
// future multiplayer mode). `playerCount` defaults to 1 for single-player.
function calculateTotalItems(cols, rows, playerCount = 1) {
  return Math.floor((cols * rows) / 15) + (playerCount * 2);
}

function levelConfig(level, playerCount = 1) {
  if (run && run.map) return { cols: run.map.cols, rows: run.map.rows, items: 0, braidChance: 1 };
  const diff = DIFFICULTY_LEVELS[settings.difficulty] || DIFFICULTY_LEVELS.normal;
  const size = settings.customSize > 0
    ? settings.customSize
    : Math.min(Math.round(diff.baseSize + (level - 1) * diff.sizeStep), diff.maxSize);
  const items = calculateTotalItems(size, size, playerCount);
  return { cols: size, rows: size, items, braidChance: diff.braidChance };
}

// Clear the walls inside each letter, turning the hidden name into real
// corridors: the walk is shorter and its shape is genuinely part of the maze.
function openLetters() {
  for (const [key, letter] of run.map.lit) {
    const { x, y } = coordsOf(key);
    for (const dir of ['E', 'S']) {
      const nx = x + DELTA[dir].dx, ny = y + DELTA[dir].dy;
      if (run.map.lit.get(keyOf(nx, ny)) !== letter) continue;
      state.cells[y][x][dir] = false;
      state.cells[ny][nx][OPPOSITE[dir]] = false;
    }
  }
}

// The exit can land anywhere on the map, but never trivially close to the
// start - the bigger the maze, the further away it must be at minimum.
function placeGoal() {
  const minDist = Math.max(GOAL_MIN_DISTANCE_FLOOR, Math.floor((state.cols + state.rows) / 2) - 1);
  const candidates = [];
  for (let y = 0; y < state.rows; y++) {
    for (let x = 0; x < state.cols; x++) {
      if (x === 0 && y === 0) continue;
      if (x + y < minDist) continue;
      candidates.push({ x, y });
    }
  }
  if (!candidates.length) candidates.push({ x: state.cols - 1, y: state.rows - 1 });
  shuffle(candidates);
  state.goal = candidates[0];
}

function buildItemPool() {
  return Object.entries(ITEM_TYPES)
    .filter(([, def]) => def.inPool || (def.poolCondition && def.poolCondition()))
    .filter(([, def]) => !(settings.gentle && def.trap))
    .filter(([, def]) => !def.minLevel || state.level >= def.minLevel)
    .map(([type]) => type);
}

function placeItems(count, occupied, pool) {
  const candidates = [];
  for (let y = 0; y < state.rows; y++) {
    for (let x = 0; x < state.cols; x++) {
      const k = keyOf(x, y);
      if (occupied.has(k)) continue;
      candidates.push({ x, y });
    }
  }
  shuffle(candidates);

  for (let i = 0; i < count && i < candidates.length; i++) {
    const p = candidates[i];
    const type = pool[Math.floor(rng() * pool.length)];
    state.items.set(keyOf(p.x, p.y), type);
    occupied.add(keyOf(p.x, p.y));
  }
}

// Tree-distance (in moves, ignoring the door) from (startX, startY) to every
// reachable cell, walking only through open (non-wall) sides.
function bfsDistances(startX, startY) {
  const dist = new Map([[keyOf(startX, startY), 0]]);
  const queue = [[startX, startY]];
  let head = 0;
  while (head < queue.length) {
    const [x, y] = queue[head++];
    const d = dist.get(keyOf(x, y));
    for (const dir of DIRECTIONS) {
      if (state.cells[y][x][dir]) continue;
      const { dx, dy } = DELTA[dir];
      const nx = x + dx;
      const ny = y + dy;
      const k = keyOf(nx, ny);
      if (!dist.has(k)) {
        dist.set(k, d + 1);
        queue.push([nx, ny]);
      }
    }
  }
  return dist;
}

// A "door" is an extra wall between two cells that aren't connected by the
// spanning-tree maze - removing it creates a shortcut loop, so it's always
// optional and never required for solvability. To make the door feel
// purposeful, score every candidate wall by how many moves the shortcut
// would save (the tree-distance between the two cells it would join) and
// pick among the biggest shortcuts - cutting a big loop down to one step -
// instead of an arbitrary wall that might barely save anything. The key is
// then placed near one end of the door, so finding it and using the
// shortcut feel like related discoveries.
function placeDoorAndKey(occupied) {
  const wallCandidates = [];
  for (let y = 0; y < state.rows; y++) {
    for (let x = 0; x < state.cols; x++) {
      const cell = state.cells[y][x];
      if (cell.E && x + 1 < state.cols) wallCandidates.push({ x, y, dir: 'E' });
      if (cell.S && y + 1 < state.rows) wallCandidates.push({ x, y, dir: 'S' });
    }
  }
  if (!wallCandidates.length) return;
  // Each candidate costs a full BFS; a sample keeps 40x40 mazes from freezing the page.
  shuffle(wallCandidates).splice(200);

  let bestScore = -1;
  const scored = wallCandidates.map((c) => {
    const { dx, dy } = DELTA[c.dir];
    const dist = bfsDistances(c.x, c.y);
    const score = dist.get(keyOf(c.x + dx, c.y + dy));
    if (score > bestScore) bestScore = score;
    return { ...c, score };
  });

  const threshold = Math.max(3, Math.floor(bestScore * DOOR_SHORTCUT_RATIO));
  const goodCandidates = scored.filter((c) => c.score >= threshold);
  state.door = goodCandidates[Math.floor(rng() * goodCandidates.length)];

  // Look for the key within a small radius of either end of the door.
  const radius = Math.max(2, Math.round((state.cols + state.rows) / 2 / KEY_SEARCH_RADIUS_DIVISOR));
  const { dx, dy } = DELTA[state.door.dir];
  const anchors = [
    { x: state.door.x, y: state.door.y },
    { x: state.door.x + dx, y: state.door.y + dy },
  ];
  shuffle(anchors);

  let keyCandidates = [];
  for (const anchor of anchors) {
    const dist = bfsDistances(anchor.x, anchor.y);
    keyCandidates = [];
    for (const [k, d] of dist) {
      if (d < 1 || d > radius) continue;
      if (occupied.has(k)) continue;
      keyCandidates.push(coordsOf(k));
    }
    if (keyCandidates.length) break;
  }

  if (!keyCandidates.length) {
    for (let y = 0; y < state.rows; y++) {
      for (let x = 0; x < state.cols; x++) {
        const k = keyOf(x, y);
        if (occupied.has(k)) continue;
        keyCandidates.push({ x, y });
      }
    }
  }
  if (!keyCandidates.length) return;

  shuffle(keyCandidates);
  const p = keyCandidates[0];
  state.items.set(keyOf(p.x, p.y), 'key');
  occupied.add(keyOf(p.x, p.y));
}

function isDoorWall(x, y, dir) {
  const d = state.door;
  if (!d) return false;
  if (d.x === x && d.y === y && d.dir === dir) return true;
  const { dx, dy } = DELTA[dir];
  if (d.x === x + dx && d.y === y + dy && d.dir === OPPOSITE[dir]) return true;
  return false;
}

// True if movement from (x,y) in dir is blocked: an open (no-wall) side is
// never blocked; a locked door blocks until the player has the key; any
// other wall blocks.
function isBlocked(x, y, dir) {
  const cell = state.cells[y][x];
  if (!cell[dir]) return false;
  if (settings.keysAndDoors && isDoorWall(x, y, dir)) {
    return !state.hasKey;
  }
  return true;
}

// Map-generated portal pair - not every level gets one, even with the
// setting enabled.
function placePortals(occupied) {
  const candidates = [];
  for (let y = 0; y < state.rows; y++) {
    for (let x = 0; x < state.cols; x++) {
      const k = keyOf(x, y);
      if (occupied.has(k)) continue;
      candidates.push({ x, y });
    }
  }
  shuffle(candidates);
  const a = candidates[0];
  const b = a && candidates.find((p) => !touchesPortal(p.x, p.y, [[a]]));
  if (!b) return;
  state.portals.push([a, b]);
  occupied.add(keyOf(a.x, a.y));
  occupied.add(keyOf(b.x, b.y));
}

// Portal tiles must never touch: two linked ends side by side, one of them in a
// dead end, would bounce the player between them forever.
function touchesPortal(x, y, portals = state.portals) {
  return portals.flat().some((p) => Math.abs(p.x - x) + Math.abs(p.y - y) <= 1);
}

function portalAt(x, y) {
  for (const [a, b] of state.portals) {
    if (a.x === x && a.y === y) return b;
    if (b.x === x && b.y === y) return a;
  }
  return null;
}

function placeHazard(occupied) {
  const candidates = [];
  for (let y = 0; y < state.rows; y++) {
    for (let x = 0; x < state.cols; x++) {
      const k = keyOf(x, y);
      if (occupied.has(k)) continue;
      if (Math.abs(x - state.player.x) + Math.abs(y - state.player.y) < HAZARD_MIN_SPAWN_DISTANCE) continue;
      candidates.push({ x, y });
    }
  }
  if (!candidates.length) return;
  state.hazard = candidates[Math.floor(rng() * candidates.length)];
  occupied.add(keyOf(state.hazard.x, state.hazard.y));
}

// The hazard wanders randomly through open (non-blocked) sides, preferring
// not to step onto a portal endpoint so it can't accidentally vanish.
function moveHazard() {
  if (!state.hazard) return;
  const open = DIRECTIONS.filter((dir) => !isBlocked(state.hazard.x, state.hazard.y, dir));
  if (!open.length) return;

  const nonPortal = open.filter((dir) => {
    const { dx, dy } = DELTA[dir];
    const nx = state.hazard.x + dx;
    const ny = state.hazard.y + dy;
    // Avoid portal endpoints (so it can't vanish) and the exit tile (so it
    // can't camp the goal and catch players the instant they win).
    return !portalAt(nx, ny) && !(nx === state.goal.x && ny === state.goal.y);
  });
  const choices = nonPortal.length ? nonPortal : open;

  const dir = choices[Math.floor(rng() * choices.length)];
  const { dx, dy } = DELTA[dir];
  state.hazard = { x: state.hazard.x + dx, y: state.hazard.y + dy };
}

// Rare item that lets the player pull the exit closer when used.
function placeExitShiftItem(occupied) {
  if (state.level < ITEM_TYPES.exitShift.minLevel) return;
  if (rng() > EXIT_SHIFT_CHANCE) return;
  const candidates = [];
  for (let y = 0; y < state.rows; y++) {
    for (let x = 0; x < state.cols; x++) {
      const k = keyOf(x, y);
      if (occupied.has(k)) continue;
      candidates.push({ x, y });
    }
  }
  if (!candidates.length) return;
  shuffle(candidates);
  const p = candidates[0];
  state.items.set(keyOf(p.x, p.y), 'exitShift');
  occupied.add(keyOf(p.x, p.y));
}

function effectiveRadius() {
  if (settings.battery && state.battery <= 0) return 0;
  if (state.effects.confusion > 0) return 0;
  if (state.effects.vision > 0) return baseRadius() + 1; // still a boost in 5x5 mode
  return baseRadius();
}

// Base fog-of-war radius from the Preview size setting: 1 → 3x3, 2 → 5x5.
// 5x5 is the gentler "kids mode" — more of the maze is visible each step.
function baseRadius() {
  return settings.previewSize === 2 ? 2 : 1;
}

function buildLevel(seed = run ? run.seed : Math.floor(Math.random() * 2 ** 32)) {
  lastRadius = -1;
  state.seed = seed;
  state.levelStartScore = state.score;
  rng = window.MazeEngine.makeRng(seed);
  const { cols, rows, items, braidChance } = levelConfig(state.level);
  state.cols = cols;
  state.rows = rows;
  state.cells = window.MazeEngine.generateMazeCells(cols, rows, rng);
  window.MazeEngine.braidMaze(state.cells, cols, rows, braidChance, rng);
  state.player = { x: 0, y: 0 };
  placeGoal();
  if (run && run.map) {
    openLetters();
    state.goal = { x: cols - 1, y: rows - 1 }; // past the last letter
  }
  state.par = bfsDistances(0, 0).get(keyOf(state.goal.x, state.goal.y));
  state.items = new Map();
  state.visited = new Set([keyOf(0, 0)]);
  state.inventory = [];
  state.battery = BATTERY_MAX;
  state.hasKey = false;
  state.door = null;
  state.portals = [];
  state.hazard = null;
  state.justMoved = false;
  state.caughtThisLevel = false;

  if (state.flashTimeout) clearTimeout(state.flashTimeout);
  state.flashTimeout = null;
  state.flashActive = false;
  gridEl.classList.remove('flash-active');

  const occupied = new Set([keyOf(0, 0), keyOf(state.goal.x, state.goal.y)]);

  if (settings.keysAndDoors) placeDoorAndKey(occupied);
  if (settings.portals && state.level >= ITEM_TYPES.portal.minLevel && rng() < PORTAL_LEVEL_CHANCE) placePortals(occupied);
  if (settings.patrol) placeHazard(occupied);
  placeExitShiftItem(occupied);
  placeItems(items, occupied, buildItemPool());

  state.totalItems = state.items.size;
  state.itemsFound = 0;
  state.moves = 0;
  state.elapsed = 0;
  state.won = false;
  state.effects = { vision: 0, confusion: 0, compassExpiry: 0, breadcrumb: 0, immunity: 0, freeze: 0, rotation: 0 };
  state.rotationAngle = 0;
  state.pendingItem = null;

  clearInterval(state.timerInterval);
  state.timerInterval = null;
  state.startTime = null;

  closeWinOverlay();
  hideMessage();
  hideItemPrompt();
  renderAll();

  window.track && window.track('level_start', {
    level: state.level,
    difficulty: settings.difficulty,
    mode: run ? run.kind : 'solo',
  });
}

// Restart replays the same maze with the score it began with.
function restartLevel() {
  state.score = state.levelStartScore;
  buildLevel(state.seed);
}

function newGame() {
  if (run) { restartLevel(); return; }
  state.level = 1;
  state.score = 0;
  buildLevel();
}

function nextLevel() {
  if (run) { location.href = 'index.html'; return; }
  state.level++;
  buildLevel();
}

// Builds the wall/visited/goal/item/portal/hazard classes for a single maze
// cell at (mx, my). Shared between the fog-of-war viewport and the Flash Map
// full-maze view; `hideGoal` lets the Flash Map omit the exit tile.
function classifyCell(mx, my, { hideGoal = false } = {}) {
  const breadcrumbsActive = settings.breadcrumbs || state.effects.breadcrumb > 0;
  const cell = state.cells[my][mx];
  const classes = [];

  DIRECTIONS.forEach((dir) => {
    if (!cell[dir]) return;
    if (settings.keysAndDoors && isDoorWall(mx, my, dir)) {
      classes.push(state.hasKey ? `door-open-${dir}` : `door-locked-${dir}`);
    } else {
      classes.push(`wall-${dir}`);
    }
  });

  if (breadcrumbsActive && state.visited.has(keyOf(mx, my))) classes.push('visited');
  if (!hideGoal && mx === state.goal.x && my === state.goal.y) classes.push('goal');
  if (state.items.has(keyOf(mx, my))) classes.push('item');
  if (portalAt(mx, my)) classes.push('portal');
  if (settings.patrol && state.hazard && state.hazard.x === mx && state.hazard.y === my) classes.push('hazard');

  return classes;
}

function renderViewport() {
  if (settings.renderer === 'canvas') {
    canvasEnsure();
    // The rAF loop does the actual drawing for smooth camera; just make sure
    // it's running and mark that state changed so it picks up immediately.
    canvasState.dirty = true;
    startCanvasLoop();
    return;
  }
  // Classic grid renderer (proven fallback) ---------------------------------
  if (state.flashActive) {
    renderFullMaze();
    return;
  }

  const radius = effectiveRadius();
  const size = radius * 2 + 1;

  if (radius !== lastRadius) {
    gridEl.style.setProperty('--cols', size);
    gridEl.style.setProperty('--rows', size);
    gridEl.innerHTML = '';

    state.cellEls = [];
    for (let vy = 0; vy < size; vy++) {
      const row = [];
      for (let vx = 0; vx < size; vx++) {
        const div = document.createElement('div');
        div.className = 'cell';
        gridEl.appendChild(div);
        row.push(div);
      }
      state.cellEls.push(row);
    }
    lastRadius = radius;
  }

  drawViewport(radius);
}

function drawViewport(radius) {
  const size = radius * 2 + 1;

  for (let vy = 0; vy < size; vy++) {
    for (let vx = 0; vx < size; vx++) {
      const mx = state.player.x + (vx - radius);
      const my = state.player.y + (vy - radius);
      const div = state.cellEls[vy][vx];
      let classes;

      if (mx < 0 || my < 0 || mx >= state.cols || my >= state.rows) {
        classes = ['cell', 'void'];
      } else {
        classes = ['cell', ...classifyCell(mx, my)];
      }

      if (mx === state.player.x && my === state.player.y) {
        classes.push('player');
        if (settings.smoothMove && state.justMoved) classes.push('move-pulse');
        if (state.effects.immunity > 0) classes.push('immune');
      }

      div.className = classes.join(' ');
    }
  }

  state.justMoved = false;
}

// Flash Map: bypasses the fog-of-war and renders every cell of the maze
// (minus the goal) at once, scaled down via .flash-active. Re-runs on every
// renderAll() while active, so the player marker keeps tracking movement.
function renderFullMaze() {
  const cols = state.cols;
  const rows = state.rows;

  if (lastRadius !== -2) {
    gridEl.style.setProperty('--cols', cols);
    gridEl.style.setProperty('--rows', rows);
    gridEl.innerHTML = '';

    state.cellEls = [];
    for (let y = 0; y < rows; y++) {
      const row = [];
      for (let x = 0; x < cols; x++) {
        const div = document.createElement('div');
        div.className = 'cell';
        gridEl.appendChild(div);
        row.push(div);
      }
      state.cellEls.push(row);
    }
    lastRadius = -2;
  }

  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const div = state.cellEls[y][x];
      const classes = ['cell', ...classifyCell(x, y, { hideGoal: state.flashHideGoal })];

      if (x === state.player.x && y === state.player.y) {
        classes.push('player');
        if (settings.smoothMove && state.justMoved) classes.push('move-pulse');
        if (state.effects.immunity > 0) classes.push('immune');
      }

      div.className = classes.join(' ');
    }
  }

  state.justMoved = false;
}

// Reveals the entire maze at reduced scale/opacity for FLASH_MAP_DURATION_MS,
// then reverts to the normal fog-of-war viewport. Gameplay continues as
// normal during the flash - tryMove() still calls renderAll(), so the player
// marker moves within renderFullMaze() while it's showing.
function triggerFlashMap(durationMs = FLASH_MAP_DURATION_MS, hideGoal = false) {
  if (state.flashTimeout) clearTimeout(state.flashTimeout);
  state.flashActive = true;
  state.flashHideGoal = hideGoal;
  gridEl.classList.add('flash-active');
  lastRadius = -1; // force a grid rebuild at full-maze size
  renderAll();
  state.flashTimeout = setTimeout(() => {
    state.flashActive = false;
    gridEl.classList.remove('flash-active');
    lastRadius = -1; // force a grid rebuild back to fog-of-war size
    state.flashTimeout = null;
    renderAll();
  }, durationMs);
}

function startTimer() {
  state.startTime = Date.now();
  state.timerInterval = setInterval(() => {
    state.elapsed = Math.floor((Date.now() - state.startTime) / 1000);
    updateStats();
    updateCompass(); // its 10s charm expires by clock, not by move
  }, 1000);
}

function getAudioCtx() {
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  if (audioCtx.state === 'suspended') audioCtx.resume();
  return audioCtx;
}

const SOUND_PRESETS = {
  move: { freq: 220, dur: 0.05, type: 'square', gain: 0.05 },
  bump: { freq: 90, dur: 0.08, type: 'square', gain: 0.06 },
  good: { freq: 660, dur: 0.18, type: 'triangle', gain: 0.08, slideTo: 990 },
  bad: { freq: 320, dur: 0.25, type: 'sawtooth', gain: 0.08, slideTo: 110 },
  portal: { freq: 440, dur: 0.2, type: 'sine', gain: 0.07, slideTo: 880 },
  shield: { freq: 880, dur: 0.15, type: 'sine', gain: 0.07, slideTo: 1320 },
  win: { freq: 523, dur: 0.5, type: 'triangle', gain: 0.09, slideTo: 1046 },
};

function playSound(name, pitch = 1) {
  if (!settings.sound) return;
  const preset = SOUND_PRESETS[name];
  if (!preset) return;

  const ctx = getAudioCtx();
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.type = preset.type;
  osc.frequency.setValueAtTime(preset.freq * pitch, now);
  if (preset.slideTo) osc.frequency.exponentialRampToValueAtTime(preset.slideTo * pitch, now + preset.dur);
  gain.gain.setValueAtTime(preset.gain, now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + preset.dur);

  osc.start(now);
  osc.stop(now + preset.dur);
}

function triggerShake() {
  if (!settings.shakeFlash) return;
  gridEl.classList.remove('shake');
  // restart the animation even if it's already running
  void gridEl.offsetWidth;
  gridEl.classList.add('shake');
  setTimeout(() => gridEl.classList.remove('shake'), SHAKE_DURATION_MS);
}

// Find a tile one step from the player (the player's own tile only as a last
// resort, where the item would be hidden underfoot) that doesn't already hold an item, the goal,
// the hazard or a portal endpoint. Used both for the magnet/portal items and
// for dropping inventory items back onto the map.
function findFreeSpotNear(x, y) {
  const spots = DIRECTIONS.filter((dir) => !isBlocked(x, y, dir))
    .map((dir) => ({ x: x + DELTA[dir].dx, y: y + DELTA[dir].dy }));
  spots.push({ x, y });
  return spots.find((p) => (
    p.x >= 0 && p.y >= 0 && p.x < state.cols && p.y < state.rows &&
    !state.items.has(keyOf(p.x, p.y)) &&
    !(p.x === state.goal.x && p.y === state.goal.y) &&
    !(state.hazard && state.hazard.x === p.x && state.hazard.y === p.y) &&
    !portalAt(p.x, p.y)
  ));
}

function applyItem(type) {
  const def = ITEM_TYPES[type];
  if (def && def.apply) def.apply(state);
  window.track && window.track('item_used', { type: type, mode: 'solo' });
}

function handleHazardCatch() {
  if (state.effects.immunity > 0) {
    showMessage('🛡 Your ward absorbed the hit!');
    playSound('shield');
    return;
  }
  state.caughtThisLevel = true;
  state.score = Math.max(0, state.score - HAZARD_PENALTY_SCORE);
  state.player = { x: 0, y: 0 };
  state.visited.add(keyOf(0, 0));
  showMessage(`👻 The sentinel caught you! Back to start. -${HAZARD_PENALTY_SCORE} pts`);
  playSound('bad');
  triggerShake();
}

function tickInventory() {
  if (!settings.inventory || !state.inventory.length) return;
  for (let i = state.inventory.length - 1; i >= 0; i--) {
    state.inventory[i].timer--;
    if (state.inventory[i].timer <= 0) {
      dropInventoryItem(i, true);
    }
  }
}

// While a rotation trap is active, the visual grid is spun via CSS - these
// tables remap a screen-relative input direction to the underlying maze
// direction so movement still feels relative to what the player sees.
const ROTATION_MAP = {
  180: { N: 'S', S: 'N', E: 'W', W: 'E' },
  270: { N: 'W', W: 'S', S: 'E', E: 'N' },
};

function mapInputDirection(dir) {
  const map = ROTATION_MAP[state.rotationAngle];
  return map ? map[dir] : dir;
}

function tryMove(dir) {
  dir = mapInputDirection(dir);
  if (state.won) return;

  if (isBlocked(state.player.x, state.player.y, dir)) {
    playSound('bump');
    return;
  }

  const { dx, dy } = DELTA[dir];
  const nx = state.player.x + dx;
  const ny = state.player.y + dy;
  if (nx < 0 || ny < 0 || nx >= state.cols || ny >= state.rows) return;
  if (state.pendingItem) resolveItem('leave'); // only a real step walks away

  if (!state.startTime) startTimer();

  state.player.x = nx;
  state.player.y = ny;
  state.moves++;
  state.visited.add(keyOf(nx, ny));
  state.justMoved = true;
  playSound('move');

  if (state.effects.vision > 0) state.effects.vision--;
  if (state.effects.confusion > 0) state.effects.confusion--;
  if (state.effects.breadcrumb > 0) state.effects.breadcrumb--;
  if (state.effects.immunity > 0) state.effects.immunity--;
  if (state.effects.freeze > 0) state.effects.freeze--;
  if (state.effects.rotation > 0) {
    state.effects.rotation--;
    if (state.effects.rotation === 0) state.rotationAngle = 0;
  }

  tickInventory();

  if (settings.battery) {
    let drain = BATTERY_DRAIN;
    if (state.effects.vision > 0) drain += BATTERY_DRAIN_VISION;
    const wasAboveZero = state.battery > 0;
    state.battery = Math.max(0, state.battery - drain);
    if (wasAboveZero && state.battery === 0) {
      showMessage('🔋 Battery depleted! Vision offline until recharged.');
    }
  }

  const dest = portalAt(state.player.x, state.player.y);
  if (dest) {
    state.player = { x: dest.x, y: dest.y };
    state.visited.add(keyOf(dest.x, dest.y));
    showMessage('🌀 Portal!');
    playSound('portal');
    checkAchievements('portal');
  }

  if (settings.patrol && state.hazard) {
    // Check collision BEFORE the hazard moves (player stepped onto it),
    // otherwise the hazard can wander away and the hit is never registered.
    let caught = state.hazard.x === state.player.x && state.hazard.y === state.player.y;
    if (!caught && state.effects.freeze <= 0) {
      moveHazard();
      caught = state.hazard.x === state.player.x && state.hazard.y === state.player.y;
    }
    if (caught) handleHazardCatch();
  }

  renderAll();

  const key = keyOf(state.player.x, state.player.y);
  if (state.items.has(key)) {
    showItemPrompt(key);
    return; // wait for the player's choice before checking the goal
  }

  if (state.player.x === state.goal.x && state.player.y === state.goal.y) {
    winLevel();
  }
}

function showItemPrompt(key) {
  state.pendingItem = key;

  const full = state.inventory.length >= MAX_INVENTORY;
  if (!settings.inventory) {
    pickupItemBtn.textContent = 'Pick up (2) — enable Inventory';
    pickupItemBtn.disabled = true;
  } else if (full) {
    pickupItemBtn.textContent = 'Pick up (2) — full';
    pickupItemBtn.disabled = true;
  } else {
    pickupItemBtn.textContent = 'Pick up (2)';
    pickupItemBtn.disabled = false;
  }

  itemPromptEl.classList.add('show');
  itemPromptEl.focus();
}

function hideItemPrompt() {
  itemPromptEl.classList.remove('show');
  if (itemPromptEl.contains(document.activeElement)) {
    gridEl.focus();
  }
}

function resolveItem(action) {
  const key = state.pendingItem;
  if (!key) return;

  if (action === 'use') {
    const type = state.items.get(key);
    state.items.delete(key);
    state.itemsFound++;
    applyItem(type);
  } else if (action === 'pickup') {
    if (!settings.inventory) {
      showMessage('Enable Inventory in Settings to pick up items.');
      return;
    } else if (state.inventory.length >= MAX_INVENTORY) {
      showMessage('Inventory is full — use or drop an item first.');
      return;
    } else {
      state.inventory.push({ type: state.items.get(key), timer: INVENTORY_ITEM_LIFETIME });
      state.items.delete(key);
      state.itemsFound++;
      showMessage('Picked up — check your inventory.');
    }
  } else if (action === 'discard') {
    state.items.delete(key);
    state.itemsFound++;
    showMessage('Discarded.');
  } else { // 'leave'
    showMessage('Left for later.');
  }

  state.pendingItem = null;
  hideItemPrompt();
  renderAll();
}

function starsFor(moves, par) {
  if (moves <= par * THREE_STAR_RATIO) return 3;
  return moves <= par * TWO_STAR_RATIO ? 2 : 1;
}

// Only the first finish of the day counts, so replaying can't improve it.
function recordDaily(stars) {
  const last = store.get(DAILY_KEY, null);
  if (last && last.date === run.date) return last;
  const streak = last && last.date === dateKey(-1) ? last.streak + 1 : 1;
  const result = { date: run.date, moves: state.moves, time: state.elapsed, stars, streak };
  store.set(DAILY_KEY, result);
  return result;
}

function shareText(stars, daily) {
  const row = (n) => '⭐'.repeat(n) + '▫️'.repeat(3 - n);
  if (daily) {
    return `LED Matrix Maze · Daily ${daily.date}\n${row(daily.stars)} ${daily.moves} moves · ${daily.time}s · 🔥${daily.streak}\n${location.origin}${location.pathname}?daily=1`;
  }
  return `I escaped this maze in ${state.moves} moves and ${state.elapsed}s ${row(stars)}\nCan you beat me?\n${challengeUrl()}`;
}

function runResultText(daily) {
  if (daily) return `🔥 Daily streak: ${daily.streak} · official result: ${daily.moves} moves, ${daily.time}s`;
  if (!run || !run.target.moves) return '';
  const { moves, time } = run.target;
  if (state.moves === moves && state.elapsed === time) return '🤝 A perfect tie!';
  const won = state.moves < moves || (state.moves === moves && state.elapsed < time);
  return won ? `🏆 Challenge beaten! They needed ${moves} moves.` : `Their record stands: ${moves} moves in ${time}s. Try again?`;
}

function useInventoryItem(index) {
  if (state.pendingItem || state.won) return;
  const entry = state.inventory[index];
  if (!entry) return;

  state.inventory.splice(index, 1);
  applyItem(entry.type);
  renderAll();
}

// Drops a held item back onto the map near the player, either because its
// timer ran out or because the player chose to drop it. If there's nowhere
// free to put it, the item is kept (an expired item just retries next move).
function dropInventoryItem(index, expired) {
  const entry = state.inventory[index];
  if (!entry) return;

  const spot = findFreeSpotNear(state.player.x, state.player.y);
  if (!spot) {
    if (!expired) showMessage('No clear tile to drop it on right now.');
    return;
  }

  state.inventory.splice(index, 1);
  state.items.set(keyOf(spot.x, spot.y), entry.type);
  state.itemsFound = Math.max(0, state.itemsFound - 1);

  showMessage(expired ? '⌛ An item timed out and dropped nearby.' : '📦 Item dropped nearby.');
  renderAll();
}

function renderInventory() {
  inventoryEl.classList.toggle('show', settings.inventory);
  if (!settings.inventory) return;

  inventorySlotsEl.innerHTML = '';
  for (let i = 0; i < MAX_INVENTORY; i++) {
    const slot = document.createElement('div');
    slot.className = 'inventory-slot';

    const entry = state.inventory[i];
    if (entry) {
      slot.classList.add('filled');
      slot.setAttribute('aria-label', `Inventory slot ${i + 1}: mystery item, ${entry.timer} moves remaining`);

      const icon = document.createElement('span');
      icon.className = 'inventory-icon';
      icon.textContent = '?';
      slot.appendChild(icon);

      const timer = document.createElement('span');
      timer.className = 'inventory-timer';
      if (entry.timer <= 5) timer.classList.add('low');
      timer.textContent = entry.timer;
      slot.appendChild(timer);

      const actions = document.createElement('div');
      actions.className = 'inventory-actions';

      const useBtn = document.createElement('button');
      useBtn.textContent = 'Use';
      useBtn.addEventListener('click', () => useInventoryItem(i));
      actions.appendChild(useBtn);

      const dropBtn = document.createElement('button');
      dropBtn.textContent = 'Drop';
      dropBtn.addEventListener('click', () => dropInventoryItem(i, false));
      actions.appendChild(dropBtn);

      slot.appendChild(actions);
    } else {
      slot.setAttribute('aria-label', `Inventory slot ${i + 1}: empty`);
    }

    inventorySlotsEl.appendChild(slot);
  }
}

// The lights come on: the maze they just escaped spells their name.
function revealGift() {
  const { gift, map } = run;
  const overlay = document.getElementById('giftOverlay');
  const card = document.getElementById('giftCard');
  document.getElementById('giftTitle').textContent = `The maze was you, ${gift.name}`;
  document.getElementById('giftText').textContent = gift.message;
  document.getElementById('giftSender').textContent = gift.from && `From ${gift.from}`;
  card.classList.remove('show');
  overlay.classList.remove('hidden');
  window.track && window.track('gift_opened', {});
  window.mazeGift.reveal(document.getElementById('giftCanvas'), map, state.cells, state.goal, {
    reduceMotion: settings.reduceMotion,
    onLetter: (i) => playSound('shield', 0.5 * 2 ** ([0, 2, 4, 7, 9][i % 5] / 12 + Math.floor(i / 5))),
    onDone: () => {
      playSound('win');
      card.classList.add('show');
      card.querySelector('a').focus({ preventScroll: true });
    },
  });
}

function winLevel() {
  state.won = true;
  clearInterval(state.timerInterval);
  if (run && run.map) { revealGift(); return; }

  const timeBonus = Math.max(0, TIME_BONUS_CAP - state.elapsed);
  const moveBonus = Math.max(0, state.cols * state.rows - state.moves) * MOVE_BONUS_MULTIPLIER;
  const gained = LEVEL_COMPLETE_BASE_SCORE + timeBonus + moveBonus;
  state.score += gained;

  const stars = starsFor(state.moves, state.par);
  const daily = run && run.kind === 'daily' ? recordDaily(stars) : null;
  if (!run) {
    progress.stars[state.level] = Math.max(stars, progress.stars[state.level] || 0);
    progress.level = state.level + 1;
    progress.score = state.score;
    store.set(PROGRESS_KEY, progress);
  }

  window.track && window.track('level_complete', {
    level: state.level,
    time_s: state.elapsed,
    moves: state.moves,
    score: state.score,
    stars,
    mode: run ? run.kind : 'solo',
  });

  playSound('win');

  if (settings.shakeFlash) {
    gridEl.classList.add('flash-goal');
    setTimeout(() => gridEl.classList.remove('flash-goal'), GOAL_FLASH_DURATION_MS);
  }

  if (settings.leaderboard && !run) {
    saveLeaderboardEntry({
      level: state.level,
      score: state.score,
      moves: state.moves,
      time: state.elapsed,
    });
  }

  // Populate and show win overlay
  const title = { daily: 'Daily maze', challenge: 'Challenge' }[run && run.kind] || `Level ${state.level}`;
  document.getElementById('winTitle').textContent = `${title} — Complete!`;
  const starsEl = document.getElementById('winStars');
  starsEl.textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars);
  starsEl.setAttribute('aria-label', `${stars} of 3 stars`);
  document.getElementById('winPar').textContent = `${state.par} moves`;
  document.getElementById('winResult').textContent = runResultText(daily);
  const shareBtn = document.getElementById('winShareBtn');
  shareBtn.textContent = daily ? 'Share result' : 'Challenge a friend';
  shareBtn.onclick = () => {
    window.track && window.track('share', { mode: run ? run.kind : 'solo' });
    share(tr(shareText(stars, daily)), shareBtn);
  };
  document.getElementById('winTime').textContent = `${state.elapsed}s`;
  document.getElementById('winMoves').textContent = state.moves;
  document.getElementById('winBase').textContent = `+${LEVEL_COMPLETE_BASE_SCORE}`;
  document.getElementById('winTimeBonus').textContent = `+${timeBonus}`;
  document.getElementById('winMoveBonus').textContent = `+${moveBonus}`;
  document.getElementById('winTotal').textContent = `+${gained}`;

  const lbWrap = document.getElementById('winLeaderboard');
  lbWrap.innerHTML = '';
  if (settings.leaderboard && !run) {
    const board = loadLeaderboard();
    if (board.length) {
      const title = document.createElement('p');
      title.className = 'win-lb-title';
      title.textContent = 'Top runs';
      lbWrap.appendChild(title);
      const ol = document.createElement('ol');
      board.slice(0, 5).forEach((entry) => {
        const li = document.createElement('li');
        li.textContent = `L${entry.level} · ${entry.score}pts · ${entry.moves}mv · ${entry.time}s`;
        ol.appendChild(li);
      });
      lbWrap.appendChild(ol);
    }
  }

  document.querySelector('.game-area').classList.add('blurred');
  document.getElementById('winOverlay').classList.remove('hidden');
  nextLevelBtn.focus();

  // Shown inside the overlay: the regular message line is hidden behind it.
  document.getElementById('winAchievements').textContent = checkAchievements('win', { stars, daily })
    .map((id) => `🏆 ${ACHIEVEMENTS[id].icon} ${ACHIEVEMENTS[id].label}`).join('   ');
  renderAll();
}

function closeWinOverlay() {
  document.querySelector('.game-area').classList.remove('blurred');
  document.getElementById('winOverlay').classList.add('hidden');
}

function updateStats() {
  document.getElementById('level').textContent = state.level;
  if (document.activeElement !== levelInputEl) levelInputEl.value = state.level;
  document.getElementById('moves').textContent = state.moves;
  document.getElementById('time').textContent = `${state.elapsed}s`;
  document.getElementById('score').textContent = state.score;
  document.getElementById('items').textContent = `${state.itemsFound}/${state.totalItems}`;

  const parts = [];
  if (state.effects.vision > 0) parts.push(`👁 Vision x${state.effects.vision}`);
  if (state.effects.confusion > 0) parts.push(`💫 Confused x${state.effects.confusion}`);
  const compassSecs = Math.ceil(((state.effects.compassExpiry || 0) - Date.now()) / 1000);
  if (compassSecs > 0) parts.push(`🧭 Compass ${compassSecs}s`);
  if (state.effects.breadcrumb > 0) parts.push(`👣 Trail x${state.effects.breadcrumb}`);
  if (state.effects.immunity > 0) parts.push(`🛡 Warded x${state.effects.immunity}`);
  if (state.effects.freeze > 0) parts.push(`❄️ Frozen x${state.effects.freeze}`);
  if (state.effects.rotation > 0) parts.push(`🔄 Rotated ${state.rotationAngle}° x${state.effects.rotation}`);
  if (state.hasKey) parts.push('🔑 Key');
  effectsEl.textContent = parts.join(' · ');
}

function syncHeatmapHeight() {
  const h = gridEl.offsetHeight;
  if (h > 0) heatTrackEl.style.setProperty('--track-h', `${h}px`);
}

function updateHeatmap() {
  const dx = state.goal.x - state.player.x;
  const dy = state.goal.y - state.player.y;
  const dist = Math.sqrt(dx * dx + dy * dy);
  const maxDist = Math.sqrt(state.cols * state.cols + state.rows * state.rows);
  const proximity = maxDist === 0 ? 1 : 1 - dist / maxDist;
  const pct = Math.round(proximity * 100);

  // The stylesheet applies this to whichever axis the current layout uses.
  heatMarkerEl.style.setProperty('--heat', `${pct}%`);
  heatPctEl.textContent = `${pct}%`;
  heatTrackEl.setAttribute('aria-valuenow', pct);
  syncHeatmapHeight();
}

// Converts a screen-space angle (0deg = East, 90deg = South, ...) into a
// compass direction name for the compass's aria-label.
function directionName(angle) {
  const names = ['East', 'Southeast', 'South', 'Southwest', 'West', 'Northwest', 'North', 'Northeast'];
  const normalized = ((angle % 360) + 360) % 360;
  const index = Math.round(normalized / 45) % 8;
  return names[index];
}

function updateCompass() {
  const compassActive = Date.now() < (state.effects.compassExpiry || 0);
  const active = settings.compass || compassActive;
  compassEl.classList.toggle('show', active);
  if (!active) return;

  const dx = state.goal.x - state.player.x;
  const dy = state.goal.y - state.player.y;
  if (dx === 0 && dy === 0) {
    compassEl.setAttribute('aria-label', 'Exit is here');
    return;
  }
  const angle = Math.atan2(dy, dx) * (180 / Math.PI);
  // A rotation trap spins the grid on screen, so the arrow must turn with it.
  const spin = { 180: 180, 270: 90 }[state.rotationAngle] || 0;
  compassArrowEl.style.transform = `rotate(${angle + spin}deg)`;
  compassEl.setAttribute('aria-label', `Exit is to the ${directionName(angle)}`);
}

function updateBattery() {
  batteryEl.classList.toggle('show', settings.battery);
  if (!settings.battery) return;

  batteryFillEl.style.width = `${state.battery}%`;
  batteryPctEl.textContent = `${state.battery}%`;
  batteryFillEl.classList.toggle('low', state.battery <= 25);
}

// Applies the CSS rotation matching the active rotation trap (if any) to the
// grid - uses the standalone `rotate` property so it composes independently
// with the shake animation's `transform: translateX(...)`.
function updateRotationClass() {
  gridEl.classList.toggle('rotate-180', state.rotationAngle === 180);
  gridEl.classList.toggle('rotate-270', state.rotationAngle === 270);
}

// Dev-only overview: draws the entire maze (walls, goal, items, hazard,
// portals, door, player, and the player's current viewport rectangle) onto a
// small 200x200px canvas, so the full layout can be inspected during
// development without the fog-of-war.
function renderDevMap() {
  if (!settings.devMode) {
    devMapEl.classList.remove('show');
    return;
  }
  devMapEl.classList.add('show');

  const ctx = devMapCanvasEl.getContext('2d');
  const w = devMapCanvasEl.width;
  const h = devMapCanvasEl.height;
  const cell = Math.min(w / state.cols, h / state.rows);
  const style = getComputedStyle(document.body);
  const colorVar = (name, fallback) => style.getPropertyValue(name).trim() || fallback;

  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = colorVar('--wall', '#02040a');
  ctx.fillRect(0, 0, w, h);

  for (let y = 0; y < state.rows; y++) {
    for (let x = 0; x < state.cols; x++) {
      ctx.fillStyle = state.visited.has(keyOf(x, y))
        ? colorVar('--visited', '#1a3450')
        : colorVar('--path', '#10243a');
      ctx.fillRect(x * cell, y * cell, cell, cell);
    }
  }

  ctx.strokeStyle = colorVar('--wall-line', '#2c4a66');
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let y = 0; y < state.rows; y++) {
    for (let x = 0; x < state.cols; x++) {
      const cellData = state.cells[y][x];
      const px = x * cell;
      const py = y * cell;
      if (cellData.N) { ctx.moveTo(px, py); ctx.lineTo(px + cell, py); }
      if (cellData.W) { ctx.moveTo(px, py); ctx.lineTo(px, py + cell); }
      if (cellData.E) { ctx.moveTo(px + cell, py); ctx.lineTo(px + cell, py + cell); }
      if (cellData.S) { ctx.moveTo(px, py + cell); ctx.lineTo(px + cell, py + cell); }
    }
  }
  ctx.stroke();

  ctx.fillStyle = colorVar('--portal', '#c264ff');
  state.portals.forEach(([a, b]) => {
    [a, b].forEach((p) => {
      ctx.beginPath();
      ctx.arc(p.x * cell + cell / 2, p.y * cell + cell / 2, cell * 0.3, 0, Math.PI * 2);
      ctx.fill();
    });
  });

  ctx.fillStyle = colorVar('--item', '#f4f7ff');
  state.items.forEach((_, k) => {
    const { x, y } = coordsOf(k);
    ctx.beginPath();
    ctx.arc(x * cell + cell / 2, y * cell + cell / 2, cell * 0.22, 0, Math.PI * 2);
    ctx.fill();
  });

  if (state.door) {
    const { x, y, dir } = state.door;
    const { dx, dy } = DELTA[dir];
    ctx.strokeStyle = state.hasKey
      ? colorVar('--door-open', '#4dd9ff')
      : colorVar('--door-locked', '#ff8c3b');
    ctx.lineWidth = Math.max(2, cell * 0.25);
    ctx.beginPath();
    if (dx !== 0) {
      const wx = (x + (dx > 0 ? 1 : 0)) * cell;
      ctx.moveTo(wx, y * cell);
      ctx.lineTo(wx, (y + 1) * cell);
    } else {
      const wy = (y + (dy > 0 ? 1 : 0)) * cell;
      ctx.moveTo(x * cell, wy);
      ctx.lineTo((x + 1) * cell, wy);
    }
    ctx.stroke();
    ctx.lineWidth = 1;
  }

  if (settings.patrol && state.hazard) {
    ctx.fillStyle = colorVar('--hazard', '#ff3b3b');
    ctx.fillRect(state.hazard.x * cell, state.hazard.y * cell, cell, cell);
  }

  ctx.fillStyle = colorVar('--goal', '#ffd23f');
  ctx.fillRect(state.goal.x * cell, state.goal.y * cell, cell, cell);

  const radius = effectiveRadius();
  ctx.strokeStyle = colorVar('--accent', '#39ff88');
  ctx.strokeRect(
    (state.player.x - radius) * cell,
    (state.player.y - radius) * cell,
    (radius * 2 + 1) * cell,
    (radius * 2 + 1) * cell,
  );

  ctx.fillStyle = colorVar('--player', '#39ff88');
  ctx.fillRect(state.player.x * cell, state.player.y * cell, cell, cell);
}

// Single entry point for refreshing every on-screen panel after a state
// change (movement, item use, level build, etc).
function renderAll() {
  renderViewport();
  updateStats();
  updateHeatmap();
  updateCompass();
  updateBattery();
  updateRotationClass();
  renderInventory();
  renderLeaderboard();
  renderDevMap();
}

function showMessage(text, persist = false) {
  messageEl.textContent = text;
  messageEl.classList.add('show');
  if (messageTimeout) {
    clearTimeout(messageTimeout);
    messageTimeout = null;
  }
  if (!persist) {
    messageTimeout = setTimeout(hideMessage, MESSAGE_DURATION_MS);
  }
}

function hideMessage() {
  messageEl.textContent = '';
  messageEl.classList.remove('show');
}

let leaderboardCache = null;

function loadLeaderboard() {
  if (leaderboardCache) return leaderboardCache;
  try {
    leaderboardCache = JSON.parse(localStorage.getItem(LEADERBOARD_KEY)) || [];
  } catch {
    leaderboardCache = [];
  }
  return leaderboardCache;
}

function saveLeaderboardEntry(entry) {
  const board = loadLeaderboard();
  board.push(entry);
  board.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (a.moves !== b.moves) return a.moves - b.moves;
    return a.time - b.time;
  });
  board.splice(MAX_LEADERBOARD);
  leaderboardCache = board;
  store.set(LEADERBOARD_KEY, board);
}

function renderLeaderboard() {
  leaderboardEl.classList.toggle('show', settings.leaderboard);
  if (!settings.leaderboard) return;

  const board = loadLeaderboard();
  leaderboardListEl.innerHTML = '';

  if (board.length === 0) {
    const li = document.createElement('li');
    li.className = 'empty';
    li.textContent = 'No runs recorded yet';
    leaderboardListEl.appendChild(li);
    return;
  }

  board.forEach((entry) => {
    const li = document.createElement('li');
    li.textContent = `Level ${entry.level} - ${entry.score} pts - ${entry.moves} moves - ${entry.time}s`;
    leaderboardListEl.appendChild(li);
  });
}

// --- Achievements ---

// Returns the ids unlocked by this trigger.
function checkAchievements(trigger, result = {}) {
  const stats = loadAchievementStats();
  const newlyUnlocked = [];

  const unlock = (id) => {
    if (!stats.unlocked[id]) {
      stats.unlocked[id] = true;
      newlyUnlocked.push(id);
    }
  };

  if (trigger === 'portal') {
    stats.portalUses++;
    if (stats.portalUses >= PORTAL_MASTER_USES) unlock('portalMaster');
  }

  if (trigger === 'win') {
    unlock('firstWin');
    if (state.elapsed < SPEED_RUNNER_TIME) unlock('speedRunner');
    if (state.totalItems > 0 && state.itemsFound >= state.totalItems) unlock('collector');
    if (state.caughtThisLevel) unlock('survivor');
    if (state.visited.size / (state.cols * state.rows) >= EXPLORER_RATIO) unlock('explorer');
    if (state.level >= 5 && !run) unlock('levelFive');
    if (result.stars === 3) unlock('threeStars');
    if (result.daily && result.daily.streak >= STREAK_GOAL) unlock('streak');
  }

  saveAchievementStats(stats);

  if (newlyUnlocked.length) {
    const def = ACHIEVEMENTS[newlyUnlocked[newlyUnlocked.length - 1]];
    if (trigger !== 'win') showMessage(`🏆 Achievement: ${def.icon} ${def.label}`);
    renderAchievements();
  }
  return newlyUnlocked;
}

function renderAchievements() {
  const stats = loadAchievementStats();
  achievementsListEl.innerHTML = '';

  Object.entries(ACHIEVEMENTS).forEach(([id, def]) => {
    const li = document.createElement('li');
    if (stats.unlocked[id]) {
      li.className = 'unlocked';
      li.textContent = `${def.icon} ${def.label} - ${def.desc}`;
    } else {
      li.className = 'locked';
      li.textContent = '??? - Locked achievement';
    }
    achievementsListEl.appendChild(li);
  });
}

// --- Theme ---

function applyTheme() {
  document.documentElement.dataset.theme = settings.theme || 'led';
}

function applyReduceMotion() {
  document.body.classList.toggle('reduce-motion', !!settings.reduceMotion);
}

// --- Settings panel ---

function renderSettingsPanel() {
  settingsGridEl.innerHTML = '';
  SETTINGS_DEFS.forEach(({ id, label, desc, category }) => {
    const wrapper = document.createElement('label');
    wrapper.title = desc;

    const input = document.createElement('input');
    input.type = 'checkbox';
    input.id = `set-${id}`;
    input.checked = settings[id];
    input.disabled = !!run && RULE_KEYS.includes(id);
    input.addEventListener('change', () => {
      settings[id] = input.checked;
      saveSettings();
      applyReduceMotion();
      // Only features built into the maze need a new one; sound, trail and
      // display options apply on the spot without costing progress.
      if (category === 'Hazards' || ['gentle', 'keysAndDoors', 'portals'].includes(id)) rebuildLevel();
      else renderAll();
    });

    const span = document.createElement('span');
    span.textContent = label;

    wrapper.appendChild(input);
    wrapper.appendChild(span);
    settingsGridEl.appendChild(wrapper);
  });
}

// A fresh maze at the current level, for when a rule changed.
function rebuildLevel() {
  state.score = state.levelStartScore;
  buildLevel();
}

function toggleSettings() {
  if (!settingsPanelEl.classList.toggle('show')) gridEl.focus();
}

settingsBtn.addEventListener('click', toggleSettings);
document.body.classList.toggle('run-mode', !!run);
document.body.classList.toggle('gift-mode', !!(run && run.map));

renderSettingsPanel();

themeSelectEl.value = settings.theme || 'led';
themeSelectEl.addEventListener('change', () => {
  settings.theme = themeSelectEl.value;
  saveSettings();
  applyTheme();
});

// Preview size (kids mode): 3x3 vs 5x5 base fog-of-war window.
const previewSizeSelectEl = document.getElementById('previewSizeSelect');
previewSizeSelectEl.value = String(settings.previewSize === 2 ? 2 : 1);
previewSizeSelectEl.addEventListener('change', () => {
  settings.previewSize = parseInt(previewSizeSelectEl.value, 10) === 2 ? 2 : 1;
  saveSettings();
  lastRadius = -1; // size changed — force the grid path to rebuild too
  renderAll();
});

// Renderer: smooth canvas (default) or the classic grid fallback.
const rendererSelectEl = document.getElementById('rendererSelect');
rendererSelectEl.value = settings.renderer === 'grid' ? 'grid' : 'canvas';
rendererSelectEl.addEventListener('change', () => {
  settings.renderer = rendererSelectEl.value === 'grid' ? 'grid' : 'canvas';
  saveSettings();
  if (settings.renderer === 'grid') canvasTeardown();
  else canvasEnsure();
  renderAll();
});

// On-screen arrows (d-pad): auto-detect touch vs keyboard, or force show/hide.
const dpadSelectEl = document.getElementById('dpadSelect');

function isTouchDevice() {
  return 'ontouchstart' in window || navigator.maxTouchPoints > 0;
}

function applyDpadVisibility() {
  const mode = settings.dpad || 'auto';
  const show = mode === 'show' || (mode === 'auto' && isTouchDevice());
  dpadEl.style.display = show ? '' : 'none';
}

dpadSelectEl.value = settings.dpad || 'auto';
dpadSelectEl.addEventListener('change', () => {
  settings.dpad = dpadSelectEl.value;
  saveSettings();
  applyDpadVisibility();
});
applyDpadVisibility();

difficultySelectEl.value = settings.difficulty || 'normal';
difficultySelectEl.addEventListener('change', () => {
  settings.difficulty = difficultySelectEl.value;
  saveSettings();
  rebuildLevel();
});

// Jump straight to a specific level without resetting score - rebuilds the
// maze at that level using the current difficulty (or the custom maze size
// override below, if set).
function goToLevel() {
  let lvl = parseInt(levelInputEl.value, 10);
  if (!Number.isFinite(lvl)) lvl = state.level;
  lvl = Math.min(Math.max(lvl, MIN_LEVEL), MAX_LEVEL_JUMP);
  levelInputEl.value = lvl;
  state.level = lvl;
  buildLevel();
}

goToLevelBtn.addEventListener('click', goToLevel);
levelInputEl.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') { goToLevel(); gridEl.focus(); }
});

// Maze size override (in cells per side). 0 means "auto" - fall back to the
// difficulty's normal size formula. Applies to the current level immediately,
// regardless of which level is selected.
mazeSizeInputEl.value = settings.customSize || 0;
mazeSizeInputEl.addEventListener('change', () => {
  let size = parseInt(mazeSizeInputEl.value, 10);
  if (!Number.isFinite(size) || size <= 0) {
    size = 0;
  } else {
    size = Math.min(Math.max(size, MIN_CUSTOM_SIZE), MAX_CUSTOM_SIZE);
  }
  mazeSizeInputEl.value = size;
  settings.customSize = size;
  saveSettings();
  buildLevel();
});

applyTheme();
applyReduceMotion();

// Character colour swatches
(function initColorSwatches() {
  const container = document.getElementById('colorSwatches');
  if (!container) return;

  function applyPlayerColor(hex) {
    if (hex) {
      document.documentElement.style.setProperty('--player', hex);
      document.documentElement.style.setProperty('--player-glow', hex + '44');
    } else {
      document.documentElement.style.removeProperty('--player');
      document.documentElement.style.removeProperty('--player-glow');
    }
  }

  // Apply saved color on load
  if (settings.playerColor) applyPlayerColor(settings.playerColor);

  // Mark the active swatch
  function updateActiveSwatch() {
    container.querySelectorAll('.color-swatch').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.color === (settings.playerColor || ''));
    });
  }
  updateActiveSwatch();

  container.addEventListener('click', (e) => {
    const btn = e.target.closest('.color-swatch');
    if (!btn) return;
    const hex = btn.dataset.color;
    settings.playerColor = hex;
    saveSettings();
    applyPlayerColor(hex);
    updateActiveSwatch();
    renderAll();
  });
})();

// --- Achievements panel ---

achievementsBtn.addEventListener('click', () => {
  achievementsEl.classList.toggle('show');
  if (achievementsEl.classList.contains('show')) renderAchievements();
});

// --- Controls ---

useItemBtn.addEventListener('click', () => resolveItem('use'));
pickupItemBtn.addEventListener('click', () => resolveItem('pickup'));
discardItemBtn.addEventListener('click', () => resolveItem('discard'));

dpadEl.addEventListener('click', (e) => {
  const btn = e.target.closest('.dpad-btn');
  if (!btn) return;
  tryMove(btn.dataset.dir);
});

document.addEventListener('keydown', (e) => {
  // Never intercept typing, dropdowns, or keys meant for an open dialog
  if (isFormTarget(e.target)) return;
  if (document.querySelector('.feedback-overlay:not(.hidden), .style-overlay:not(.hidden)')) return;

  // Item prompt: 1=use, 2=pickup, 3=discard; arrow keys auto-leave
  if (state.pendingItem) {
    if (e.key === '1') { e.preventDefault(); resolveItem('use'); return; }
    if (e.key === '2') { e.preventDefault(); resolveItem('pickup'); return; }
    if (e.key === '3') { e.preventDefault(); resolveItem('discard'); return; }
  }

  if (state.won && run && run.map) return; // the gift's buttons handle their own keys

  // Win overlay keyboard nav: left/right moves focus, Ctrl+Enter = Next Level
  const overlay = document.getElementById('winOverlay');
  if (overlay && !overlay.classList.contains('hidden')) {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      const btns = [...overlay.querySelectorAll('button')];
      const cur = btns.indexOf(document.activeElement);
      const next = e.key === 'ArrowLeft'
        ? Math.max(0, cur <= 0 ? 0 : cur - 1)
        : Math.min(btns.length - 1, cur < 0 ? 0 : cur + 1);
      btns[next]?.focus();
      return;
    }
    if (e.ctrlKey && e.key === 'Enter') { e.preventDefault(); nextLevel(); return; }
    return;
  }

  // Global shortcuts
  const plain = !e.ctrlKey && !e.metaKey && !e.altKey;
  if (plain && e.shiftKey && e.key === 'R') { e.preventDefault(); restartLevel(); return; }
  if (plain && e.shiftKey && e.key === 'N') { e.preventDefault(); newGame(); return; }
  if (e.key === 'Escape') { e.preventDefault(); toggleSettings(); return; }

  // Inventory slot shortcuts: 1/2/3 (or Ctrl+1/2/3) = use, Ctrl+Alt+1/2/3 = drop
  if (e.ctrlKey && e.altKey && (e.key === '1' || e.key === '2' || e.key === '3')) {
    e.preventDefault();
    if (settings.inventory) dropInventoryItem(parseInt(e.key) - 1, false);
    return;
  }
  if ((plain || e.ctrlKey) && (e.key === '1' || e.key === '2' || e.key === '3')) {
    e.preventDefault();
    if (settings.inventory) useInventoryItem(parseInt(e.key) - 1);
    return;
  }

  if (!plain) return; // leave Ctrl+A, Alt+Left and friends to the browser
  const dir = DIRS[e.key];
  if (!dir) return;
  e.preventDefault();
  tryMove(dir);
});

newGameBtn.addEventListener('click', newGame);
restartBtn.addEventListener('click', restartLevel);
winRestartBtn.addEventListener('click', restartLevel);
document.getElementById('giftPictureBtn').addEventListener('click', () => {
  window.mazeGift.savePicture(run.gift.name, tr('The maze was me!'));
});
document.getElementById('giftReplayBtn').addEventListener('click', () => {
  document.getElementById('giftOverlay').classList.add('hidden');
  restartLevel();
  gridEl.focus();
});
nextLevelBtn.addEventListener('click', nextLevel);
if (run) nextLevelBtn.textContent = 'Play solo levels →';

onSwipe(gridEl, tryMove);

// The clock stops while the tab is in the background.
let hiddenAt = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) hiddenAt = Date.now();
  else if (hiddenAt && state.startTime) state.startTime += Date.now() - hiddenAt;
});

// --- Play style chooser (first visit, or from Settings) ---
// One tap picks a sensible bundle for the player's age and patience.
const PLAY_STYLES = {
  explorer: rulesWith(['gentle', 'breadcrumbs', 'compass', 'inventory'], { difficulty: 'easy', customSize: 0, previewSize: 2 }),
  classic: rulesWith(['breadcrumbs', 'inventory', 'portals'], { difficulty: 'normal', customSize: 0, previewSize: 1 }),
  daredevil: rulesWith(['inventory', 'keysAndDoors', 'portals', 'patrol'], { difficulty: 'hard', customSize: 0, previewSize: 1 }),
};
const styleOverlayEl = document.getElementById('styleOverlay');

function openStyleChooser() {
  styleOverlayEl.classList.remove('hidden');
  styleOverlayEl.querySelector('[data-style="classic"]').focus();
}

styleOverlayEl.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-style]');
  if (!btn) return;
  Object.assign(settings, PLAY_STYLES[btn.dataset.style]);
  saveSettings();
  window.track && window.track('play_style', { style: btn.dataset.style });
  styleOverlayEl.classList.add('hidden');
  renderSettingsPanel();
  difficultySelectEl.value = settings.difficulty;
  mazeSizeInputEl.value = settings.customSize;
  previewSizeSelectEl.value = String(settings.previewSize);
  rebuildLevel();
  gridEl.focus();
});
document.getElementById('playStyleBtn').addEventListener('click', openStyleChooser);

// ===========================================================================
// CANVAS RENDERER (smooth camera + directional character)
// Shares game scope: state, settings, effectiveRadius, isDoorWall, portalAt,
// keyOf, DIRECTIONS, colorVar. Routed in via renderViewport() when
// settings.renderer === 'canvas'. The classic grid path stays intact as a
// one-click fallback so this can never "break" the game.
// ===========================================================================
// Module-level theme color reader for the canvas renderer (the dev-map has
// its own local one; this one is shared).
function themeColor(name, fallback) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
}

const canvasState = {
  canvas: null, ctx: null, raf: null, running: false, dirty: true,
  cx: 0, cy: 0, facing: 'S', lean: 0, leanDir: 'S', movePulse: 1,
  prevX: 0, prevY: 0, particles: [], portalFlash: 0, last: 0, W: 0, H: 0,
};

function canvasEnsure() {
  if (canvasState.canvas && canvasState.canvas.isConnected) return;
  gridEl.classList.add('canvas-mode');
  gridEl.innerHTML = '';
  const cv = document.createElement('canvas');
  cv.id = 'mazeCanvas';
  gridEl.appendChild(cv);
  canvasState.canvas = cv;
  canvasState.ctx = cv.getContext('2d');
  canvasState.cx = state.player ? state.player.x : 0;
  canvasState.cy = state.player ? state.player.y : 0;
  canvasState.prevX = canvasState.cx;
  canvasState.prevY = canvasState.cy;
  lastRadius = -3;
  canvasResize();
}

function canvasTeardown() {
  canvasState.running = false;
  if (canvasState.raf) cancelAnimationFrame(canvasState.raf);
  canvasState.raf = null;
  canvasState.canvas = null;
  gridEl.classList.remove('canvas-mode');
  gridEl.innerHTML = '';
  lastRadius = -1;
}

function canvasResize() {
  const cv = canvasState.canvas;
  if (!cv) return;
  const rect = cv.getBoundingClientRect();
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  cv.width = Math.max(1, Math.round(rect.width * dpr));
  cv.height = Math.max(1, Math.round(rect.height * dpr));
  canvasState.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  canvasState.W = rect.width;
  canvasState.H = rect.height;
}
window.addEventListener('resize', () => { if (settings.renderer === 'canvas') canvasResize(); syncHeatmapHeight(); });

function startCanvasLoop() {
  if (canvasState.running) return;
  canvasState.running = true;
  canvasState.last = performance.now();
  const tick = (now) => {
    if (settings.renderer !== 'canvas') { canvasState.running = false; return; }
    const dt = Math.min(0.05, (now - canvasState.last) / 1000);
    canvasState.last = now;
    try { canvasDraw(dt); } catch (e) { /* never let a draw error freeze input */ }
    canvasState.raf = requestAnimationFrame(tick);
  };
  canvasState.raf = requestAnimationFrame(tick);
}

// Drawing primitives are shared via viewport-renderer.js (loaded before this script).
const cvRoundRect = window.vpRenderer.cvRoundRect;
const cvGlow      = window.vpRenderer.cvGlow;
const cvBar       = window.vpRenderer.cvBar;
const cvPortal    = window.vpRenderer.cvPortal;
const cvRover     = window.vpRenderer.cvRover;

function canvasBurst(cx, cy, col) {
  if (settings.reduceMotion) return;
  for (let i = 0; i < 14; i++) {
    const a = Math.random() * Math.PI * 2, s = 0.03 + Math.random() * 0.05;
    canvasState.particles.push({ x: cx, y: cy, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 1, col, r: 2 + Math.random() * 2 });
  }
}

function canvasDraw(dt) {
  const cs = canvasState, ctx = cs.ctx;
  if (!ctx || !state.player) return;
  const W = cs.W, H = cs.H;
  const reduce = settings.reduceMotion;

  if (state.player.x !== cs.prevX || state.player.y !== cs.prevY) {
    const dx = state.player.x - cs.prevX, dy = state.player.y - cs.prevY;
    if (Math.abs(dx) + Math.abs(dy) === 1) {
      cs.facing = dx === 1 ? 'E' : dx === -1 ? 'W' : dy === 1 ? 'S' : 'N';
      if (settings.smoothMove) { cs.leanDir = cs.facing; cs.lean = 1; cs.movePulse = 0; }
    } else {
      cs.cx = state.player.x; cs.cy = state.player.y; cs.portalFlash = 1;
      canvasBurst(state.player.x, state.player.y, themeColor('--portal', '#c264ff'));
    }
    cs.prevX = state.player.x; cs.prevY = state.player.y;
  }

  const reveal = state.flashActive;
  const radius = effectiveRadius();
  const cols = state.cols, rows = state.rows;

  let cxT, cyT, tile;
  if (reveal) {
    cxT = cols / 2 - 0.5; cyT = rows / 2 - 0.5;
    tile = Math.min(W / (cols + 1), H / (rows + 1));
  } else {
    cxT = state.player.x; cyT = state.player.y;
    tile = W / (radius * 2 + 1);
  }
  cs.smoothMove = settings.smoothMove; // keep in sync so cvRover reads it
  if (reduce) { cs.cx = cxT; cs.cy = cyT; }
  else {
    cs.cx += (cxT - cs.cx) * Math.min(1, dt * 9);
    cs.cy += (cyT - cs.cy) * Math.min(1, dt * 9);
    cs.portalFlash *= Math.pow(0.02, dt);
    if (settings.smoothMove) {
      cs.lean *= Math.pow(0.001, dt);
      if (cs.movePulse < 1) cs.movePulse = Math.min(1, cs.movePulse + dt / 0.18);
    }
  }

  const originX = W / 2 - (cs.cx + 0.5) * tile;
  const originY = H / 2 - (cs.cy + 0.5) * tile;
  const sx = (x) => originX + x * tile;
  const sy = (y) => originY + y * tile;

  const fog = (x, y) => {
    if (reveal) return 1;
    if (radius <= 0) return (x === state.player.x && y === state.player.y) ? 1 : 0;
    const d = Math.hypot(x - cs.cx, y - cs.cy);
    return Math.max(0, 1 - d / (radius + 0.7));
  };

  ctx.clearRect(0, 0, W, H);

  const pad = reveal ? Math.max(cols, rows) : radius + 2;
  const x0 = Math.max(0, Math.floor(cs.cx - pad)), x1 = Math.min(cols - 1, Math.ceil(cs.cx + pad));
  const y0 = Math.max(0, Math.floor(cs.cy - pad)), y1 = Math.min(rows - 1, Math.ceil(cs.cy + pad));

  const C_FLOOR = themeColor('--path', '#10243a');
  const C_VISIT = themeColor('--visited', '#1a5a3a');
  const C_WALL = themeColor('--wall-line', '#2c4a66');
  const C_ITEM = themeColor('--item', '#f4f7ff');
  const C_GOAL = themeColor('--goal', '#ffd23f');
  const C_HAZ = themeColor('--hazard', '#ff3b3b');
  const C_DOORL = themeColor('--door-locked', '#ff8c3b');
  const C_DOORO = themeColor('--door-open', '#4dd9ff');
  const C_PLAYER = themeColor('--player', '#39ff88');
  const breadcrumbs = settings.breadcrumbs || state.effects.breadcrumb > 0;
  const t = performance.now() / 1000;

  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const f = fog(x, y); if (f <= 0.02) continue;
    ctx.globalAlpha = f * (reveal ? 0.55 : 1);
    const visited = breadcrumbs && state.visited.has(keyOf(x, y));
    const secret = visited && run && run.map && run.map.lit.has(keyOf(x, y));
    ctx.fillStyle = secret ? window.mazeGift.LIT : visited ? C_VISIT : C_FLOOR;
    cvRoundRect(ctx, sx(x) + tile * 0.05, sy(y) + tile * 0.05, tile * 0.9, tile * 0.9, tile * 0.14);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  for (const k of state.items.keys()) {
    const [ix, iy] = k.split(',').map(Number);
    const f = fog(ix, iy); if (f <= 0.02) continue;
    const pulse = reduce ? 0.8 : 0.5 + 0.5 * Math.sin(t * 4 + ix + iy);
    cvGlow(ctx, sx(ix) + tile / 2, sy(iy) + tile / 2, tile * 0.15, C_ITEM, f * (0.45 + pulse * 0.55));
  }

  for (const [a, b] of state.portals) for (const p of [a, b]) {
    const f = fog(p.x, p.y); if (f <= 0.02) continue;
    cvPortal(ctx, sx(p.x) + tile / 2, sy(p.y) + tile / 2, tile * 0.34, f, t, reduce);
  }

  if (settings.patrol && state.hazard) {
    const f = fog(state.hazard.x, state.hazard.y);
    if (f > 0.02) {
      window.vpRenderer.cvHazard(ctx, sx(state.hazard.x) + tile / 2, sy(state.hazard.y) + tile / 2, tile, f, C_HAZ);
    }
  }

  const showExit = !reveal || !state.flashHideGoal;
  if (showExit) {
    const f = fog(state.goal.x, state.goal.y);
    if (f > 0.02) {
      const beat = reduce ? 1 : 0.6 + 0.4 * Math.sin(t * 3);
      cvGlow(ctx, sx(state.goal.x) + tile / 2, sy(state.goal.y) + tile / 2, tile * 0.3, C_GOAL, f * beat);
      ctx.globalAlpha = f; ctx.strokeStyle = C_GOAL; ctx.lineWidth = 2;
      ctx.strokeRect(sx(state.goal.x) + tile * 0.2, sy(state.goal.y) + tile * 0.2, tile * 0.6, tile * 0.6);
      ctx.globalAlpha = 1;
    }
  }

  const th = tile * 0.15;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const f = fog(x, y); if (f <= 0.04) continue;
    const cell = state.cells[y][x];
    ctx.save(); ctx.globalAlpha = f * (reveal ? 0.6 : 1);
    for (const dir of DIRECTIONS) {
      if (!cell[dir]) continue;
      let col = C_WALL, glow = false;
      if (settings.keysAndDoors && isDoorWall(x, y, dir)) { col = state.hasKey ? C_DOORO : C_DOORL; glow = true; }
      ctx.fillStyle = col;
      ctx.shadowColor = glow ? col : 'transparent';
      ctx.shadowBlur = glow ? tile * 0.3 : 0;
      cvBar(ctx, sx(x), sy(y), tile, th, dir, glow && state.hasKey);
    }
    ctx.restore();
  }
  ctx.globalAlpha = 1;

  if (!reduce) {
    for (const p of cs.particles) {
      ctx.globalAlpha = Math.max(0, p.life); ctx.fillStyle = p.col;
      ctx.beginPath(); ctx.arc(sx(p.x) + tile / 2, sy(p.y) + tile / 2, p.r, 0, 7); ctx.fill();
    }
    ctx.globalAlpha = 1;
    for (const p of cs.particles) { p.x += p.vx; p.y += p.vy; p.life -= dt * 1.8; }
    cs.particles = cs.particles.filter((p) => p.life > 0);
  }

  const pScreenX = reveal ? sx(state.player.x) + tile / 2 : W / 2;
  const pScreenY = reveal ? sy(state.player.y) + tile / 2 : H / 2;
  cvRoverSolo(ctx, pScreenX, pScreenY, tile, cs, t, C_PLAYER, reduce);
}

// cvRover in solo needs one extra feature: the key orbit when player holds a key.
// We wrap the shared cvRover to add that, then restore it.
const _sharedCvRover = cvRover;
function cvRoverSolo(ctx, cx, cy, tile, cs, t, col, reduce) {
  const s = tile * 0.33;
  // immunity shield ring (solo-only effect)
  if (state.effects.immunity > 0) {
    ctx.save(); ctx.strokeStyle = '#4dd9ff'; ctx.lineWidth = tile * 0.06;
    ctx.shadowColor = '#4dd9ff'; ctx.shadowBlur = tile * 0.4;
    ctx.beginPath(); ctx.arc(cx, cy, s * 1.35, 0, 7); ctx.stroke(); ctx.restore();
  }
  _sharedCvRover(ctx, cx, cy, tile, cs, t, col, reduce);
  // key orbit (solo-only feature)
  if (settings.keysAndDoors && state.hasKey) {
    const a = (reduce ? 0 : t * 2);
    ctx.save(); ctx.translate(cx + Math.cos(a) * s * 1.5, cy + Math.sin(a) * s * 1.5);
    ctx.shadowColor = '#ffe66d'; ctx.shadowBlur = tile * 0.3; ctx.fillStyle = '#ffe66d';
    ctx.beginPath(); ctx.arc(0, 0, s * 0.2, 0, 7); ctx.fill();
    ctx.fillRect(s * 0.1, -s * 0.05, s * 0.45, s * 0.1);
    ctx.restore();
  }
}

buildLevel();
if (run) {
  document.getElementById('subtitle').textContent = run.map
    ? `🎁 ${run.gift.from || 'Someone'} hid something for you. Follow the arrow, find the exit.`
    : run.kind === 'daily' ? `Daily maze · ${run.date} · everyone gets this one`
      : run.target.moves ? `Challenge: beat ${run.target.moves} moves in ${run.target.time}s` : 'Challenge maze';
} else if (isFirstVisit) {
  openStyleChooser();
}
