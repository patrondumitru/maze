// LED Matrix Maze — spectator ("big screen") client.
// Receives the FULL maze (packed wall bitmasks) once per round, then small
// player/item deltas after every move. The exit is rendered here on purpose:
// the audience sees everything, the racers see only their windows — that
// asymmetry is the show.

'use strict';

(() => {
  const $ = (id) => document.getElementById(id);
  const canvas = $('board');
  const ctx = canvas.getContext('2d');
  const WALL = { N: 1, E: 2, S: 4, W: 8 };

  let ws = null;
  let state = null;   // { cols, rows, walls, goal, items:Set, players:[] }
  let history = [];

  function connect() {
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    ws = new WebSocket(`${proto}://${location.host}/ws`);
    ws.addEventListener('message', (e) => {
      let msg;
      try { msg = JSON.parse(e.data); } catch { return; }
      handle(msg);
    });
    ws.addEventListener('close', () => {
      $('roundTag').textContent = 'Disconnected — refresh to reconnect';
    });
  }
  const sendMsg = (m) => ws && ws.readyState === WebSocket.OPEN && ws.send(JSON.stringify(m));

  function handle(msg) {
    switch (msg.t) {
      case 'error':
        $('roundTag').textContent = msg.text;
        break;
      case 'joined':
        $('joinBox').querySelector('p').style.display = 'none';
        $('specRoomCode').style.display = 'block';
        $('specRoomCode').textContent = msg.code;
        $('roundTag').textContent = 'Waiting for the race to start';
        break;
      case 'spectate':
        state = {
          cols: msg.cols, rows: msg.rows, walls: msg.walls,
          goal: msg.goal, items: new Set(msg.items), players: msg.players,
          portals: msg.portals, hazard: msg.hazard,
        };
        $('roundTag').textContent = msg.racing ? `Round ${msg.round} — live` : `Round ${msg.round} — finished`;
        draw();
        renderLeaderboard();
        break;
      case 'spec_update':
        if (!state) return;
        state.players = msg.players;
        state.items = new Set(msg.items);
        state.hazard = msg.hazard;
        draw();
        renderLeaderboard();
        break;
      case 'lobby':
        if (!state) renderLobbyOnly(msg.players);
        break;
      case 'event':
        addFeed(msg.text, msg.color);
        break;
      case 'over': {
        const pane = $('boardPane');
        pane.style.setProperty('--winner-color', msg.winnerColor);
        pane.classList.remove('winner-flash');
        void pane.offsetWidth;
        pane.classList.add('winner-flash');
        $('roundTag').textContent = `${msg.winnerName} wins!`;
        history.unshift(`🏁 ${msg.winnerName} — ${msg.standings.find((s) => s.winner)?.moves ?? '?'} moves`);
        history = history.slice(0, 6);
        $('historyEl').innerHTML = '';
        history.forEach((h) => {
          const div = document.createElement('div');
          div.textContent = h;
          $('historyEl').appendChild(div);
        });
        renderStandings(msg.standings);
        break;
      }
    }
  }

  // ---- Canvas rendering -------------------------------------------------------
  function cssVar(name, fallback) {
    return getComputedStyle(document.body).getPropertyValue(name).trim() || fallback;
  }

  function draw() {
    if (!state) return;
    const { cols, rows, walls, goal, items, players } = state;
    const w = canvas.width, h = canvas.height;
    const cell = Math.min(w / cols, h / rows);

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = cssVar('--wall', '#02040a');
    ctx.fillRect(0, 0, w, h);

    // Floor
    ctx.fillStyle = cssVar('--path', '#10243a');
    for (let y = 0; y < rows; y++)
      for (let x = 0; x < cols; x++)
        ctx.fillRect(x * cell + 1, y * cell + 1, cell - 2, cell - 2);

    // Walls
    ctx.strokeStyle = cssVar('--wall-line', '#2c4a66');
    ctx.lineWidth = Math.max(2, cell * 0.08);
    ctx.beginPath();
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const m = walls[y * cols + x];
        const px = x * cell, py = y * cell;
        if (m & WALL.N) { ctx.moveTo(px, py); ctx.lineTo(px + cell, py); }
        if (m & WALL.W) { ctx.moveTo(px, py); ctx.lineTo(px, py + cell); }
        if (m & WALL.E) { ctx.moveTo(px + cell, py); ctx.lineTo(px + cell, py + cell); }
        if (m & WALL.S) { ctx.moveTo(px, py + cell); ctx.lineTo(px + cell, py + cell); }
      }
    }
    ctx.stroke();

    // Exit — golden glow block
    const g = cssVar('--goal', '#ffd23f');
    ctx.save();
    ctx.shadowColor = g;
    ctx.shadowBlur = cell * 0.8;
    ctx.fillStyle = g;
    ctx.fillRect(goal.x * cell + cell * 0.15, goal.y * cell + cell * 0.15, cell * 0.7, cell * 0.7);
    ctx.restore();

    // Items — small white LEDs
    ctx.save();
    ctx.fillStyle = cssVar('--item', '#f4f7ff');
    ctx.shadowColor = ctx.fillStyle;
    ctx.shadowBlur = cell * 0.4;
    for (const k of items) {
      const [x, y] = k.split(',').map(Number);
      ctx.beginPath();
      ctx.arc(x * cell + cell / 2, y * cell + cell / 2, cell * 0.14, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    ctx.save();
    ctx.strokeStyle = cssVar('--portal', '#c264ff');
    ctx.lineWidth = cell * 0.1;
    for (const p of state.portals.flat()) {
      ctx.beginPath();
      ctx.arc(p.x * cell + cell / 2, p.y * cell + cell / 2, cell * 0.28, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (state.hazard) {
      ctx.fillStyle = cssVar('--hazard', '#ff3b3b');
      ctx.fillRect((state.hazard.x + 0.25) * cell, (state.hazard.y + 0.25) * cell, cell * 0.5, cell * 0.5);
    }
    ctx.restore();

    // Players — big glowing dots, stacked players fan out slightly
    const byTile = new Map();
    for (const p of players) {
      const k = `${p.x},${p.y}`;
      if (!byTile.has(k)) byTile.set(k, []);
      byTile.get(k).push(p);
    }
    for (const [k, group] of byTile) {
      const [x, y] = k.split(',').map(Number);
      group.forEach((p, i) => {
        const offset = group.length > 1 ? (i - (group.length - 1) / 2) * cell * 0.22 : 0;
        ctx.save();
        ctx.shadowColor = p.color;
        ctx.shadowBlur = cell * 0.7;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(x * cell + cell / 2 + offset, y * cell + cell / 2, cell * 0.26, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });
    }
  }

  // ---- Sidebar -----------------------------------------------------------------
  function renderLeaderboard() {
    if (!state) return;
    const sorted = [...state.players].sort((a, b) => (b.score - a.score) || (a.moves - b.moves));
    renderLb(sorted.map((p) => ({
      name: p.name, color: p.color, score: p.score, moves: p.moves, finished: p.finished,
    })));
  }
  function renderStandings(standings) {
    renderLb(standings.map((s) => ({ ...s, finished: s.winner })));
  }
  function renderLb(rows) {
    const lb = $('lbEl');
    lb.innerHTML = '';
    rows.forEach((p) => {
      const li = document.createElement('li');
      if (p.finished) li.classList.add('finished');
      const dot = document.createElement('span');
      dot.className = 'dot';
      dot.style.background = p.color;
      dot.style.color = p.color;
      li.appendChild(dot);
      const name = document.createElement('span');
      name.setAttribute('translate', 'no');
      name.textContent = p.name;
      li.appendChild(name);
      const meta = document.createElement('span');
      meta.className = 'meta';
      meta.textContent = `${p.score} pts · ${p.moves} mv`;
      li.appendChild(meta);
      lb.appendChild(li);
    });
  }
  function renderLobbyOnly(players) {
    renderLb(players.map((p) => ({ name: p.name, color: p.color, score: p.score || 0, moves: p.moves || 0, finished: false })));
  }

  function addFeed(text, color) {
    const feed = $('feedEl');
    const div = document.createElement('div');
    div.textContent = text;
    if (color) div.style.color = color;
    feed.appendChild(div);
    while (feed.children.length > 40) feed.removeChild(feed.firstChild);
    feed.scrollTop = feed.scrollHeight;
  }

  // ---- Join ------------------------------------------------------------------------
  $('specJoinBtn').addEventListener('click', () => {
    sendMsg({ t: 'spectate', code: $('specCode').value, token: ($('specToken') ? $('specToken').value : '') });
  });
  $('specCode').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') $('specJoinBtn').click();
  });

  // The host's big-screen link carries the room code + spectator pass as query
  // params, so the TV connects automatically. Players who only have the join
  // code (and no pass) can't get past the server check.
  function autoJoinFromUrl() {
    const q = new URLSearchParams(location.search);
    const code = q.get('code'), token = q.get('token');
    if (code && token) {
      const tryJoin = () => {
        if (ws && ws.readyState === WebSocket.OPEN) sendMsg({ t: 'spectate', code, token });
        else setTimeout(tryJoin, 100);
      };
      tryJoin();
    }
  }

  connect();
  autoJoinFromUrl();
})();
