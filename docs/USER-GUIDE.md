# LED Matrix Maze — User Guide

Welcome to LED Matrix Maze, a fog-of-war maze game you can play solo or race
friends over the local network. You see only the cells around you — everything
else is darkness.

---

## Table of Contents

1. [Solo Mode](#solo-mode)
2. [Controls](#controls)
3. [Settings](#settings)
4. [Items](#items)
5. [Inventory](#inventory)
6. [Multiplayer Mode](#multiplayer-mode)
7. [Spectator View](#spectator-view)
8. [Tips & Strategies](#tips--strategies)

---

## Solo Mode

Open the game and choose **Solo**. You start in the top-left corner of a
procedurally generated maze. Your goal: reach the glowing yellow exit tile.

- Your view is a small window (3×3 or 5×5 cells) centered on your position.
- Tiles you cannot see are hidden — you must explore to find the exit.
- The maze grows larger and more complex as you level up.
- Your time and move count are tracked. Finish fast for a higher score.

### Scoring

| Factor | Effect |
|---|---|
| Reaching the exit | +50 base points |
| Time bonus | 100 minus your seconds (never below 0) |
| Move bonus | +2 for every move under the maze's tile count |
| Patrol caught | −20 points per catch |

### Stars

Each level awards one to three stars for how close you came to the shortest
path: three stars within 1.5x of it, two within 2.5x. Your best stars, level and
score are saved in your browser, so you can close the tab and continue later.

### Play styles

On your first visit you choose a style. Change it any time in **Settings →
Choose a play style**.

| Style | Best for | What you get |
|---|---|---|
| 🐣 Explorer | Younger or first-time players | Wide view, arrow to the exit, no traps |
| 🎮 Classic | Most players | Small view, surprise items, portals |
| 💀 Daredevil | A challenge | Bigger mazes, locked doors, a patrol |

### Daily maze

One new maze a day, identical for everyone and always played under the same
rules. Your first finish of the day is your official result. Finish on
consecutive days to build a streak, then use **Share result**.

### Secret gift maze

Choose **Secret gift maze** in the menu, type a name (up to 10 letters) and a
message, then press **Send the gift**. The other person explores a dark maze with
no traps. When they escape, the whole maze lights up, spells their name and shows
your message. The message exists only inside the link, so anyone who has the link
can read it. Names work in Latin and Cyrillic letters.

- **Print a card** prints a card with a QR code, ready for a present. The other
  person points a phone camera at it.
- **Save picture**, on the last screen, saves the lit-up name as an image.

### Language

The game follows your browser: English, Romanian or Russian. Change it at the
bottom of the menu.

### Challenge a friend

After any level, **Challenge a friend** makes a link to that exact maze with your
moves and time to beat.

### Leveling Up

Each level increases the maze dimensions. Higher levels introduce new item types
and tougher hazards. Difficulty can be set to Easy, Normal, Hard, or Expert —
each affects maze size scaling and hazard frequency.

---

## Controls

### Keyboard (Desktop)

| Key | Action |
|---|---|
| Arrow keys / WASD | Move one cell |
| `1` | Item prompt → Use it |
| `2` | Item prompt → Pick up |
| `3` | Item prompt → Discard |
| `1` / `2` / `3` | Use inventory slot 1/2/3 (when no item prompt is open) |
| `Ctrl+Alt+1/2/3` | Drop inventory slot 1/2/3 |
| `Shift+R` | Restart the same maze |
| `Shift+N` | New game (reset to level 1) |
| `Ctrl+Enter` | Next level (on win screen) |
| `Escape` | Toggle settings panel |

### Touch (Mobile / Tablet)

Swipe on the maze to move; keep dragging to keep walking. On-screen arrow
buttons also appear automatically on touch devices.
You can force-show or force-hide them in **Settings → On-screen arrows**.

### Skipping Items

When you step on a mystery item, a prompt appears. If you don't want it,
simply press an arrow key or tap a d-pad button to walk away — the item
stays on the map for later. No button press required.

---

## Settings

Open the settings panel with the **Settings** button or press `Escape`.

### Gameplay

| Setting | Description |
|---|---|
| **Difficulty** | Easy / Normal / Hard / Expert — affects maze size and hazard frequency |
| **Maze size** | Override the automatic size (0 = auto, based on difficulty and level) |
| **Breadcrumb trail** | Tiles you have visited stay dimly lit in your view |
| **Compass arrow** | A small arrow near the heatmap always points toward the exit |
| **Inventory** | Enables picking up items to use later (3 slots, items expire after 30 moves) |
| **Keys & Doors** | Adds a locked passage and a key item that opens it |
| **No traps** | Mystery items are always helpful |
| **Portals** | Teleport pairs appear in some levels |
| **Patrol hazard** | A wandering enemy sends you back to start if it catches you |
| **Battery meter** | A power bar drains each move; at 0% your view shrinks to 1 tile |

### Display

| Setting | Description |
|---|---|
| **Renderer** | Smooth (animated canvas) or Classic (grid) |
| **Movement animation** | Lean + pop-in effect on each move (canvas renderer) |
| **Sound effects** | Audio feedback for moves, bumps, items, and wins |
| **Shake & flash** | Screen shake on traps, gold flash on reaching the exit |
| **Reduce motion** | Disables all animations for accessibility |
| **Preview size** | 3×3 (classic fog) or 5×5 (easier, recommended for younger players) |
| **On-screen arrows** | Auto (detect device) / Always show / Always hide |
| **Theme** | LED Green / Amber CRT / Ice Cyan |
| **Character colour** | Choose from 6 preset color swatches |

### Developer

| Setting | Description |
|---|---|
| **Dev map** | Shows a minimap of the entire maze (for testing only) |
| **Local leaderboard** | Saves your best runs to this browser |

---

## Items

Step on a glowing white tile to discover a mystery item. You won't know what
it is until you choose **Use it**. Your options:

- **Use it (1)** — activate the item immediately
- **Pick up (2)** — store it in your inventory for later (requires Inventory enabled)
- **Discard (3)** — destroy the item with no effect
- **Walk away** — press any movement key to leave the item on the map

### Item Types

| Icon | Item | Effect |
|---|---|---|
| 🗺 | Full Map | Reveals the entire maze and exit for 1.5 seconds |
| 🔭 | Scout | Reveals the maze layout for 3 seconds (exit hidden) |
| ⚡ | Speed Boost | Removes 10 seconds from your clock |
| 🐌 | Slow Trap | Adds 15 seconds to your clock |
| 🛡 | Immunity Ward | 12 moves of patrol protection |
| 🧭 | Compass Charm | Arrow pointing to exit for 10 seconds |
| 📡 | Radar Ping | Brief 4-second compass pulse |
| 👣 | Trail Charm | Visited tiles glow for 30 moves |
| 🗝 | Key | Opens the locked door on the map |
| 🌀 | Portal Stone | Places a teleport pair you can use |
| ❄ | Freeze Trap | Freezes the patrol hazard for 8 moves |
| 🔄 | Rotation Trap | Remaps your controls for several moves (multiplayer: affects opponents) |
| 💫 | Blind Trap | Reduces viewport size (multiplayer: affects opponents) |

---

## Inventory

With **Inventory** on (the default), you can pick up items instead of using them
immediately.

- You have **3 inventory slots**.
- Each held item expires after **30 moves** — a countdown badge shows
  remaining moves.
- Use a held item with `1/2/3` (keyboard) or the **Use** button.
- Drop a held item with `Ctrl+Alt+1/2/3` or the **Drop** button.
- When your inventory is full, the **Pick up** option is disabled until
  you use or drop an item.

The inventory panel appears on the left side of the maze. The label
"Inventory" is shown below the 3 slot boxes when the feature is enabled.

---

## Multiplayer Mode

### Creating a Room

1. Open the game and choose **Play together**.
2. Enter your name and pick **Race** or **Team escape**. For a race,
   **Race options** has Compass, Portals and Patrol hazard.
3. Click **Create a room**.
4. Friends scan the QR code, type the 4-character code, or open the link from
   **Invite friends**.

### Joining a Room

1. Scan the QR code, or choose **Play together**.
2. Enter your name and the 4-character code, then click **Join with code**.

### Team escape

For 2 to 8 players, good for a child and a parent. One player runs in the dark
and sees only what is next to them. The others see the whole map, but not the
stars or the ghost. Talk to each other, or tap the arrows to show the runner
where to go. Everyone wins together, and the runner changes every round.

### Racing

- All players race simultaneously on the same maze.
- First to reach the exit wins the round and scores 100 points.
- Rounds can be replayed — the host clicks **New round** to generate a
  new maze.
- The heatmap (Cold/Hot meter) on the right side shows your proximity
  to the exit.

### Multiplayer Features

- **Smooth camera** — walls and tiles scroll smoothly as you move,
  matching the solo experience.
- **Deliverable items** — some trap items (Rotation, Slow, Blind) hit your
  opponents instead of you.
- **Portals and patrol** — portal pairs link distant tiles; the patrol sends
  anyone it touches back to the start.
- **Renderer toggle** — switch between Smooth and Classic renderers
  during a race.

---

## Spectator View

The spectator view (`/spectator.html`) shows the full maze on a big screen —
all players visible as colored dots, items, walls, and the exit.

- Requires the host-only spectator pass (shown in the lobby).
- Designed for a TV or projector at a LAN party.
- Players cannot access this view — see the
  [Anti-Cheat](DEVELOPER.md#anti-cheat-model) section for details.

---

## Tips & Strategies

1. **Enable breadcrumbs.** Seeing where you have been prevents walking in
   circles — the single biggest time waste in fog-of-war mazes.
2. **Use the heatmap.** The Cold/Hot meter tells you whether you are getting
   closer to or farther from the exit. Move toward "Hot."
3. **Save items for emergencies.** A Full Map is more valuable when you are
   stuck than when you are already near the exit.
4. **Learn wall patterns.** Dead ends have 3 walls on the cell you are entering.
   If you see 3 borders, turn back immediately.
5. **In multiplayer, skip items you don't need.** Just keep moving — speed wins
   races. Walk past items you don't want instead of stopping to interact.
6. **Watch the trail charm timer.** 30 moves goes fast. Use the glowing trail
   to retrace efficiently before it fades.
