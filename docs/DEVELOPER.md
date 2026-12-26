# LED Matrix Maze — Developer Guide

Technical reference for running, deploying, extending, and maintaining the
LED Matrix Maze project.

---

## Table of Contents

1. [Quick Start](#quick-start)
2. [Project Structure](#project-structure)
3. [Architecture](#architecture)
4. [Testing](#testing)
5. [Deployment](#deployment)
6. [Environment Variables](#environment-variables)
7. [Anti-Cheat Model](#anti-cheat-model)
8. [Hardware Port (ESP32)](#hardware-port-esp32)
9. [Code Conventions](#code-conventions)
10. [Known Bug Fixes](#known-bug-fixes)

---

## Quick Start

```bash
git clone <repo>
cd maze
npm install
npm start          # http://localhost:8000
npm test           # end-to-end smoke test
```

| Endpoint | Description |
|---|---|
| `/` | Landing menu |
| `/index.html` | Solo game |
| `/mp.html` | Multiplayer race client |
| `/spectator.html` | Big-screen spectator view |
| `/healthz` | Health check — returns `{"ok":true,"rooms":N,"uptime":N}` |

---

## Project Structure

```
maze/
├── server.js                     # Authoritative multiplayer server (Node.js + ws)
├── shared/
│   └── engine.js                 # Maze generation, BFS solver, shared server/browser
├── public/
│   ├── index.html                # Solo game page
│   ├── mp.html                   # Multiplayer client page
│   ├── spectator.html            # Big-screen spectator page
│   ├── menu.html                 # Landing page (served at /)
│   ├── game.js                   # Solo game logic (~2500 lines)
│   ├── mp.js                     # Multiplayer client logic
│   ├── spectator.js              # Spectator client logic
│   ├── style.css                 # Shared styles, themes, responsive layout
│   └── js/
│       └── viewport-renderer.js  # Shared canvas drawing (rover, walls, fog, portals)
├── test/
│   ├── smoke.js                  # E2E multiplayer protocol test
│   └── render.test.js            # Headless canvas renderer test
├── docs/
│   ├── USER-GUIDE.md             # Player-facing documentation
│   ├── DEVELOPER.md              # This file
├── Dockerfile                    # Multi-stage Node.js 22 Alpine image
├── docker-compose.yml            # App + Caddy reverse proxy
├── Caddyfile                     # Auto-TLS configuration
├── .github/workflows/ci.yml     # CI pipeline (smoke + render tests)
├── .env.example                  # Environment variable template
└── package.json
```

---

## Architecture

### Server (`server.js`)

The server is the single source of truth for all game state.

- **HTTP server** serves static files from `public/` with security headers
  (X-Frame-Options, CSP, X-Content-Type-Options, X-XSS-Protection).
- **WebSocket server** (via `ws` library) handles real-time multiplayer
  communication on `/ws`.
- **Room management** — rooms are created with a 4-character code, support
  2-8 players, and are automatically reaped after 30 minutes of inactivity.
- **Rate limiting** — moves are throttled at 60ms minimum interval per player.
  Message size is capped at 512 bytes.
- **Structured logging** — all events emitted as JSON
  (`{level, msg, ...meta, ts}`).
- **Graceful shutdown** — SIGTERM/SIGINT cleanly close all WebSocket
  connections, then the HTTP server, with a 5-second force-kill fallback.

### Shared Engine (`shared/engine.js`)

Maze generation and solving logic shared between server and browser:

- **Recursive backtracker** with configurable braid ratio (dead-end removal)
- **BFS solver** for shortest-path computation
- **Seedable PRNG** (`makeRng(seed)`) for deterministic mazes
- **Item placement** along the solution path
- **Wall bitmask encoding** for compact tile representation

### Solo Client (`public/game.js`)

A self-contained ~2500-line module handling:

- Maze generation (uses `shared/engine.js` directly)
- Two renderers: smooth canvas (default) and classic CSS grid
- Viewport fog-of-war with smooth camera interpolation
- Settings panel with persistence to `localStorage`
- Inventory system, effects, achievements, leaderboard
- Item discovery with skip-by-moving mechanic

### Multiplayer Client (`public/mp.js`)

Thin client that receives viewport tiles from the server:

- **No maze state on the client** — the server sends only the cells within
  the player's fog-of-war radius.
- Canvas renderer with smooth camera scrolling (scroll offset interpolated
  per frame when new tile data arrives).
- Movement animation (lean + pop-in) matching solo mode.
- D-pad visibility auto-detects touch vs keyboard devices.

### Viewport Renderer (`public/js/viewport-renderer.js`)

Shared canvas drawing primitives used by both solo and multiplayer:

- `cvRover()` — animated player character with directional facing, lean
  squish, and pop-in scale.
- `cvBar()` — wall bars with brick-like notch pattern (3 segments with
  dark gaps).
- `cvPortal()` — animated spinning ring effect.
- `cvGlow()` — radial glow for items and goals.
- `drawViewportCanvas()` — complete multiplayer viewport rendering with
  smooth scroll offset.

### Themes

Three color themes defined as CSS custom properties on `:root`:

| Theme | Accent | Visited (trail) | Notes |
|---|---|---|---|
| LED Green (default) | `#39ff88` | `#1a5a3a` (green tint) | Dark blue floor, blue-gray walls |
| Amber CRT | `#ffb84d` | `#5a2a2a` (red-brown tint) | Warm amber palette, green exit |
| Ice Cyan | `#66e0ff` | `#1a5560` (teal tint) | Cool blue palette |

Trail colors use a distinct hue from both floor and wall colors in each
theme to ensure visibility.

---

## Testing

```bash
npm test                    # Multiplayer smoke test
node test/render.test.js    # Headless canvas renderer test
```

### Smoke Test (`test/smoke.js`)

End-to-end multiplayer protocol test that:

1. Creates a room and verifies the spectator pass
2. Rejects spectators without the correct pass
3. Starts a race with two simulated players
4. Plays through a complete round (one player wins)
5. Starts a second round
6. Verifies bad room codes are rejected

### Render Test (`test/render.test.js`)

Headless canvas rendering test using JSDOM to verify the viewport renderer
produces valid canvas output without a browser.

### CI

GitHub Actions (`.github/workflows/ci.yml`) runs both test suites on every
push.

---

## Deployment

### Docker + Caddy (Recommended)

Auto-TLS with Caddy reverse proxy:

```bash
# 1. Edit Caddyfile — replace yourdomain.com with your domain
# 2. Set ALLOWED_ORIGIN in .env
cp .env.example .env
# 3. Launch
docker compose up -d
# 4. Verify
curl https://yourdomain.com/healthz
```

### Manual (LAN / Raspberry Pi)

```bash
npm install --production
PORT=8000 node server.js

# Or with pm2 for process supervision:
pm2 start server.js --name ledmaze
```

### Pre-Deployment Checklist

- [ ] Set `NODE_ENV=production`
- [ ] Set `ALLOWED_ORIGIN` to your domain (restricts WebSocket origin)
- [ ] Edit `Caddyfile` with your actual domain for TLS
- [ ] Verify `/healthz` returns `{"ok":true,...}`
- [ ] Test WebSocket connectivity (`wss://` auto-selected on HTTPS)

---

## Environment Variables

| Variable | Default | Description |
|---|---|---|
| `PORT` | `8000` | HTTP + WebSocket listen port |
| `NODE_ENV` | `development` | Set to `production` for deployments |
| `ALLOWED_ORIGIN` | _(unset)_ | Restrict WebSocket origin (e.g. `https://yourdomain.com`) |

---

## Anti-Cheat Model

### Core Principle

The server never sends a player any data outside their viewport radius. The
maze layout, exit location, and item types do not exist on any player's
device — DevTools cannot reveal them.

### Layers of Protection

**1. Server-Authoritative State**
All maze data lives on the server. Players receive only their fog-of-war
viewport tiles (`{t:'view'}`). The complete maze is never transmitted to
a player connection.

**2. Spectator Pass**
When a host creates a room, the server mints a random `spectatorToken`.
The spectator view requires both the room code and this token. Players
receive only the join code, never the token — they cannot open the
full-map spectator view of their own room.

**3. Forfeit on Tab Switch**
The player client uses the Page Visibility API: if the tab is hidden
during a race (switched away, phone locked, opened another window), it
sends `{t:'hidden'}` and the server marks the player as forfeited for
that round.

**4. Rate Limiting**
Moves are throttled at 60ms minimum interval. Message payloads are capped
at 512 bytes. These prevent automated solvers from gaining an advantage.

### Limitations

No browser-side measure stops someone with two physical devices. This is
inherent to any shared-screen party game. Mitigations are social (it's
in-person) and by design (the spectator screen is meant to be publicly
visible). For competitive settings, delay the spectator feed until the
round ends.

### Future: Solo Run Verification

If a global leaderboard is added, solo run submissions should be verified
by replaying the move list server-side against the maze seed. Never trust
a client-reported score.

---

## Hardware Port (ESP32)

The viewport tile format was designed for an ESP32 WebSocket client driving
an LED matrix. A 5×5 viewport is 25 tiles at a few bytes each — within
ESP32 memory and WiFi bandwidth constraints.

| Web Concept | Board Equivalent |
|---|---|
| `mp.js` viewport tiles | 1 byte/cell wall bitmask → matrix pixels |
| WebSocket JSON | Same protocol over ESP32 WebSocket client |
| Room code | Shown on spectator TV; preset on flash |
| D-pad buttons | GPIO joystick / tactile buttons |
| `makeRng(seed)` | Regenerate maze locally from 4-byte seed |

---

## Code Conventions

- **No build step.** All JavaScript is vanilla ES2020+, served directly.
  No bundler, no transpiler.
- **Shared code** lives in `shared/` (loaded as CommonJS on the server,
  as a `<script>` tag in the browser via the `isNode` guard).
- **Canvas primitives** in `viewport-renderer.js` are shared between solo
  and multiplayer via an IIFE that attaches to `window.vpRenderer`.
- **Settings** are persisted to `localStorage` under the key
  `ledMazeSettings` as a JSON object. Both solo and multiplayer read
  from this key.
- **CSS themes** use custom properties on `:root` with `data-theme`
  attribute selectors. The canvas renderer reads theme colors via
  `getComputedStyle` each frame.

---

## Known Bug Fixes

Historical bugs fixed during development, documented for context:

1. **Speed Boost / Slow Trap did nothing.** The 1-second timer recomputes
   `elapsed` from `startTime`, so mutating `elapsed` was overwritten.
   Fixed with `adjustTime()` which shifts `startTime` instead.
2. **Patrol pass-through.** Collision was checked only after the hazard
   moved. Now checked before and after its move.
3. **Hazard camping the exit.** The patrol now avoids the goal tile.
4. **Leaderboard parsed on every move.** Now cached in memory and
   invalidated on write.
5. **Theme switching had no effect.** `data-theme` was set on `<body>` but
   CSS selectors target `:root` (`<html>`). Fixed to use
   `document.documentElement`.
6. **Multiplayer movement animation missing.** The `vpState` fallback
   object was missing `movePulse` and `smoothMove` properties.
7. **Multiplayer item prompt stuck open.** Arrow keys during the prompt
   sent a move but didn't dismiss the UI or send the 'leave' action.
