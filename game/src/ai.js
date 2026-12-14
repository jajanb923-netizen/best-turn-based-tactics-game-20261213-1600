// Drowned-host AI: every foe evaluates every tile it can reach and every warden
// it could strike from there, scoring expected damage, kills, target value and
// its own exposure — so positioning, cover and shoves genuinely change its mind.
import { manhattan } from './config.js';
import { classOf, alive } from './units.js';
import { forecast, inRange, pathTo, reachableTiles, terrainAt } from './rules.js';

function tileSafety(state, unit, col, row) {
  const t = terrainAt(state, col, row);
  let score = t.def * 2 + (t.cover ? 3 : 0) + (t.high ? 3 : 0);
  if (t.name === 'Tidewater') score -= 4;
  if (t.vent) score -= 6;
  // standing next to several wardens is asking to be surrounded
  for (const w of state.units) {
    if (w.side === 'warden' && alive(w) && Math.abs(w.col - col) + Math.abs(w.row - row) === 1) score -= 2.5;
  }
  return score;
}

function targetValue(unit, target) {
  let v = 0;
  if (target.cls === 'tide') v += 6;          // kill the healer first
  if (target.cls === 'pyro') v += 4;
  if (target.cls === 'archer') v += 3;
  v += (1 - target.hp / target.maxHp) * 8;    // finish the wounded
  if (unit.cls === 'wraith') v += (30 - target.hp) * 0.35; // wraiths hunt the back line
  return v;
}

/** Plan one foe activation: {path, dest, target|null}. */
export function planEnemy(state, unit) {
  const reach = reachableTiles(state, unit);
  const wardens = state.units.filter((u) => u.side === 'warden' && alive(u));
  let best = null;
  for (const tile of reach.values()) {
    const ghost = { ...unit, col: tile.col, row: tile.row };
    const safety = tileSafety(state, unit, tile.col, tile.row);
    for (const target of wardens) {
      if (!inRange(state, ghost, target)) continue;
      const f = forecast(state, ghost, target);
      let score = f.expected * 2 + targetValue(unit, target) + safety;
      if (f.lethal) score += 40;
      if (classOf(unit).poison) score += 3;
      if (!best || score > best.score) {
        best = { score, dest: tile, path: pathTo(reach, tile.col, tile.row), target };
      }
    }
  }
  if (best) return best;
  // No strike available: advance on the nearest warden, preferring safe ground.
  let bestMove = null;
  for (const tile of reach.values()) {
    const nearest = Math.min(...wardens.map((w) => Math.abs(w.col - tile.col) + Math.abs(w.row - tile.row)));
    const score = -nearest * 3 + tileSafety(state, unit, tile.col, tile.row);
    if (!bestMove || score > bestMove.score) {
      bestMove = { score, dest: tile, path: pathTo(reach, tile.col, tile.row), target: null };
    }
  }
  return bestMove || { dest: { col: unit.col, row: unit.row }, path: [], target: null };
}

/** Which foes could strike a warden next turn (drives the red intent marks). */
export function computeIntent(state) {
  const set = new Set();
  const wardens = state.units.filter((u) => u.side === 'warden' && alive(u));
  for (const foe of state.units) {
    if (foe.side !== 'foe' || !alive(foe) || foe.rooted) continue;
    const reach = classOf(foe).move + classOf(foe).range[1];
    if (wardens.some((w) => manhattan(foe, w) <= reach)) set.add(foe.id);
  }
  return set;
}
