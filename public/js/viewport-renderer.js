/**
 * viewport-renderer.js — shared canvas drawing primitives.
 *
 * Shared by BOTH solo (game.js) and multiplayer (mp.js) so the visual style
 * is always identical. Solo uses the full state.cells grid; multiplayer uses
 * the server-sent fog-of-war tile array.
 *
 * Wall bitmask: N=1, E=2, S=4, W=8. Tile w=-1 means void (out of bounds).
 *
 * Exported API (window.vpRenderer):
 *   cvRoundRect(ctx, x, y, w, h, r)
 *   cvGlow(ctx, x, y, r, col, a)
 *   cvBar(ctx, X, Y, t, th, d, open)
 *   cvPortal(ctx, x, y, r, f, t, reduce)
 *   cvRover(ctx, cx, cy, tile, vs, t, col, reduce)
 *   readTheme(root)
 *   createViewportState()
 *   drawViewportCanvas(canvas, tiles, radius, vs, themeOverride)
 */

(function (root, factory) {
  if (typeof module !== 'undefined') module.exports = factory();
  else root.vpRenderer = factory();
})(typeof self !== 'undefined' ? self : this, function () {
'use strict';

const WALL_N = 1, WALL_E = 2, WALL_S = 4, WALL_W = 8;

// ---- Shared drawing primitives (identical to solo) ---------------------------

/** Rounded rectangle path helper. */
function cvRoundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Glowing dot. */
function cvGlow(ctx, x, y, r, col, a) {
  ctx.save();
  ctx.globalAlpha = a;
  ctx.shadowColor = col; ctx.shadowBlur = r * 1.6;
  ctx.fillStyle = col;
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
  ctx.restore();
  ctx.globalAlpha = 1;
}

/**
 * Draws one wall segment as a filled bar along the edge of a tile.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} X - Tile top-left x
 * @param {number} Y - Tile top-left y
 * @param {number} t - Tile size in px
 * @param {number} th - Wall thickness in px
 * @param {'N'|'E'|'S'|'W'} d - Which edge
 * @param {boolean} open - True for a door that is unlocked (draws stubs only)
 */
function cvBar(ctx, X, Y, t, th, d, open) {
  if (open) {
    const stub = t * 0.28;
    if (d === 'N') { ctx.fillRect(X, Y, stub, th); ctx.fillRect(X + t - stub, Y, stub, th); }
    if (d === 'S') { ctx.fillRect(X, Y + t - th, stub, th); ctx.fillRect(X + t - stub, Y + t - th, stub, th); }
    if (d === 'E') { ctx.fillRect(X + t - th, Y, th, stub); ctx.fillRect(X + t - th, Y + t - stub, th, stub); }
    if (d === 'W') { ctx.fillRect(X, Y, th, stub); ctx.fillRect(X, Y + t - stub, th, stub); }
    return;
  }
  const gap = Math.max(1, th * 0.2);
  if (d === 'N' || d === 'S') {
    const wy = d === 'N' ? Y : Y + t - th;
    const bx = X + th * 0.2, bw = t - th * 0.4;
    ctx.fillRect(bx, wy, bw, th);
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    const seg = bw / 3;
    for (let i = 1; i < 3; i++) ctx.fillRect(bx + seg * i - gap / 2, wy, gap, th);
    ctx.restore();
  } else {
    const wx = d === 'E' ? X + t - th : X;
    const by = Y + th * 0.2, bh = t - th * 0.4;
    ctx.fillRect(wx, by, th, bh);
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    const seg = bh / 3;
    for (let i = 1; i < 3; i++) ctx.fillRect(wx, by + seg * i - gap / 2, th, gap);
    ctx.restore();
  }
}

/** Animated spinning portal rings. */
function cvPortal(ctx, x, y, r, f, t, reduce) {
  ctx.save(); ctx.globalAlpha = f; ctx.translate(x, y);
  for (let i = 0; i < 3; i++) {
    if (!reduce) ctx.rotate(t * (1.4 + i * 0.6));
    ctx.strokeStyle = `rgba(194,100,255,${0.7 - i * 0.18})`;
    ctx.lineWidth = Math.max(2, r * 0.12);
    ctx.shadowColor = '#c264ff'; ctx.shadowBlur = r * 0.8;
    ctx.beginPath(); ctx.arc(0, 0, r * (0.5 + i * 0.22), 0.2, Math.PI * 1.6); ctx.stroke();
  }
  ctx.restore(); ctx.globalAlpha = 1;
}

/** Patrol hazard: a glowing diamond. */
function cvHazard(ctx, x, y, tile, f, col) {
  ctx.save(); ctx.globalAlpha = f; ctx.translate(x, y);
  ctx.rotate(Math.PI / 4); ctx.shadowColor = col; ctx.shadowBlur = tile * 0.5; ctx.fillStyle = col;
  const s = tile * 0.3; ctx.fillRect(-s / 2, -s / 2, s, s); ctx.restore();
}

/**
 * Draws the player rover character — identical shape to solo mode.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} cx - Center x in canvas pixels
 * @param {number} cy - Center y in canvas pixels
 * @param {number} tile - Tile size in px
 * @param {{facing:string, lean:number, leanDir:string}} vs - Viewport animation state
 * @param {number} t - Current time in seconds (for orbit animations)
 * @param {string} col - Player color hex
 * @param {boolean} reduce - Reduce motion flag
 */
function cvRover(ctx, cx, cy, tile, vs, t, col, reduce) {
  const anim = !reduce && (vs.smoothMove !== false); // smoothMove defaults to true if not set
  const s = tile * 0.33;
  const angle = { N: -Math.PI / 2, S: Math.PI / 2, E: 0, W: Math.PI }[vs.facing] || 0;
  const lean = anim ? vs.lean * tile * 0.12 : 0;
  const lx = { N: 0, S: 0, E: lean, W: -lean }[vs.leanDir] || 0;
  const ly = { N: -lean, S: lean, E: 0, W: 0 }[vs.leanDir] || 0;
  // Pop-in scale: 0.78 when movePulse=0, grows to 1.0 when movePulse=1
  const pScale = anim && vs.movePulse < 1 ? 0.78 + 0.22 * vs.movePulse : 1;
  ctx.save(); ctx.translate(cx + lx, cy + ly);
  if (pScale !== 1) ctx.scale(pScale, pScale);
  ctx.shadowColor = col; ctx.shadowBlur = tile * 0.5; ctx.fillStyle = col;
  const sq = anim ? 1 + vs.lean * 0.18 : 1;
  ctx.save(); ctx.rotate(angle); ctx.scale(sq, 2 - sq);
  cvRoundRect(ctx, -s, -s * 0.82, s * 2, s * 1.64, s * 0.5); ctx.fill(); ctx.restore();
  ctx.save(); ctx.rotate(angle); ctx.shadowBlur = tile * 0.3; ctx.fillStyle = '#eafff2';
  ctx.beginPath(); ctx.moveTo(s * 0.95, 0); ctx.lineTo(s * 0.35, -s * 0.5); ctx.lineTo(s * 0.35, s * 0.5); ctx.closePath(); ctx.fill(); ctx.restore();
  ctx.save(); ctx.rotate(angle); ctx.shadowBlur = 0; ctx.fillStyle = '#04130b';
  ctx.beginPath(); ctx.arc(s * 0.1, -s * 0.32, s * 0.17, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(s * 0.1,  s * 0.32, s * 0.17, 0, 7); ctx.fill(); ctx.restore();
  ctx.restore();
}

// ---- Theme helpers -----------------------------------------------------------

/**
 * Reads the CSS custom properties for the current theme.
 * @param {Element} root
 * @returns {object}
 */
function readTheme(root) {
  const g = (v, fb) => getComputedStyle(root).getPropertyValue(v).trim() || fb;
  return {
    path:     g('--path',      '#10243a'),
    wall:     g('--wall-line', '#2c4a66'),
    player:   g('--player',    '#39ff88'),
    goal:     g('--goal',      '#ffd23f'),
    item:     g('--item',      '#f4f7ff'),
    hazard:   g('--hazard',    '#ff3b3b'),
  };
}

// ---- Viewport state ----------------------------------------------------------

/**
 * Creates a fresh viewport animation state object.
 * Pass this to drawViewportCanvas so facing direction and lean persist
 * across frames.
 *  - Set .facing / .leanDir / .lean = 1 when the player moves.
 *  - Set .movePulse = 0 when a move is confirmed (pop-in effect, grows → 1).
 *  - Set .smoothMove = false to disable both effects.
 * @returns {{facing:string, lean:number, leanDir:string, movePulse:number, smoothMove:boolean}}
 */
function createViewportState() {
  return { facing: 'S', lean: 0, leanDir: 'S', movePulse: 1, smoothMove: true, scrollX: 0, scrollY: 0 };
}

// ---- Main draw function ------------------------------------------------------

/**
 * Renders a fog-of-war viewport tile array onto a canvas element.
 * The player is always at the center tile. Uses the same drawing primitives
 * as the solo renderer so the two modes look identical.
 *
 * @param {HTMLCanvasElement} canvas
 * @param {Array<{w:number,g:number,i:number,p:string[]}>} tiles - Flat row-major array
 * @param {number} radius - Viewport half-size (1 = 3×3, 2 = 5×5, …)
 * @param {{facing:string, lean:number, leanDir:string}} vs - Animation state from createViewportState()
 * @param {object} [themeOverride] - Pre-read theme; reads from :root if omitted
 * @param {number} [dt] - Frame delta in seconds for lean decay animation
 */
function drawViewportCanvas(canvas, tiles, radius, vs, themeOverride, dt) {
  const ctx = canvas.getContext('2d');
  const size = radius * 2 + 1;
  const tile = canvas.width / size;
  const theme = themeOverride || readTheme(document.documentElement);
  const t = performance.now() / 1000;
  const reduce = !!vs.reduceMotion;

  if (reduce) { vs.scrollX = 0; vs.scrollY = 0; }
  // Advance movement animations each frame
  if (dt && !reduce && vs.smoothMove !== false) {
    if (vs.lean > 0.01) vs.lean *= Math.pow(0.001, dt);
    else vs.lean = 0;
    if (vs.movePulse < 1) vs.movePulse = Math.min(1, vs.movePulse + dt / 0.18);
    const scrollSpeed = Math.min(1, dt * 9);
    vs.scrollX *= (1 - scrollSpeed);
    vs.scrollY *= (1 - scrollSpeed);
    if (Math.abs(vs.scrollX) < 0.005) vs.scrollX = 0;
    if (Math.abs(vs.scrollY) < 0.005) vs.scrollY = 0;
  }

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const ofsX = (vs.scrollX || 0) * tile;
  const ofsY = (vs.scrollY || 0) * tile;
  const sx = (vx) => vx * tile + ofsX;
  const sy = (vy) => vy * tile + ofsY;
  const fogAlpha = (vx, vy) => {
    const dx = vx - radius, dy = vy - radius;
    return Math.max(0, 1 - Math.sqrt(dx * dx + dy * dy) / (radius + 0.7));
  };

  const C_FLOOR  = theme.path;
  const C_WALL   = theme.wall;
  const C_ITEM   = theme.item;
  const C_GOAL   = theme.goal;
  const C_PLAYER = theme.player;

  // ---- Floor tiles ----
  for (let vy = 0; vy < size; vy++) {
    for (let vx = 0; vx < size; vx++) {
      const tile_ = tiles[vy * size + vx];
      if (!tile_ || tile_.w === -1) continue;
      const f = fogAlpha(vx, vy); if (f <= 0.02) continue;
      ctx.globalAlpha = f;
      ctx.fillStyle = C_FLOOR;
      cvRoundRect(ctx, sx(vx) + tile * 0.05, sy(vy) + tile * 0.05, tile * 0.9, tile * 0.9, tile * 0.14);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;

  // ---- Item glows ----
  for (let vy = 0; vy < size; vy++) {
    for (let vx = 0; vx < size; vx++) {
      const tile_ = tiles[vy * size + vx];
      if (!tile_ || !tile_.i) continue;
      const f = fogAlpha(vx, vy); if (f <= 0.02) continue;
      const pulse = 0.5 + 0.5 * Math.sin(t * 4 + vx + vy);
      cvGlow(ctx, sx(vx) + tile / 2, sy(vy) + tile / 2, tile * 0.15, C_ITEM, f * (0.45 + pulse * 0.55));
    }
  }

  // ---- Portals and patrol ----
  for (let vy = 0; vy < size; vy++) {
    for (let vx = 0; vx < size; vx++) {
      const tile_ = tiles[vy * size + vx];
      if (!tile_ || !(tile_.o || tile_.h)) continue;
      const f = fogAlpha(vx, vy); if (f <= 0.02) continue;
      const mx = sx(vx) + tile / 2, my = sy(vy) + tile / 2;
      if (tile_.o) cvPortal(ctx, mx, my, tile * 0.34, f, t, reduce);
      if (tile_.h) cvHazard(ctx, mx, my, tile, f, theme.hazard);
    }
  }

  // ---- Goal ----
  for (let vy = 0; vy < size; vy++) {
    for (let vx = 0; vx < size; vx++) {
      const tile_ = tiles[vy * size + vx];
      if (!tile_ || !tile_.g) continue;
      const f = fogAlpha(vx, vy); if (f <= 0.02) continue;
      const beat = 0.6 + 0.4 * Math.sin(t * 3);
      cvGlow(ctx, sx(vx) + tile / 2, sy(vy) + tile / 2, tile * 0.3, C_GOAL, f * beat);
      ctx.globalAlpha = f; ctx.strokeStyle = C_GOAL; ctx.lineWidth = 2;
      ctx.strokeRect(sx(vx) + tile * 0.2, sy(vy) + tile * 0.2, tile * 0.6, tile * 0.6);
      ctx.globalAlpha = 1;
    }
  }

  // ---- Walls (filled bars, identical to solo cvBar calls) ----
  const th = tile * 0.15;
  const DIRS = [
    { bit: WALL_N, dir: 'N' },
    { bit: WALL_E, dir: 'E' },
    { bit: WALL_S, dir: 'S' },
    { bit: WALL_W, dir: 'W' },
  ];
  for (let vy = 0; vy < size; vy++) {
    for (let vx = 0; vx < size; vx++) {
      const tile_ = tiles[vy * size + vx];
      if (!tile_ || tile_.w === -1) continue;
      const f = fogAlpha(vx, vy); if (f <= 0.04) continue;
      ctx.save(); ctx.globalAlpha = f; ctx.fillStyle = C_WALL;
      ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0;
      for (const { bit, dir } of DIRS) {
        if (tile_.w & bit) cvBar(ctx, sx(vx), sy(vy), tile, th, dir, false);
      }
      ctx.restore();
    }
  }
  ctx.globalAlpha = 1;

  // ---- Other players — small colored dot in corner ----
  for (let vy = 0; vy < size; vy++) {
    for (let vx = 0; vx < size; vx++) {
      const tile_ = tiles[vy * size + vx];
      const isCenter = vx === radius && vy === radius;
      if (!tile_ || isCenter || !tile_.p || !tile_.p.length) continue;
      const f = fogAlpha(vx, vy); if (f <= 0.02) continue;
      const dotR = tile * 0.16;
      ctx.save(); ctx.globalAlpha = f;
      cvGlow(ctx, sx(vx) + tile - dotR - 3, sy(vy) + dotR + 3, dotR, tile_.p[0], f);
      ctx.restore();
    }
  }

  // ---- Player rover at center ----
  const cx = radius * tile + tile / 2;
  const cy = radius * tile + tile / 2;
  cvRover(ctx, cx, cy, tile, vs, t, C_PLAYER, reduce);
}

  return { cvRoundRect, cvGlow, cvBar, cvPortal, cvHazard, cvRover, readTheme, createViewportState, drawViewportCanvas };
}); // end IIFE factory
