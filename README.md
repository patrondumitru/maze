# LED Matrix Maze

A browser-based fog-of-war maze game with solo and multiplayer racing modes,
designed for LAN parties and future physical LED matrix hardware.

The server owns all maze state; clients are thin viewports — no maze data
exists on any player's device.

---

## Quick Start

```bash
npm install
npm start          # http://localhost:8000
npm test           # solo, race-rule and end-to-end server tests
```

| Path | Description |
|---|---|
| `/` | Landing menu |
| `/index.html` | Solo game |
| `/mp.html` | Play together: race or team escape |
| `/gift.html` | Make a secret gift maze |
| `/spectator.html` | Big-screen spectator view |
| `/healthz` | Health check endpoint |

---

## Features

- **Secret gift mazes** — hide a name and a message in a maze, then send the link or
  print a card with a QR code; the finished maze can be saved as a picture
- **Team escape** — one player runs in the dark, the others see the map and guide
- **English, Romanian and Russian** — picked from the browser, or in the menu
- **Daily maze** with streaks and a shareable result
- **Challenge links** — send a friend the exact maze you just beat
- **Play styles for all ages** — Explorer (no traps, wide view), Classic, Daredevil
- **Star ratings and saved progress**
- **Fog-of-war exploration** — see only 3×3 or 5×5 cells around you
- **Smooth canvas renderer** with animated character, camera scrolling, and
  wall textures (classic CSS grid renderer available as fallback)
- **13 item types** — maps, traps, keys, portals, compass, trail, and more
- **Inventory system** — pick up items to use later (3 slots, 30-move expiry)
- **Multiplayer racing** — room codes, QR code to join, 2-8 players, spectator TV view
- **Anti-cheat** — server-authoritative, spectator pass, forfeit-on-leave
- **3 color themes** — LED Green, Amber CRT, Ice Cyan
- **Device-aware controls** — d-pad auto-shown on touch, hidden on desktop
- **Docker + Caddy deployment** with auto-TLS
- **ESP32 hardware port ready** — viewport format sized for LED matrix

---

## Documentation

| Document | Audience | Contents |
|---|---|---|
| [User Guide](docs/USER-GUIDE.md) | Players | Controls, settings, items, inventory, multiplayer, tips |
| [Developer Guide](docs/DEVELOPER.md) | Developers | Architecture, testing, deployment, anti-cheat, code conventions |

---

## Project Structure

```
maze/
├── server.js                  # Authoritative multiplayer server
├── shared/engine.js           # Maze generation + BFS (shared server/browser)
├── public/
│   ├── game.js                # Solo game logic
│   ├── mp.js                  # Multiplayer client
│   ├── spectator.js           # Spectator client
│   ├── style.css              # Styles + themes
│   └── js/viewport-renderer.js  # Shared canvas drawing
├── test/                      # Smoke + render tests
├── docs/                      # All documentation
├── Dockerfile + docker-compose.yml + Caddyfile
└── .github/workflows/ci.yml  # CI pipeline
```

---

## License

MIT
