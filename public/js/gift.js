// Secret gift mazes: a maze whose hidden shape spells a name.
// The gift lives after the # of its link, which browsers never send to a
// server, so only the person holding the link can read the message.
(function () {
  'use strict';

  const MAX = { name: 10, message: 200, from: 30 };
  const LIT = '#ff7ad9';

  // 5x7 LED font: five columns per glyph, two hex digits each, top row = lowest bit.
  const FONT = {
    A: '7E1111117E', B: '7F49494936', C: '3E41414122', D: '7F4141221C', E: '7F49494941', F: '7F09090901',
    G: '3E4149497A', H: '7F0808087F', I: '00417F4100', J: '2040413F01', K: '7F08142241', L: '7F40404040',
    M: '7F020C027F', N: '7F0408107F', O: '3E4141413E', P: '7F09090906', Q: '3E4151215E', R: '7F09192946',
    S: '4649494931', T: '01017F0101', U: '3F4040403F', V: '1F2040201F', W: '3F4038403F', X: '6314081463',
    Y: '0708700807', Z: '6151494543', 0: '3E5149453E', 1: '00427F4000', 2: '4261514946', 3: '2141454B31',
    4: '1814127F10', 5: '2745454539', 6: '3C4A494930', 7: '0171090503', 8: '3649494936', 9: '064949291E',
    '!': '00005F0000', '?': '0201510906', '&': '3649552250', '-': '0808080808', '♥': '0C1E3C1E0C', ' ': '0000000000',
  };

  /** Uppercase, accents dropped (Ștefan → STEFAN), hearts unified, unknown signs removed. */
  function toLetters(text) {
    const plain = String(text || '').replace(/❤️?|💖|💕/gu, '♥').normalize('NFD').toUpperCase();
    return [...plain].filter((c) => Object.hasOwn(FONT, c)).join('').replace(/ +/g, ' ').trim().slice(0, MAX.name);
  }

  /** Grid size plus a map of "x,y" → letter index for every tile that glows. */
  function layout(name) {
    const lit = new Map();
    [...name].forEach((c, i) => {
      for (let col = 0; col < 5; col++) {
        const bits = parseInt(FONT[c].slice(col * 2, col * 2 + 2), 16);
        for (let row = 0; row < 7; row++) if (bits & (1 << row)) lit.set(`${i * 6 + col + 1},${row + 1}`, i);
      }
    });
    return { cols: name.length * 6 + 1, rows: 9, lit, letters: name.length };
  }

  function clean(gift) {
    const text = (v, max) => String(v || '').trim().slice(0, max);
    return { name: toLetters(gift.name), message: text(gift.message, MAX.message), from: text(gift.from, MAX.from) };
  }

  function encode(gift) {
    const { name, message, from } = clean(gift);
    const bytes = new TextEncoder().encode(JSON.stringify([name, message, from]));
    return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  /** Links can be truncated or tampered with: anything unreadable is just null. */
  function decode(code) {
    try {
      const raw = atob(code.replace(/-/g, '+').replace(/_/g, '/'));
      const [name, message, from] = JSON.parse(new TextDecoder().decode(Uint8Array.from(raw, (c) => c.charCodeAt(0))));
      const gift = clean({ name, message, from });
      return gift.name ? gift : null;
    } catch { return null; }
  }

  function fit(canvas) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const { width, height } = canvas.getBoundingClientRect();
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, W: width, H: height };
  }

  // One frame. `on(i)` is how lit letter i is (0-1); `cells` adds the maze walls.
  function draw({ ctx, W, H }, map, { tile, cx, cy, on, cells }) {
    ctx.clearRect(0, 0, W, H);
    const px = (x) => W / 2 + (x - cx) * tile, py = (y) => H / 2 + (y - cy) * tile;
    for (let y = 0; y < map.rows; y++) for (let x = 0; x < map.cols; x++) {
      const i = map.lit.get(`${x},${y}`);
      const glow = i === undefined ? 0 : on(i);
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#10243a';
      ctx.fillRect(px(x) + tile * 0.08, py(y) + tile * 0.08, tile * 0.84, tile * 0.84);
      if (glow > 0) {
        ctx.globalAlpha = glow;
        ctx.fillStyle = ctx.shadowColor = LIT;
        ctx.shadowBlur = tile * 0.9;
        ctx.fillRect(px(x) + tile * 0.08, py(y) + tile * 0.08, tile * 0.84, tile * 0.84);
        ctx.shadowBlur = 0;
      }
    }
    if (!cells) return;
    ctx.globalAlpha = 0.7;
    ctx.strokeStyle = '#2c6a8a';
    ctx.lineWidth = Math.max(1, tile * 0.1);
    ctx.beginPath();
    cells.forEach((row, y) => row.forEach((cell, x) => {
      if (cell.N) { ctx.moveTo(px(x), py(y)); ctx.lineTo(px(x + 1), py(y)); }
      if (cell.W) { ctx.moveTo(px(x), py(y)); ctx.lineTo(px(x), py(y + 1)); }
      if (cell.E) { ctx.moveTo(px(x + 1), py(y)); ctx.lineTo(px(x + 1), py(y + 1)); }
      if (cell.S) { ctx.moveTo(px(x), py(y + 1)); ctx.lineTo(px(x + 1), py(y + 1)); }
    }));
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  const fullView = (view, map) => ({ tile: Math.min(view.W / (map.cols + 1), view.H / (map.rows + 1), 26), cx: map.cols / 2, cy: map.rows / 2 });

  function preview(canvas, name) {
    const view = fit(canvas), map = layout(name);
    draw(view, map, { ...fullView(view, map), on: () => 1 });
  }

  const ZOOM_S = 1.8, LETTER_S = 0.35;

  /** Pull back from the exit, then switch the letters on one by one. */
  function reveal(canvas, map, cells, from, { reduceMotion, onLetter, onDone }) {
    const view = fit(canvas), end = fullView(view, map);
    if (reduceMotion) {
      draw(view, map, { ...end, on: () => 1, cells });
      onDone();
      return;
    }
    const t0 = performance.now();
    let sounded = 0, finished = false;
    const frame = (now) => {
      if (!canvas.isConnected || !canvas.offsetParent && !canvas.getClientRects().length) return;
      const t = Math.max(0, now - t0) / 1000;
      const k = Math.min(1, t / ZOOM_S), ease = k * k * (3 - 2 * k);
      const mix = (a, b) => a + (b - a) * ease;
      const on = (i) => Math.min(1, Math.max(0, (t - ZOOM_S - i * LETTER_S) / 0.3)) * (0.85 + 0.15 * Math.sin(t * 3 + i));
      draw(view, map, { tile: Math.exp(mix(Math.log(view.W / 5), Math.log(end.tile))), cx: mix(from.x + 0.5, end.cx), cy: mix(from.y + 0.5, end.cy), on, cells });
      while (sounded < map.letters && t > ZOOM_S + sounded * LETTER_S) onLetter(sounded++);
      if (!finished && t > ZOOM_S + map.letters * LETTER_S + 0.4) { finished = true; onDone(); }
      if (finished) confetti(view, t - ZOOM_S - map.letters * LETTER_S - 0.4);
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }

  function confetti({ ctx, W, H }, t) {
    const colors = ['#39ff88', '#ffd23f', '#66e0ff', LIT, '#c264ff'];
    for (let i = 0; i < 70; i++) {
      const r = (n) => { const v = Math.sin(i * n) * 43758.5; return v - Math.floor(v); };
      const y = t * (60 + 90 * r(12.9)) - r(78.2) * H * 0.6;
      if (y > H) continue;
      ctx.fillStyle = colors[i % colors.length];
      ctx.fillRect(r(39.4) * W + Math.sin(t * 2 + i) * 12, y, 6, 9 * Math.abs(Math.cos(t * 4 + i)) + 1);
    }
  }

  window.mazeGift = { MAX, LIT, toLetters, layout, encode, decode, preview, reveal };
})();
