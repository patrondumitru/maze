// LED Matrix Maze — multiplayer client.
// Thin client: holds no maze data. Renders the viewport payload the server sends.
// This contract also serves as the reference implementation for a hardware port.

'use strict';

(() => {
  const $ = (id) => document.getElementById(id);
  const { store, share, drawQr, onSwipe, isFormTarget } = window.mazeCommon;
  const prefs = store.get('ledMazeSettings', {}); // solo settings also apply here
  document.documentElement.dataset.theme = prefs.theme || 'led';

  const screens = {
    connect: $('screenConnect'),
    lobby: $('screenLobby'),
    race: $('screenRace'),
    over: $('screenOver'),
  };
  function showScreen(name) {
    Object.entries(screens).forEach(([k, el]) => el.classList.toggle('show', k === name));
  }

  const gridEl = $('grid');
  const messageEl = $('messageEl');
  const itemPromptEl = $('itemPrompt');
  const connStatusEl = $('connStatus');
  const mpPickupBtn = $('mpPickupBtn');

  const DIRS = {
    ArrowUp: 'N', w: 'N', W: 'N',
    ArrowDown: 'S', s: 'S', S: 'S',
    ArrowLeft: 'W', a: 'W', A: 'W',
    ArrowRight: 'E', d: 'E', D: 'E',
  };
  const WALL_BITS = { N: 1, E: 2, S: 4, W: 8 };

  let ws = null;
  let me = { id: null, color: '#39ff88', colorName: '', host: false };
  let cellEls = [];
  let lastSize = -1;
  let promptOpen = false;
  let messageTimeout = null;
  let myInventory = [];
  let roomOptions = {};
  let lobbyPlayerCount = 0; // last known lobby size, for mp_match_start analytics

  // ---- D-pad visibility (shared setting with solo) -----------------------------
  function applyMpDpad() {
    const mode = prefs.dpad || 'auto';
    const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    const show = mode === 'show' || (mode === 'auto' && isTouch);
    $('dpad').style.display = show ? '' : 'none';
  }
  applyMpDpad();

  // ---- Canvas renderer state ---------------------------------------------------
  let mpRenderer = store.get('mp-renderer', 'canvas');
  let cvCanvas = null;
  let cvRaf = null;
  let pendingTiles = null;
  let pendingRadius = 1;
  const newViewport = () => ({ ...window.vpRenderer.createViewportState(), reduceMotion: !!prefs.reduceMotion });
  let vpState = newViewport();
  let role = null;      // team escape: 'runner', 'guide', or null in a race
  let guideMap = null;  // the guide's full map plus the runner's position
  let hintTimeout = null;
  let lastPos = null;   // last tile we were drawn on, to animate real steps only
  let rotated = false;  // Rotation Curse: view and controls are upside down
  let lastFrameTime = 0;

  function initRendererToggle() {
    const btnCanvas = $('rendererCanvas');
    const btnGrid   = $('rendererGrid');
    if (!btnCanvas || !btnGrid) return;
    function updateToggle() {
      btnCanvas.classList.toggle('active', mpRenderer === 'canvas');
      btnGrid.classList.toggle('active',   mpRenderer === 'grid');
    }
    updateToggle();
    btnCanvas.addEventListener('click', () => {
      mpRenderer = 'canvas'; store.set('mp-renderer', 'canvas');
      vpState.smoothMove = true;
      updateToggle(); initMpCanvas();
    });
    btnGrid.addEventListener('click', () => {
      mpRenderer = 'grid'; store.set('mp-renderer', 'grid');
      vpState.smoothMove = false;
      updateToggle();
      if (role !== 'guide') teardownMpCanvas();
    });
  }

  function initMpCanvas() {
    if (cvCanvas) return; // already initialised
    cvCanvas = document.createElement('canvas');
    cvCanvas.className = 'mp-canvas';
    cvCanvas.style.cssText = 'display:block;width:100%;height:100%;image-rendering:pixelated;';
    gridEl.classList.add('canvas-mode');
    gridEl.innerHTML = '';
    gridEl.appendChild(cvCanvas);
    lastSize = -1;
    startCanvasLoop();
  }

  function teardownMpCanvas() {
    if (cvRaf) { cancelAnimationFrame(cvRaf); cvRaf = null; }
    if (cvCanvas) {
      cvCanvas.remove();
      cvCanvas = null;
    }
    gridEl.classList.remove('canvas-mode');
    gridEl.innerHTML = '';
    lastSize = -1;
    cellEls = [];
  }

  function startCanvasLoop() {
    if (cvRaf) return;
    function tick(now) {
      if (!cvCanvas) return;
      const dt = lastFrameTime ? Math.min((now - lastFrameTime) / 1000, 0.1) : 0;
      lastFrameTime = now;
      // Resize canvas to match container
      const rect = gridEl.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const side = Math.round((Math.min(rect.width, rect.height) || 240) * dpr);
      if (cvCanvas.width !== side || cvCanvas.height !== side) { cvCanvas.width = side; cvCanvas.height = side; }
      // Draw current tiles if we have them
      if (guideMap) {
        drawGuideMap(cvCanvas, now / 1000);
      } else if (pendingTiles && window.vpRenderer) {
        window.vpRenderer.drawViewportCanvas(cvCanvas, pendingTiles, pendingRadius, vpState, null, dt);
      }
      cvRaf = requestAnimationFrame(tick);
    }
    cvRaf = requestAnimationFrame(tick);
  }

  // The guide's view: every wall and the exit, but no stars and no ghost.
  function drawGuideMap(canvas, t) {
    const { cols, rows, walls, goal, x, y, color } = guideMap;
    const theme = window.vpRenderer.readTheme(document.documentElement);
    const ctx = canvas.getContext('2d'), c = canvas.width / cols;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = theme.path;
    ctx.fillRect(0, 0, canvas.width, c * rows);
    ctx.strokeStyle = '#5f9cc4';
    ctx.lineWidth = Math.max(2, c * 0.1);
    ctx.beginPath();
    walls.forEach((mask, i) => {
      const px = (i % cols) * c, py = Math.floor(i / cols) * c;
      if (mask & WALL_BITS.N) { ctx.moveTo(px, py); ctx.lineTo(px + c, py); }
      if (mask & WALL_BITS.W) { ctx.moveTo(px, py); ctx.lineTo(px, py + c); }
      if (mask & WALL_BITS.E) { ctx.moveTo(px + c, py); ctx.lineTo(px + c, py + c); }
      if (mask & WALL_BITS.S) { ctx.moveTo(px, py + c); ctx.lineTo(px + c, py + c); }
    });
    ctx.stroke();
    const pulse = prefs.reduceMotion ? 1 : 0.85 + 0.15 * Math.sin(t * 4);
    window.vpRenderer.cvGlow(ctx, (goal.x + 0.5) * c, (goal.y + 0.5) * c, c * 0.32 * pulse, theme.goal, 1);
    window.vpRenderer.cvGlow(ctx, (x + 0.5) * c, (y + 0.5) * c, c * 0.3, color, 1);
  }

  function showHint(dir) {
    const el = $('hintArrow');
    el.textContent = { N: '⬆', S: '⬇', E: '➡', W: '⬅' }[dir];
    el.classList.remove('show');
    void el.offsetWidth; // restart the pop even for the same arrow twice
    el.classList.add('show');
    clearTimeout(hintTimeout);
    hintTimeout = setTimeout(() => el.classList.remove('show'), 1500);
  }

  // ---- Reconnect/resume session ------------------------------------------------
  const RESUME_KEY = 'ledMazeResume';
  function saveSession(code, id, resumeToken) {
    try { sessionStorage.setItem(RESUME_KEY, JSON.stringify({ code, id, resumeToken })); } catch {}
  }
  function loadSession() {
    try { return JSON.parse(sessionStorage.getItem(RESUME_KEY) || 'null'); } catch { return null; }
  }
  function clearSession() {
    try { sessionStorage.removeItem(RESUME_KEY); } catch {}
  }
  let resumeAttempted = false; // guards a single resume try per drop

  // ---- Connection ----------------------------------------------------------
  function connect() {
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    ws = new WebSocket(`${proto}://${location.host}/ws`);

    ws.addEventListener('open', () => setConn('Connected', false));
    ws.addEventListener('close', () => {
      // Dropped mid-race with a stored session: auto-reconnect and resume.
      const sess = loadSession();
      if (racing && sess && !resumeAttempted) {
        resumeAttempted = true;
        setConn('Reconnecting…', true);
        attemptResume(sess);
        return;
      }
      setConn('Disconnected — refresh to reconnect', true);
    });
    ws.addEventListener('message', (e) => {
      let msg;
      try { msg = JSON.parse(e.data); } catch { return; }
      handle(msg);
    });
  }

  // Open a fresh socket and send a resume request from the stored session.
  // If the server rejects (token expired/grace over), fall back to disconnected.
  function attemptResume(sess) {
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    ws = new WebSocket(`${proto}://${location.host}/ws`);
    ws.addEventListener('open', () => {
      sendMsg({ t: 'resume', code: sess.code, id: sess.id, resumeToken: sess.resumeToken });
    });
    ws.addEventListener('close', () => {
      // If we resumed successfully and then drop again mid-race, retry once more.
      const again = loadSession();
      if (racing && again && !resumeAttempted) {
        resumeAttempted = true;
        setConn('Reconnecting…', true);
        attemptResume(again);
        return;
      }
      setConn('Disconnected — refresh to reconnect', true);
    });
    ws.addEventListener('message', (e) => {
      let msg;
      try { msg = JSON.parse(e.data); } catch { return; }
      if (msg.t === 'error') {
        // Resume failed — session is gone. Drop stored data; user must rejoin.
        clearSession();
        racing = false;
        setConn('Disconnected — refresh to reconnect', true);
        return;
      }
      if (msg.t === 'joined' && msg.resumed) {
        resumeAttempted = false;
        setConn('Connected', false);
      }
      handle(msg);
    });
  }
  function setConn(text, bad) {
    connStatusEl.textContent = text;
    connStatusEl.classList.toggle('bad', !!bad);
  }
  function sendMsg(msg) {
    if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
  }

  // ---- Server messages -------------------------------------------------------
  function handle(msg) {
    switch (msg.t) {
      case 'joined':
        me.id = msg.id;
        me.color = msg.color;
        me.colorName = msg.colorName;
        document.documentElement.style.setProperty('--player', msg.color); // your rover wears your colour
        me.host = !!msg.host;
        me.specToken = msg.specToken || null;
        // Persist the session so a mid-race drop can auto-resume.
        if (msg.resumeToken) saveSession(msg.code, msg.id, msg.resumeToken);
        $('roomCodeEl').textContent = msg.code;
        drawQr($('roomQrCanvas'), inviteUrl());
        // On a successful resume, the server replays start/view next — don't
        // bounce back to the lobby screen and lose the race view.
        if (!msg.resumed) {
          showScreen('lobby');
          $('startBtn').style.display = me.host ? 'inline-block' : 'none';
          $('lobbyHint').innerHTML = me.host
            ? buildHostHint(msg.code, msg.specToken)
            : 'Waiting for the host to start…';
        }
        break;

      case 'lobby':
        lobbyPlayerCount = (msg.players && msg.players.length) || 0;
        // Resumed after the round already ended: don't sit on a dead race screen.
        if (racing && !msg.racing) {
          racing = false;
          teardownMpCanvas();
          showScreen('lobby');
        }
        $('teamHint').style.display = msg.team ? '' : 'none';
        $('startBtn').textContent = msg.team ? 'Start' : 'Start race';
        renderRoster(msg.players);
        for (const p of msg.players) {
          if (p.id === me.id && p.host && !me.host) {
            me.host = true;
            $('startBtn').style.display = 'inline-block';
            $('againBtn').style.display = 'inline-block';
          }
        }
        break;

      case 'start':
        promptOpen = false;
        messageEl.classList.remove('show'); // last round's news
        racing = true;
        resumeAttempted = false;
        myInventory = [];
        roomOptions = msg.options || {};
        window.track && window.track('mp_match_start', {
          players: lobbyPlayerCount,
          room_options: roomOptions,
        });
        vpState = newViewport();
        vpState.smoothMove = mpRenderer === 'canvas';
        lastPos = null;
        lastFrameTime = 0;
        itemPromptEl.classList.remove('show');
        $('roundEl').textContent = msg.round;
        role = msg.role || null;
        guideMap = null;
        pendingTiles = null;
        document.body.classList.toggle('team-mode', !!role);
        document.body.classList.toggle('guide-mode', role === 'guide');
        if (role === 'guide') {
          $('youBanner').textContent = `🗺 You see the map, ${msg.runnerName} can't. Talk, or tap arrows to point the way.`;
        } else if (role === 'runner') {
          $('youBanner').textContent = '🏃 You run! Listen to your guide. Grab stars, and warn them about the ghost.';
        } else {
          $('youBanner').innerHTML = `You are <b style="color:${me.color}">${me.colorName}</b> — find the exit first`;
        }
        renderInventory([]);
        renderRoomFeatures(roomOptions);
        // Init chosen renderer
        if (mpRenderer === 'canvas' || role === 'guide') initMpCanvas();
        showScreen('race');
        break;

      case 'guide_map':
      case 'guide':
        guideMap = { ...guideMap, ...msg };
        $('movesEl').textContent = msg.moves;
        $('scoreEl').textContent = msg.score;
        break;

      case 'hint':
        showHint(msg.dir);
        break;

      case 'view':
        renderView(msg);
        break;

      case 'prompt':
        promptOpen = true;
        updatePickupBtn();
        itemPromptEl.classList.add('show');
        itemPromptEl.focus();
        break;

      case 'msg':
        showMessage(msg.text, msg.good);
        break;

      case 'bump':
        break;

      case 'over':
        renderOver(msg);
        break;

      case 'error':
        alert(tr(msg.text));
        break;
    }
  }

  // ---- Rendering ----------------------------------------------------------------
  function buildHostHint(code, token) {
    const url = `${location.origin}/spectator.html?code=${code}&token=${token}`;
    return `You are the host. Start when everyone is in.<br>` +
      `<span style="color:#7d8590">Big screen for the TV (don't share with players):</span><br>` +
      `<a href="${url}" target="_blank" rel="noopener" style="color:var(--goal);word-break:break-all;font-size:.78rem">${url}</a>`;
  }

  let racing = false;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && racing && !role) {
      sendMsg({ t: 'hidden' });
      // Intentional leave: forfeit, so don't auto-resume on the resulting drop.
      racing = false;
      clearSession();
      showMessage('You left the game — round forfeited.', false);
    }
  });

  function renderView(v) {
    const size = v.radius * 2 + 1;

    const dx = lastPos ? v.x - lastPos.x : 0, dy = lastPos ? v.y - lastPos.y : 0;
    lastPos = { x: v.x, y: v.y };
    if (dx || dy) closePrompt(); // walked (or was sent) away from the item
    if (Math.abs(dx) + Math.abs(dy) === 1) {
      vpState.scrollX = dx; vpState.scrollY = dy;
      vpState.lean = 1; vpState.movePulse = 0;
    }
    rotated = v.effects.rotation > 0;
    gridEl.classList.toggle('rotate-180', rotated);

    if (mpRenderer === 'canvas') {
      // Canvas path — store tiles for the RAF loop
      pendingTiles = v.tiles;
      pendingRadius = v.radius;
      if (!cvCanvas) initMpCanvas();
    } else {
      // Classic div grid path
      if (size !== lastSize) {
        gridEl.style.setProperty('--cols', size);
        gridEl.style.setProperty('--rows', size);
        gridEl.innerHTML = '';
        cellEls = [];
        for (let i = 0; i < size * size; i++) {
          const div = document.createElement('div');
          div.className = 'cell';
          gridEl.appendChild(div);
          cellEls.push(div);
        }
        lastSize = size;
      }

      const center = Math.floor((size * size) / 2);
      v.tiles.forEach((tile, i) => {
        const div = cellEls[i];
        div.querySelector('.other-player')?.remove();

        if (tile.w === -1) { div.className = 'cell void'; return; }

        const classes = ['cell'];
        for (const dir of ['N', 'E', 'S', 'W']) {
          if (tile.w & WALL_BITS[dir]) classes.push(`wall-${dir}`);
        }
        if (tile.g) classes.push('goal');
        if (tile.i) classes.push('item');
        if (tile.o) classes.push('portal');
        if (tile.h) classes.push('hazard');
        if (i === center) classes.push('player');
        div.className = classes.join(' ');

        if (tile.p && tile.p.length) {
          const marker = document.createElement('span');
          marker.className = 'other-player';
          marker.style.setProperty('--op-color', tile.p[0]);
          div.appendChild(marker);
        }
      });
    }

    $('movesEl').textContent = v.moves;
    $('scoreEl').textContent = v.score;
    if (v.heat !== null) {
      $('heatMarker').style.setProperty('--heat', `${v.heat}%`);
      $('heatPct').textContent = `${v.heat}%`;
    }

    // Compass arrow (only when room has compass enabled)
    const compassEl = $('mpCompass');
    if (compassEl) {
      if (v.compassDir !== null && v.compassDir !== undefined) {
        compassEl.style.display = 'flex';
        const arrow = compassEl.querySelector('.compass-arrow');
        // Bearing 0 is north; the glyph itself points east.
        if (arrow) arrow.style.transform = `rotate(${v.compassDir - 90 + (rotated ? 180 : 0)}deg)`;
      } else {
        compassEl.style.display = 'none';
      }
    }

    const fx = [];
    if (v.effects.vision > 0) fx.push(`👁 Vision x${v.effects.vision}`);
    if (v.effects.confusion > 0) fx.push(`💫 Confused x${v.effects.confusion}`);
    if (rotated) fx.push(`🔄 Upside down x${v.effects.rotation}`);
    $('effectsEl').textContent = fx.join(' · ');

    if (v.inventory) {
      myInventory = v.inventory;
      renderInventory(v.inventory);
    }
  }

  function renderRoomFeatures(opts) {
    const el = $('roomFeatures');
    if (!el) return;
    el.innerHTML = '';
    if (opts.team) return;
    const features = [
      [opts.compass,      '🧭 Compass'],
      [opts.portals,      '🌀 Portals'],
      [opts.patrol,       '👾 Patrol'],
    ];
    for (const [on, label] of features) {
      if (!on) continue;
      const badge = document.createElement('span');
      badge.className = 'room-feature-badge';
      badge.textContent = label;
      el.appendChild(badge);
    }
  }

  function renderInventory(inv) {
    const slotsEl = $('mpInventorySlots');
    if (!slotsEl) return;
    slotsEl.innerHTML = '';
    const MAX = 3;
    for (let i = 0; i < MAX; i++) {
      const slot = document.createElement('div');
      slot.className = 'inventory-slot';
      const entry = inv[i];
      if (entry) {
        slot.classList.add('filled');
        const icon = document.createElement('span');
        icon.className = 'inventory-icon';
        icon.textContent = '?';
        slot.appendChild(icon);

        if (entry.timer !== undefined) {
          const timer = document.createElement('span');
          timer.className = 'inventory-timer' + (entry.timer <= 5 ? ' low' : '');
          timer.textContent = entry.timer;
          slot.appendChild(timer);
        }

        if (entry.deliverable) {
          const badge = document.createElement('span');
          badge.className = 'mp-inv-badge';
          badge.title = 'Delivery trap — targets opponents';
          badge.textContent = '📦';
          slot.appendChild(badge);
        }

        const actions = document.createElement('div');
        actions.className = 'inventory-actions';
        for (const [label, t] of [['Use', 'use_inv'], ['Drop', 'drop_inv']]) {
          const btn = document.createElement('button');
          btn.textContent = label;
          btn.setAttribute('aria-label', `${label} item in slot ${i + 1}`);
          btn.addEventListener('click', () => sendMsg({ t, slot: i }));
          actions.appendChild(btn);
        }
        slot.appendChild(actions);
      } else {
        slot.setAttribute('aria-label', `Inventory slot ${i + 1}: empty`);
      }
      slotsEl.appendChild(slot);
    }
  }

  function updatePickupBtn() {
    if (!mpPickupBtn) return;
    const full = myInventory.length >= 3;
    mpPickupBtn.disabled = full;
    mpPickupBtn.textContent = full ? 'Pick up (2) — full' : 'Pick up (2)';
  }

  function renderRoster(players) {
    const rosterEl = $('rosterEl');
    rosterEl.innerHTML = '';
    players.forEach((p) => {
      const row = document.createElement('div');
      row.className = 'roster-row';
      const dot = document.createElement('span');
      dot.className = 'roster-dot';
      dot.style.background = p.color;
      dot.style.color = p.color;
      row.appendChild(dot);
      const name = document.createElement('span');
      name.setAttribute('translate', 'no'); // a player called "Solo" stays Solo
      name.textContent = p.name + (p.id === me.id ? ` ${tr('(you)')}` : '');
      row.appendChild(name);
      if (p.host) {
        const tag = document.createElement('span');
        tag.className = 'host-tag';
        tag.textContent = 'host';
        row.appendChild(tag);
      }
      rosterEl.appendChild(row);
    });
  }

  function renderOver(msg) {
    racing = false;
    promptOpen = false;
    resumeAttempted = false;
    // Round over: resume is gated on `racing`, so a lobby drop won't try to
    // resume. The session stays so the next round ('again') can still resume.
    itemPromptEl.classList.remove('show');
    teardownMpCanvas();

    const winnerEl = $('winnerEl');
    const won = msg.winnerId === me.id;
    winnerEl.textContent = won ? '🏁 You win!' : `🏁 ${msg.winnerName} wins!`;
    if (msg.team || role) winnerEl.textContent = msg.winnerId ? '🎉 You escaped together!' : 'The runner left the maze.';
    winnerEl.style.color = msg.winnerColor;

    // standings are ordered (winner first); entries carry color (unique per
    // room) but no id, so we locate the local player by their hex color.
    const standings = msg.standings || [];
    const myIndex = standings.findIndex((s) => s.color === me.color);
    window.track && window.track('mp_match_finish', {
      won: won,
      placement: myIndex >= 0 ? myIndex + 1 : null,
      players: standings.length,
    });

    const list = $('standingsEl');
    list.innerHTML = '';
    const teamRows = msg.team ? [['Time', `${msg.team.time}s`], ['Moves', msg.team.moves], ['Stars', `${msg.team.stars}/${msg.team.totalStars}`]] : [];
    for (const [label, value] of teamRows) {
      const li = document.createElement('li');
      li.appendChild(document.createElement('span')).textContent = label;
      const val = li.appendChild(document.createElement('span'));
      val.className = 'pts';
      val.textContent = value;
      list.appendChild(li);
    }
    $('againBtn').textContent = role ? 'Swap roles, play again' : 'New round';
    if (!role) msg.standings.forEach((s) => {
      const li = document.createElement('li');
      if (s.winner) li.classList.add('winner');
      const dot = document.createElement('span');
      dot.className = 'roster-dot';
      dot.style.background = s.color;
      li.appendChild(dot);
      const name = document.createElement('span');
      name.textContent = `${s.name} — ${s.moves} moves`;
      li.appendChild(name);
      const pts = document.createElement('span');
      pts.className = 'pts';
      pts.textContent = `${s.score} pts`;
      li.appendChild(pts);
      list.appendChild(li);
    });

    $('againBtn').style.display = me.host ? 'inline-block' : 'none';
    $('overHint').style.display = me.host ? 'none' : 'block';
    showScreen('over');
  }

  function showMessage(text, good) {
    messageEl.textContent = text;
    messageEl.style.color = good ? 'var(--accent)' : 'var(--hazard)';
    messageEl.classList.add('show');
    if (messageTimeout) clearTimeout(messageTimeout);
    messageTimeout = setTimeout(() => messageEl.classList.remove('show'), 2500);
  }

  // ---- Input ----------------------------------------------------------------------
  $('createBtn').addEventListener('click', () => {
    sendMsg({
      t: 'create',
      name: $('playerName').value,
      options: {
        compass:      !!$('optCompass')?.checked,
        portals:      $('optPortals') ? !!$('optPortals').checked : true,
        patrol:       !!$('optPatrol')?.checked,
        team:         document.querySelector('[name=mode]:checked').value === 'team',
      },
    });
  });
  $('joinBtn').addEventListener('click', () => {
    sendMsg({ t: 'join', code: $('joinCode').value, name: $('playerName').value });
  });
  $('joinCode').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') $('joinBtn').click();
  });
  $('startBtn').addEventListener('click', () => sendMsg({ t: 'start' }));
  $('againBtn').addEventListener('click', () => sendMsg({ t: 'again' }));
  // A phone can't open "localhost", so a host playing locally shares the
  // computer's Wi-Fi address instead.
  let shareOrigin = location.origin;
  if (/^(localhost|127\.)/.test(location.hostname)) {
    fetch('/whoami').then((r) => r.json()).then(({ lan }) => {
      shareOrigin = `${location.protocol}//${lan}${location.port ? `:${location.port}` : ''}`;
      if (me.id) drawQr($('roomQrCanvas'), inviteUrl());
    }).catch(() => {});
  }
  function inviteUrl() {
    return `${shareOrigin}${location.pathname}?room=${$('roomCodeEl').textContent}`;
  }
  $('inviteBtn').addEventListener('click', (e) => {
    const url = inviteUrl();
    window.track && window.track('share', { mode: 'room' });
    share(tr(`Come play a maze with me! Room ${$('roomCodeEl').textContent}\n${url}`), e.currentTarget);
  });

  // Invite links (?room=CODE) fill in the code, so a guest only types a name.
  const invited = new URLSearchParams(location.search).get('room');
  if (invited) {
    $('joinCode').value = invited.slice(0, 4).toUpperCase();
    $('playerName').focus();
  }
  $('playerName').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && $('joinCode').value) $('joinBtn').click();
  });

  function closePrompt() {
    promptOpen = false;
    itemPromptEl.classList.remove('show');
  }

  const FLIP = { N: 'S', S: 'N', E: 'W', W: 'E' };
  function sendMove(screenDir) {
    const dir = rotated ? FLIP[screenDir] : screenDir;
    if (role !== 'guide') { vpState.facing = dir; vpState.leanDir = dir; }
    sendMsg({ t: 'move', dir });
  }
  onSwipe(gridEl, sendMove);

  $('dpad').addEventListener('click', (e) => {
    const btn = e.target.closest('.dpad-btn');
    if (btn) sendMove(btn.dataset.dir);
  });

  itemPromptEl.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-action]');
    if (!btn || btn.disabled) return;
    const action = btn.dataset.action;
    if (action === 'pickup' && myInventory.length >= 3) return;
    promptOpen = false;
    itemPromptEl.classList.remove('show');
    sendMsg({ t: 'item', action });
  });

  document.addEventListener('keydown', (e) => {
    if (isFormTarget(e.target) || !racing) return;
    if (document.querySelector('.feedback-overlay:not(.hidden)')) return;

    if (promptOpen) {
      const map = { 1: 'use', 2: 'pickup', 3: 'discard' };
      const action = map[e.key];
      if (action) {
        e.preventDefault();
        if (action === 'pickup' && myInventory.length >= 3) return;
        promptOpen = false;
        itemPromptEl.classList.remove('show');
        sendMsg({ t: 'item', action });
        return;
      }
    }

    if (e.ctrlKey && e.altKey && (e.key === '1' || e.key === '2' || e.key === '3')) {
      e.preventDefault();
      sendMsg({ t: 'drop_inv', slot: parseInt(e.key) - 1 });
      return;
    }
    const plain = !e.ctrlKey && !e.metaKey && !e.altKey;
    if ((plain || e.ctrlKey) && (e.key === '1' || e.key === '2' || e.key === '3')) {
      e.preventDefault();
      sendMsg({ t: 'use_inv', slot: parseInt(e.key) - 1 });
      return;
    }

    if (!plain) return; // leave browser shortcuts alone
    const dir = DIRS[e.key];
    if (!dir) return;
    e.preventDefault();
    sendMove(dir);
  });

  initRendererToggle();
  connect();
})();
