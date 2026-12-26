// LED Matrix Maze — shared maze engine.
// Pure logic, zero DOM/network code, so the exact same module runs:
//   - on the Node server (authoritative state for multiplayer), and
//   - in the browser (single-player, or client-side prediction later).
// Wall encoding for wire payloads: bitmask N=1, E=2, S=4, W=8. A tile value
// of -1 means "outside the maze" (void). This same encoding is the natural
// format for a future ESP32 port (one byte per cell).

(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MazeEngine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const DELTA = {
    N: { dx: 0, dy: -1 },
    S: { dx: 0, dy: 1 },
    E: { dx: 1, dy: 0 },
    W: { dx: -1, dy: 0 },
  };
  const OPPOSITE = { N: 'S', S: 'N', E: 'W', W: 'E' };
  const DIRECTIONS = ['N', 'E', 'S', 'W'];
  const WALL_BITS = { N: 1, E: 2, S: 4, W: 8 };

  /** @param {number} x @param {number} y @returns {string} */
  const keyOf = (x, y) => `${x},${y}`;

  /** @param {string} key @returns {{x:number, y:number}} */
  const coordsOf = (key) => {
    const [x, y] = key.split(',').map(Number);
    return { x, y };
  };

  /**
   * Fisher-Yates in-place shuffle.
   * @template T
   * @param {T[]} arr
   * @param {function():number} [rng]
   * @returns {T[]}
   */
  function shuffle(arr, rng = Math.random) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  /**
   * Mulberry32 — tiny seedable PRNG. Seeded mazes let every device in a
   * multiplayer round (or a hardware client) regenerate the identical maze
   * from a 32-bit seed instead of shipping the full grid.
   * @param {number} seed - 32-bit unsigned integer
   * @returns {function():number} RNG that returns [0, 1)
   */
  function makeRng(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /**
   * Generates a perfect maze using iterative randomised DFS.
   * Every cell is reachable from every other cell (no isolated regions).
   * @param {number} cols - Grid width in cells
   * @param {number} rows - Grid height in cells
   * @param {function():number} [rng] - Seeded RNG (default: Math.random)
   * @returns {Array<Array<{N:boolean,E:boolean,S:boolean,W:boolean,visited:boolean}>>}
   */
  function generateMazeCells(cols, rows, rng = Math.random) {
    const cells = [];
    for (let y = 0; y < rows; y++) {
      const row = [];
      for (let x = 0; x < cols; x++) row.push({ N: true, E: true, S: true, W: true, visited: false });
      cells.push(row);
    }
    const stack = [{ x: 0, y: 0 }];
    cells[0][0].visited = true;
    while (stack.length) {
      const cur = stack[stack.length - 1];
      const dirs = [];
      if (cur.y > 0 && !cells[cur.y - 1][cur.x].visited) dirs.push('N');
      if (cur.x < cols - 1 && !cells[cur.y][cur.x + 1].visited) dirs.push('E');
      if (cur.y < rows - 1 && !cells[cur.y + 1][cur.x].visited) dirs.push('S');
      if (cur.x > 0 && !cells[cur.y][cur.x - 1].visited) dirs.push('W');
      if (!dirs.length) { stack.pop(); continue; }
      const dir = dirs[Math.floor(rng() * dirs.length)];
      let nx = cur.x, ny = cur.y;
      if (dir === 'N') { cells[cur.y][cur.x].N = false; ny--; cells[ny][nx].S = false; }
      if (dir === 'S') { cells[cur.y][cur.x].S = false; ny++; cells[ny][nx].N = false; }
      if (dir === 'E') { cells[cur.y][cur.x].E = false; nx++; cells[ny][nx].W = false; }
      if (dir === 'W') { cells[cur.y][cur.x].W = false; nx--; cells[ny][nx].E = false; }
      cells[ny][nx].visited = true;
      stack.push({ x: nx, y: ny });
    }
    return cells;
  }

  /**
   * Adds loops to a perfect maze by removing walls at dead ends, creating
   * decoy routes and alternative paths.
   * @param {Array} cells - Cell array from generateMazeCells
   * @param {number} cols
   * @param {number} rows
   * @param {number} chance - Probability [0..1] that each dead end is opened
   * @param {function():number} [rng]
   */
  function braidMaze(cells, cols, rows, chance, rng = Math.random) {
    if (chance <= 0) return;
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const cell = cells[y][x];
        if (DIRECTIONS.filter((d) => cell[d]).length !== 3) continue;
        if (rng() > chance) continue;
        const candidates = DIRECTIONS.filter((dir) => {
          if (!cell[dir]) return false;
          const { dx, dy } = DELTA[dir];
          const nx = x + dx, ny = y + dy;
          return nx >= 0 && nx < cols && ny >= 0 && ny < rows;
        });
        if (!candidates.length) continue;
        const dir = candidates[Math.floor(rng() * candidates.length)];
        const { dx, dy } = DELTA[dir];
        cell[dir] = false;
        cells[y + dy][x + dx][OPPOSITE[dir]] = false;
      }
    }
  }

  /**
   * BFS from a start cell; returns a Map of cell key → step distance.
   * @param {Array} cells
   * @param {number} cols
   * @param {number} rows
   * @param {number} startX
   * @param {number} startY
   * @returns {Map<string, number>}
   */
  function bfsDistances(cells, cols, rows, startX, startY) {
    const dist = new Map([[keyOf(startX, startY), 0]]);
    const queue = [[startX, startY]];
    let head = 0;
    while (head < queue.length) {
      const [x, y] = queue[head++];
      const d = dist.get(keyOf(x, y));
      for (const dir of DIRECTIONS) {
        if (cells[y][x][dir]) continue;
        const { dx, dy } = DELTA[dir];
        const k = keyOf(x + dx, y + dy);
        if (!dist.has(k)) { dist.set(k, d + 1); queue.push([x + dx, y + dy]); }
      }
    }
    return dist;
  }

  /**
   * Places the goal at a cell that is at least (cols+rows)/2 path-steps from
   * the start, chosen by BFS rather than straight-line distance.
   * @param {Array} cells
   * @param {number} cols
   * @param {number} rows
   * @param {function():number} [rng]
   * @returns {{x:number, y:number}}
   */
  function placeGoal(cells, cols, rows, rng = Math.random) {
    const dist = bfsDistances(cells, cols, rows, 0, 0);
    const minDist = Math.max(3, Math.floor((cols + rows) / 2));
    const candidates = [];
    for (const [k, d] of dist) {
      if (d >= minDist) candidates.push(coordsOf(k));
    }
    if (!candidates.length) candidates.push({ x: cols - 1, y: rows - 1 });
    return shuffle(candidates, rng)[0];
  }

  /**
   * Calculates how many items to scatter in a maze.
   * @param {number} cols
   * @param {number} rows
   * @param {number} [playerCount]
   * @returns {number}
   */
  function calculateTotalItems(cols, rows, playerCount = 1) {
    return Math.floor((cols * rows) / 15) + playerCount * 2;
  }

  /**
   * Randomly places items on the maze, avoiding occupied cells.
   * @param {number} cols
   * @param {number} rows
   * @param {number} count - Number of items to place
   * @param {Set<string>} occupied - Cell keys already taken (goal, spawn, etc.)
   * @param {string[]} pool - Item type strings to draw from
   * @param {function():number} [rng]
   * @returns {Map<string, string>} cell key → item type
   */
  function placeItems(cols, rows, count, occupied, pool, rng = Math.random) {
    const items = new Map();
    const candidates = [];
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const k = keyOf(x, y);
        if (!occupied.has(k)) candidates.push({ x, y });
      }
    }
    shuffle(candidates, rng);
    for (let i = 0; i < count && i < candidates.length; i++) {
      const p = candidates[i];
      const k = keyOf(p.x, p.y);
      items.set(k, pool[Math.floor(rng() * pool.length)]);
      occupied.add(k);
    }
    return items;
  }

  /**
   * Returns the wall bitmask for a single cell (N=1, E=2, S=4, W=8).
   * @param {{N:boolean,E:boolean,S:boolean,W:boolean}} cell
   * @returns {number}
   */
  function wallMask(cell) {
    let m = 0;
    for (const dir of DIRECTIONS) if (cell[dir]) m |= WALL_BITS[dir];
    return m;
  }

  /**
   * Packs the full maze into a flat row-major array of wall bitmasks.
   * The spectator payload and the byte-for-byte format for an LED matrix board.
   * @param {Array} cells
   * @param {number} cols
   * @param {number} rows
   * @returns {number[]}
   */
  function packWalls(cells, cols, rows) {
    const out = new Array(cols * rows);
    for (let y = 0; y < rows; y++)
      for (let x = 0; x < cols; x++) out[y * cols + x] = wallMask(cells[y][x]);
    return out;
  }

  /**
   * Returns true if moving from (x, y) in direction dir is blocked by a wall
   * or the grid boundary.
   * @param {Array} cells
   * @param {number} cols
   * @param {number} rows
   * @param {number} x
   * @param {number} y
   * @param {string} dir - 'N'|'E'|'S'|'W'
   * @returns {boolean}
   */
  function isBlocked(cells, cols, rows, x, y, dir) {
    const { dx, dy } = DELTA[dir];
    const nx = x + dx, ny = y + dy;
    if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) return true;
    return !!cells[y][x][dir];
  }

  return {
    DELTA, OPPOSITE, DIRECTIONS, WALL_BITS,
    keyOf, coordsOf, shuffle, makeRng,
    generateMazeCells, braidMaze, bfsDistances, placeGoal,
    calculateTotalItems, placeItems, packWalls, wallMask, isBlocked,
  };
});
