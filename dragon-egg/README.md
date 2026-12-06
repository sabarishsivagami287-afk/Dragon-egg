# DRAGON EGG — Fantasy 2D Browser Game

Protect enchanted dragon eggs from falling meteors, sweeping shadow wisps, and realm hazards until the hatch timer reaches `00:00` and the baby dragon safely emerges.

## Project Structure

```text
dragon-egg/
├── index.html          # Main game shell, menus, HUD, Canvas stage, and modals
├── style.css           # Fantasy UI styling, animations, and responsive layout
├── script.js           # ES6 game engine, physics, 5 levels, Web Audio synth, and save system
├── assets/
│   ├── images/         # Fantasy Dragon Egg logo SVG
│   ├── backgrounds/    # Custom SVG realm backdrops (Meadow, Highlands, Forest, Cave, Citadel)
│   ├── sprites/        # Dragon Egg emblem, Arcane Shield rune, and Baby Dragon sprite
│   └── audio/          # Web Audio API sound manifest
└── README.md           # Documentation & instructions
```

## How to Run the Game

1. Open `dragon-egg/index.html` directly in any modern browser (Chrome, Edge, Firefox, Safari) — no build step or server required.
2. Or serve the folder locally with any static server (e.g. `npx serve dragon-egg` or VS Code Live Server).

## Controls

- **Mouse / Touch:** Click or tap and drag any **Arcane Shield** to position it between incoming hazards and the Dragon Egg(s). Clicking open space in the arena moves the active shield smoothly there.
- **Keyboard:**
  - `Arrow Keys` or `W / A / S / D` — Move the active Arcane Shield
  - `Q / E` — Tilt the active shield's deflection angle
  - `Tab`, `Space`, or `1 / 2` — Switch between Arcane Shields (Levels 2–5)
  - `Esc` or `P` — Pause / Resume the game

## Five Playable Levels

1. **Level 1 — Beginner Protection (Starlit Meadow):** Single egg, static boulders, gentle falling embers, and a two-step interactive guardian guide.
2. **Level 2 — Dual Protection (Twin Peaks Highlands):** Two simultaneous Dragon Eggs, two Arcane Shields, rune barriers, and moving shadow wisps.
3. **Level 3 — Forest Challenge (Whispering Elderwood):** Moving canopy platforms, thorn barriers, and timed Elder Shrine protection zones.
4. **Level 4 — Dragon Cave (Crystal Obsidian Cavern):** Dual moving crystal platforms, pulsing crystal gate, static stalactite rocks, and tremor surges.
5. **Level 5 — Final Dragon Challenge (Celestial Dragon Citadel):** Three simultaneous Dragon Eggs, combined mechanics, timed Royal Altar defense, and final Eclipse Storm ending in the Dragon Egg Hatching sequence.

## Features

- Synthesized fantasy background music and sound effects via Web Audio API with mute & volume controls.
- Real-time HUD with realm indicator, egg integrity status, countdown timer with low-time warning animation, progress bar, score, and pause button.
- Progressive level unlocking and best score persistence saved automatically in `localStorage`.
