# Embergrid — Wardens of the Drowned Coast

[![make.fun](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/jajanb923-netizen/best-turn-based-tactics-game-20261213-1600/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/jajanb923-netizen/best-turn-based-tactics-game-20261213-1600/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)

A complete, original turn-based tactics game for the
[make.fun best turn-based tactics game bounty](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600).
The tide drowned the harbour, and something wearing its crown — **the Tide
Tyrant** — now rules the coast. Command four wardens across **three
hand-built maps** (Saltmarsh Gate, the Ember Causeway, the Throne of the
Drowned Coast) and take the coast back, tile by tile. Every map ends: clear
the drowned host to advance, slay the Tyrant to win.

## The wardens

- **Bram, Ember Knight** — armoured front line; *Shield Slam* bashes a foe and
  shoves it one tile (into tidewater or an ember vent, ideally).
- **Sella, Gull Archer** — range 2–4 bow, blind up close; *Pinning Shot* roots
  a foe so it cannot move next turn.
- **Ivo, Cinder Pyromancer** — splash fire that sets foes Burning; *Ember
  Nova* blasts a whole 3×3 cluster.
- **Maren, Tidecaller** — her wave attack shoves foes back; *Mending Wave*
  heals 12 HP and washes away Burn and venom.

Against them: Salt Husks, venomous Eel Spitters, the shipwreck Wreck Brute,
fast Lantern Wraiths that hunt your back line, and the Tide Tyrant, whose
crushing slam is telegraphed in red a full turn ahead — step out, then strike.

## Positioning is the game

- **High rock** extends ranged reach by 1 and adds +2 damage downhill.
- **Reed cover** grants +25 dodge against ranged attacks.
- **Tidewater** slows movement, exposes whoever stands in it, and douses Burn.
- **Ember vents** set anyone ending a turn on them Burning.
- **Sunken ruins and braziers** block movement and line of sight.
- Every strike **previews its forecast** — damage, hit %, crit, and exactly
  which terrain modifier moved the numbers — and the battle log explains every
  miss with the roll. Red **!** marks show which foes can reach a warden next
  turn; the top bar shows the full turn order by speed.
- The enemy AI scores every tile it can reach and every strike it could make
  (expected damage, kills, target value, its own exposure), so cover, shoves
  and pins genuinely change its mind. Undo a move with **U** before acting.

## Controls

- **Mouse** — click a warden, click a cyan move tile, hover a foe for the
  forecast, click to strike. Buttons for Attack / Ability / Wait / End Turn.
- **Keyboard** — Tab next warden · 1 attack · 2 ability · 3 wait · U undo ·
  WASD/arrows + Enter cursor · Space end turn · M mute.

Procedural WebAudio sound, no audio files, no network: open `game/index.html`
from any static server (`node serve.ts`, then http://localhost:8080).

## Layout

- `game/src/config.js` — board geometry, terrain table, palette
- `game/src/maps.js` — the three coastal maps
- `game/src/units.js` — warden and drowned-host classes and abilities
- `game/src/rules.js` — movement ranges, line of sight, damage forecasts
- `game/src/ai.js` — enemy planning and intent marks
- `game/src/render.js` — canvas renderer: coast, silhouettes, overlays, panels
- `game/src/main.js` — campaign flow, actions, enemy phase, input
- `game/src/shots.js` — deterministic screenshot scenes
- `game/src/audio.js` — procedural sound
- `main.ts` — hand-in program (copies `game/` + `screenshots/`, writes the dossier)
