// Pure tactics rules: terrain, movement ranges, line of sight and damage forecasts.
// The forecast is the heart of the game feel: every shot previews its damage, its hit
// chance, and exactly which terrain or height modifier moved those numbers.
import { BOARD, TERRAIN, inBoard, key, manhattan } from './config.js';
import { classOf, alive } from './units.js';

export function terrainAt(state, col, row) {
  if (!inBoard(col, row)) return TERRAIN['#'];
  return TERRAIN[state.grid[row][col]] || TERRAIN['.'];
}
export function unitAt(state, col, row) {
  return state.units.find((u) => alive(u) && u.col === col && u.row === row) || null;
}
export function isWall(state, col, row) { return !!terrainAt(state, col, row).wall; }

/** Dijkstra movement range: map of "col,row" -> {cost, from} for every tile the unit can end on. */
export function reachableTiles(state, unit) {
  const cls = classOf(unit);
  const budget = unit.rooted ? 0 : cls.move;
  const best = new Map();
  const start = key(unit.col, unit.row);
  best.set(start, { col: unit.col, row: unit.row, cost: 0, from: null });
  const queue = [{ col: unit.col, row: unit.row, cost: 0 }];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    if (cur.cost > (best.get(key(cur.col, cur.row))?.cost ?? 99)) continue;
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const col = cur.col + dc, row = cur.row + dr;
      if (!inBoard(col, row)) continue;
      const t = terrainAt(state, col, row);
      if (t.wall) continue;
      const occupant = unitAt(state, col, row);
      if (occupant && occupant.side !== unit.side) continue; // cannot pass through foes
      const step = cls.flying ? 1 : t.moveCost;
      const cost = cur.cost + step;
      if (cost > budget) continue;
      const k = key(col, row);
      if (cost < (best.get(k)?.cost ?? 99)) {
        best.set(k, { col, row, cost, from: key(cur.col, cur.row) });
        queue.push({ col, row, cost });
      }
    }
  }
  // Ending tiles must be unoccupied (passing through an ally is fine).
  for (const [k, v] of [...best]) {
    const occ = unitAt(state, v.col, v.row);
    if (occ && occ !== unit) best.delete(k);
  }
  return best;
}

/** Reconstruct the walked path to a reachable tile, start excluded. */
export function pathTo(reach, col, row) {
  const path = [];
  let k = key(col, row);
  while (k && reach.has(k)) {
    const node = reach.get(k);
    if (!node.from) break;
    path.unshift({ col: node.col, row: node.row });
    k = node.from;
  }
  return path;
}

/** Bresenham line of sight; ruins and braziers block ranged fire. */
export function hasLineOfSight(state, a, b) {
  let x = a.col, y = a.row;
  const dx = Math.abs(b.col - x), dy = Math.abs(b.row - y);
  const sx = x < b.col ? 1 : -1, sy = y < b.row ? 1 : -1;
  let err = dx - dy, guard = 0;
  while ((x !== b.col || y !== b.row) && guard++ < 40) {
    const e2 = 2 * err;
    if (e2 > -dy) { err -= dy; x += sx; }
    if (e2 < dx) { err += dx; y += sy; }
    if (x === b.col && y === b.row) break;
    if (isWall(state, x, y)) return false;
  }
  return true;
}

export function effectiveRange(state, unit) {
  const [lo, hi] = classOf(unit).range;
  const highBonus = terrainAt(state, unit.col, unit.row).high && hi > 1 ? 1 : 0;
  return [lo, hi + highBonus];
}
export function inRange(state, attacker, target, rangeOverride) {
  const [lo, hi] = rangeOverride || effectiveRange(state, attacker);
  const d = manhattan(attacker, target);
  if (d < lo || d > hi) return false;
  if (hi > 1 && d > 1 && !hasLineOfSight(state, attacker, target)) return false;
  return true;
}

/** All tiles a unit could strike from where it stands (for the range overlay). */
export function attackTiles(state, unit, rangeOverride) {
  const [lo, hi] = rangeOverride || effectiveRange(state, unit);
  const tiles = [];
  for (let row = 0; row < BOARD.rows; row++) for (let col = 0; col < BOARD.cols; col++) {
    const d = Math.abs(col - unit.col) + Math.abs(row - unit.row);
    if (d < lo || d > hi) continue;
    if (hi > 1 && d > 1 && !hasLineOfSight(state, unit, { col, row })) continue;
    tiles.push({ col, row });
  }
  return tiles;
}

/**
 * Damage forecast with named modifiers, shown before the player commits and
 * quoted in the log afterwards so a miss always explains itself.
 */
export function forecast(state, attacker, defender, opts = {}) {
  const aCls = classOf(attacker), dCls = classOf(defender);
  const aTerr = terrainAt(state, attacker.col, attacker.row);
  const dTerr = terrainAt(state, defender.col, defender.row);
  const ranged = manhattan(attacker, defender) > 1;
  const reasons = [];
  let hit = ranged ? 85 : 92;
  let dmg = (opts.atk ?? aCls.atk) - dCls.def - dTerr.def;
  if (aTerr.high && ranged) { hit += 10; dmg += 2; reasons.push('high ground +10 hit, +2 dmg'); }
  if (dTerr.high) { hit -= 10; reasons.push('defender on high rock -10 hit'); }
  if (dTerr.cover && ranged) { hit -= 25; reasons.push('reed cover -25 hit'); }
  if (dTerr.name === 'Tidewater') { hit += 10; reasons.push('exposed in tidewater +10 hit'); }
  if (dCls.flying) { hit -= 10; reasons.push('wraith drifts -10 hit'); }
  if (defender.rooted) { hit += 15; reasons.push('rooted target +15 hit'); }
  dmg = Math.max(1, dmg);
  hit = Math.max(25, Math.min(98, hit));
  return {
    hit, dmg, crit: 10, critDmg: Math.ceil(dmg * 1.5), ranged, reasons,
    lethal: dmg >= defender.hp, expected: (hit / 100) * dmg,
  };
}
