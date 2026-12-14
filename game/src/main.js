// Embergrid game controller: campaign flow, player actions (move / strike /
// ability / wait / undo), animated enemy phase, statuses, scoring and input
// for both mouse and keyboard. Rendering lives in render.js, rules in rules.js.
import { BOARD, VIEW, inBoard, manhattan, tileCenter } from './config.js';
import { MAPS } from './maps.js';
import { classOf, makeUnit, alive } from './units.js';
import { forecast, inRange, pathTo, reachableTiles, terrainAt, unitAt } from './rules.js';
import { computeIntent, planEnemy } from './ai.js';
import { drawGame, panelButtons } from './render.js';
import { sfx, toggleMute, isMuted } from './audio.js';
import { makeRandom } from './random.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 7);

export const state = {
  screen: 'title', mapIndex: 0, grid: MAPS[0].grid, mapName: MAPS[0].name,
  objective: MAPS[0].objective, units: [], round: 1, totalRounds: 0,
  phase: 'player', selectedId: null, actingId: null, mode: 'move',
  hover: null, cursor: null, reach: null, hoverPath: null,
  forecastTarget: null, forecastOpts: null, slamTiles: [], intent: new Set(),
  log: [], particles: [], floaters: [], projectiles: [], queue: [],
  shake: 0, time: 0, score: 0, kills: 0, banner: null, muted: false,
  rand: makeRandom(seed), undoSnapshot: null, mapStartHp: null, frozen: false,
};

function log(line) { state.log.push(line); if (state.log.length > 40) state.log.shift(); }
function announce(s) { if (statusEl) statusEl.textContent = s; }
function banner(title, sub, life = 2.6) { state.banner = { title, sub, t: 0, life }; }
function later(delay, fn) { state.queue.push({ t: delay, fn }); }
function selected() { return state.units.find((u) => u.id === state.selectedId && alive(u)) || null; }
function wardens() { return state.units.filter((u) => u.side === 'warden'); }
function foes() { return state.units.filter((u) => u.side === 'foe' && alive(u)); }

export function loadMap(index, carryHp) {
  const map = MAPS[index];
  state.mapIndex = index; state.grid = map.grid; state.mapName = map.name;
  state.objective = map.objective; state.round = 1; state.phase = 'player';
  state.slamTiles = []; state.queue = []; state.undoSnapshot = null;
  state.units = [
    ...map.wardens.map(([cls, col, row, name], i) => {
      const u = makeUnit(cls, col, row, name);
      if (carryHp && carryHp[i] != null) u.hp = Math.max(1, Math.min(u.maxHp, carryHp[i]));
      return u;
    }),
    ...map.foes.map(([cls, col, row]) => makeUnit(cls, col, row)),
  ];
  state.mapStartHp = wardens().map((u) => u.hp);
  log(`— ${map.name}: ${map.objective}`);
  selectUnit(wardens()[0]);
  refreshIntent();
}
function startCampaign() {
  state.score = 0; state.kills = 0; state.totalRounds = 0; state.log = [];
  state.rand = makeRandom(seed);
  loadMap(0, null);
  state.screen = 'play';
  banner(MAPS[0].name, MAPS[0].intro, 3.2);
  sfx.turn();
  announce('Campaign started. ' + MAPS[0].objective);
}
function refreshIntent() { state.intent = computeIntent(state); }

export function selectUnit(unit) {
  if (!unit) { state.selectedId = null; state.reach = null; return; }
  state.selectedId = unit.id;
  state.mode = unit.acted ? 'move' : 'move';
  state.reach = !unit.moved && !unit.acted ? reachableTiles(state, unit) : null;
  state.forecastTarget = null; state.hoverPath = null;
  announce(`${unit.name}, ${classOf(unit).name}, ${unit.hp} HP.`);
}
function refreshReach() {
  const u = selected();
  state.reach = u && !u.moved && !u.acted && state.mode === 'move' ? reachableTiles(state, u) : state.reach;
  if (u && (u.moved || u.acted)) state.reach = null;
}

function burst(col, row, color, n = 16, speed = 130) {
  const c = tileCenter(col, row);
  for (let i = 0; i < n; i++) {
    const a = state.rand() * Math.PI * 2, v = speed * (0.3 + state.rand() * 0.9);
    state.particles.push({ x: c.x, y: c.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 50,
      r: 2 + state.rand() * 3.5, color, t: 0, life: 0.45 + state.rand() * 0.5 });
  }
}
function floater(col, row, text, color, size = 21) {
  const c = tileCenter(col, row);
  state.floaters.push({ x: c.x, y: c.y - 34, text, color, size, t: 0, life: 1.15 });
}
function projectile(from, to, color, r = 5) {
  const a = tileCenter(from.col, from.row), b = tileCenter(to.col, to.row);
  state.projectiles.push({ x: a.x, y: a.y - 18, tx: b.x, ty: b.y - 18, t: 0, color, r });
}

function hurt(unit, dmg, source) {
  unit.hp -= dmg; unit.flash = 0.8;
  floater(unit.col, unit.row, `-${dmg}`, unit.side === 'warden' ? '#fda4af' : '#ffe9a8', dmg >= 12 ? 27 : 21);
  burst(unit.col, unit.row, unit.side === 'warden' ? '#ff8fa3' : '#ffc857', 12);
  if (unit.hp <= 0) {
    unit.hp = 0;
    burst(unit.col, unit.row, '#ffffff', 30, 190);
    floater(unit.col, unit.row, '☠ FALLEN', '#ffffff', 22);
    log(`☠ ${unit.name} (${classOf(unit).name}) has fallen${source ? ' to ' + source : ''}.`);
    sfx.die(); state.shake = Math.max(state.shake, 0.55);
    if (unit.side === 'foe') { state.kills++; state.score += 50 + (classOf(unit).boss ? 250 : classOf(unit).big ? 60 : 0); }
  } else sfx.hurt();
}

function shove(attacker, defender) {
  if (!alive(defender)) return;
  const dc = Math.sign(defender.col - attacker.col), dr = Math.sign(defender.row - attacker.row);
  const col = defender.col + dc, row = defender.row + dr;
  if (!inBoard(col, row) || terrainAt(state, col, row).wall || unitAt(state, col, row)) {
    log(`💥 ${defender.name} slams into the ruin (+3).`);
    hurt(defender, 3, 'the shove');
    return;
  }
  defender.col = col; defender.row = row;
  const t = terrainAt(state, col, row);
  if (t.name === 'Tidewater') log(`🌊 ${defender.name} is shoved into tidewater — exposed!`);
  else if (t.vent) { defender.burn = Math.max(defender.burn, 2); log(`♨ ${defender.name} lands on an ember vent and catches fire!`); }
  else log(`↪ ${defender.name} is shoved back.`);
  burst(col, row, '#a5f3fc', 10, 90);
}

/** Resolve one strike with forecast, roll, crit, class riders and a log that explains misses. */
function strike(attacker, defender, opts = {}) {
  const f = forecast(state, attacker, defender, opts);
  const roll = Math.floor(state.rand() * 100) + 1;
  const cls = classOf(attacker);
  if (f.ranged) projectile(attacker, defender, attacker.cls === 'pyro' ? '#ff9a3c' : attacker.cls === 'tide' ? '#37c8d9' : '#d9f99d', attacker.cls === 'pyro' ? 7 : 4.5);
  if (attacker.cls === 'knight' || attacker.cls === 'husk' || attacker.cls === 'brute' || attacker.cls === 'tyrant') sfx.sword();
  else if (attacker.cls === 'archer') sfx.bow();
  else if (attacker.cls === 'pyro') sfx.fire();
  else sfx.wave();
  if (roll > f.hit) {
    floater(defender.col, defender.row, 'MISS', '#cbd5e1', 20);
    log(`✗ ${attacker.name} misses ${defender.name} (rolled ${roll} vs ${f.hit}%${f.reasons.length ? '; ' + f.reasons.join(', ') : ''}).`);
    sfx.miss();
    return false;
  }
  const crit = state.rand() * 100 < f.crit;
  const dmg = crit ? f.critDmg : f.dmg;
  if (crit) floater(defender.col, defender.row, 'CRIT!', '#facc15', 24);
  log(`${crit ? '★ CRIT! ' : ''}${attacker.name} hits ${defender.name} for ${dmg}${f.reasons.length ? ' (' + f.reasons.join(', ') + ')' : ''}.`);
  if (attacker.side === 'warden') state.score += dmg;
  hurt(defender, dmg, attacker.name);
  if (!alive(defender)) return true;
  if (opts.root) { defender.rooted = true; log(`⚓ ${defender.name} is pinned and cannot move next turn.`); }
  if (opts.burn) { defender.burn = Math.max(defender.burn, 2); log(`♨ ${defender.name} is Burning.`); }
  if (cls.poison) { defender.poison = Math.max(defender.poison, 2); log(`☠ ${defender.name} is poisoned.`); }
  if (opts.shove || attacker.cls === 'tide') shove(attacker, defender);
  if (cls.aoe && !opts.noSplash) {
    for (const other of foes().filter((u) => u !== defender && manhattan(u, defender) === 1)) {
      log(`🔥 Splash catches ${other.name} for 3.`);
      hurt(other, 3, 'splash fire');
    }
  }
  return true;
}

function afterAction(unit) {
  unit.acted = true; unit.moved = true;
  state.reach = null; state.forecastTarget = null;
  refreshIntent();
  if (checkEnd()) return;
  const next = wardens().find((u) => alive(u) && !u.acted);
  if (next && state.phase === 'player') selectUnit(next);
  else if (state.phase === 'player') log('All wardens have acted — END TURN when ready.');
}

function doMove(unit, col, row) {
  const reach = state.reach || reachableTiles(state, unit);
  const path = pathTo(reach, col, row);
  state.undoSnapshot = { unitId: unit.id, col: unit.col, row: unit.row };
  unit.walk = path.slice();
  unit.col = col; unit.row = row; unit.moved = true;
  state.reach = null; state.hoverPath = null;
  sfx.move();
  const t = terrainAt(state, col, row);
  log(`${unit.name} moves to ${t.name.toLowerCase()}${t.high ? ' (high ground!)' : t.cover ? ' (reed cover)' : ''}.`);
  // after moving, default to strike mode if a target is in reach
  const foesInReach = foes().filter((f) => inRange(state, unit, f));
  state.mode = foesInReach.length ? 'attack' : 'move';
  refreshIntent();
}

function doAbility(unit, col, row) {
  const target = unitAt(state, col, row);
  const ab = classOf(unit).ability;
  if (!ab || unit.cooldown > 0) return false;
  if (unit.cls === 'knight') {
    if (!target || target.side !== 'foe' || manhattan(unit, target) !== 1) return false;
    log(`🛡 ${unit.name} uses Shield Slam on ${target.name}!`);
    strike(unit, target, { atk: 8, shove: true, noSplash: true });
  } else if (unit.cls === 'archer') {
    if (!target || target.side !== 'foe' || !inRange(state, unit, target)) return false;
    log(`🏹 ${unit.name} looses a Pinning Shot at ${target.name}!`);
    strike(unit, target, { root: true });
  } else if (unit.cls === 'pyro') {
    if (manhattan(unit, { col, row }) > 3) return false;
    log(`🔥 ${unit.name} unleashes Ember Nova!`);
    sfx.fire(); state.shake = Math.max(state.shake, 0.7);
    burst(col, row, '#ff9a3c', 46, 230); burst(col, row, '#ffd166', 30, 160);
    for (const foe of foes().filter((u) => Math.abs(u.col - col) <= 1 && Math.abs(u.row - row) <= 1)) {
      hurt(foe, 7, 'Ember Nova');
      if (alive(foe)) foe.burn = Math.max(foe.burn, 2);
      if (unit.side === 'warden') state.score += 7;
    }
    floater(col, row, 'EMBER NOVA', '#ffb37a', 24);
  } else if (unit.cls === 'tide') {
    if (!target || target.side !== 'warden' || manhattan(unit, target) > 3) return false;
    const healed = Math.min(12, target.maxHp - target.hp);
    target.hp += healed; target.burn = 0; target.poison = 0;
    floater(target.col, target.row, `+${healed} ♥`, '#78ffaa', 23);
    burst(target.col, target.row, '#78ffaa', 18, 90);
    log(`🌊 ${unit.name}'s Mending Wave heals ${target.name} for ${healed} and washes away afflictions.`);
    sfx.heal(); state.score += healed;
  }
  unit.cooldown = ab.cooldown + 1; // ticks down at each warden-turn start
  afterAction(unit);
  return true;
}

function checkEnd() {
  if (state.screen !== 'play') return true;
  if (!wardens().some(alive)) {
    state.screen = 'defeat'; sfx.defeat();
    announce('Defeat. Press Enter to try again.');
    return true;
  }
  if (!foes().length) {
    state.score += 200;
    if (state.mapIndex >= MAPS.length - 1) {
      state.score += 500 + wardens().filter(alive).reduce((s, u) => s + u.hp, 0) * 2;
      state.screen = 'victory'; sfx.victory();
    } else {
      state.screen = 'mapclear'; sfx.victory();
      banner('MAP CLEARED!', `${state.mapName} is safe. The wardens mend and press on.`, 3);
    }
    return true;
  }
  return false;
}

function tickStatuses(units, phaseName) {
  for (const u of units.filter(alive)) {
    const t = terrainAt(state, u.col, u.row);
    if (t.name === 'Tidewater' && u.burn > 0) { u.burn = 0; log(`🌊 The tide douses ${u.name}'s flames.`); }
    if (u.burn > 0) { log(`♨ ${u.name} burns for 3.`); hurt(u, 3, 'burning'); u.burn--; }
    if (alive(u) && u.poison > 0) { log(`☠ Venom ticks on ${u.name} for 2.`); hurt(u, 2, 'venom'); u.poison--; }
    if (alive(u) && t.vent && u.burn === 0) { u.burn = 2; log(`♨ ${u.name} ends the ${phaseName} on an ember vent — Burning!`); }
  }
}

function endPlayerTurn() {
  if (state.phase !== 'player' || state.screen !== 'play') return;
  tickStatuses(wardens(), 'turn');
  if (checkEnd()) return;
  state.phase = 'enemy'; state.selectedId = null; state.reach = null; state.forecastTarget = null;
  banner('DROWNED TURN', 'The host stirs beneath the tide…', 1.4);
  log('— Drowned turn —');
  const order = foes().slice().sort((a, b) => classOf(b).speed - classOf(a).speed);
  let delay = 0.85;
  for (const foe of order) {
    later(delay, () => enemyAct(foe));
    delay += 1.05;
  }
  later(delay + 0.3, startPlayerTurn);
}

function enemyAct(foe) {
  if (!alive(foe) || state.screen !== 'play') return;
  state.actingId = foe.id;
  // Tide Tyrant slam: resolve last turn's telegraph, or paint a new one.
  if (classOf(foe).boss && state.slamTiles.length) {
    log('👑 The Tide Tyrant SLAMS the marked tiles!');
    sfx.fire(); state.shake = 1;
    for (const s of state.slamTiles) burst(s.col, s.row, '#f43f5e', 14, 180);
    for (const w of wardens().filter(alive)) {
      if (state.slamTiles.some((s) => s.col === w.col && s.row === w.row)) hurt(w, 14, 'the slam');
    }
    state.slamTiles = [];
    if (checkEnd()) return;
  }
  const plan = planEnemy(state, foe);
  if (plan.path.length) {
    foe.walk = plan.path.slice();
    foe.col = plan.dest.col; foe.row = plan.dest.row;
    sfx.move();
  }
  if (classOf(foe).boss && (state.round % 2 === 0 || foe.hp <= foe.maxHp * 0.55) && !state.slamTiles.length) {
    // telegraph a 3x3 slam on the densest warden cluster
    let bestTile = null, bestCount = -1;
    for (const w of wardens().filter(alive)) {
      const count = wardens().filter((o) => alive(o) && Math.abs(o.col - w.col) <= 1 && Math.abs(o.row - w.row) <= 1).length;
      if (count > bestCount) { bestCount = count; bestTile = w; }
    }
    if (bestTile) {
      state.slamTiles = [];
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
        const col = bestTile.col + dc, row = bestTile.row + dr;
        if (inBoard(col, row)) state.slamTiles.push({ col, row });
      }
      log('⚠ The Tide Tyrant raises its trident — red tiles slam next turn. MOVE!');
      floater(foe.col, foe.row, '⚠ SLAM INCOMING', '#fda4af', 20);
      sfx.turn();
      return; // telegraphing is its action
    }
  }
  if (plan.target && alive(plan.target)) {
    later(0.38, () => {
      if (alive(foe) && alive(plan.target) && inRange(state, foe, plan.target)) {
        strike(foe, plan.target);
        checkEnd();
      }
    });
  } else {
    log(`${foe.name} advances through the shallows.`);
  }
}

function startPlayerTurn() {
  if (state.screen !== 'play') return;
  tickStatuses(foes(), 'turn');
  for (const foe of foes()) foe.rooted = false;
  if (checkEnd()) return;
  state.round++; state.totalRounds++;
  state.phase = 'player'; state.actingId = null;
  for (const w of wardens()) {
    w.moved = false; w.acted = false; w.rooted = false;
    if (w.cooldown > 0) w.cooldown--;
  }
  banner(`ROUND ${state.round}`, 'Wardens, to arms!', 1.3);
  log(`— Round ${state.round}: warden turn —`);
  sfx.turn();
  const first = wardens().find(alive);
  if (first) selectUnit(first);
  refreshIntent();
}

function clickTile(col, row) {
  if (state.screen !== 'play' || state.phase !== 'player' || !inBoard(col, row)) return;
  const clicked = unitAt(state, col, row);
  const sel = selected();
  if (clicked && clicked.side === 'warden' && (!sel || clicked.id !== sel.id)) {
    selectUnit(clicked); sfx.select(); return;
  }
  if (!sel || sel.acted) { if (clicked) selectUnit(clicked); return; }
  if (state.mode === 'ability') { if (doAbility(sel, col, row)) return; }
  if (clicked && clicked.side === 'foe' && inRange(state, sel, clicked)) {
    strike(sel, clicked, sel.cls === 'pyro' ? { burn: true } : {});
    afterAction(sel);
    return;
  }
  if (!sel.moved && state.reach?.has(col + ',' + row) && !(col === sel.col && row === sel.row)) {
    doMove(sel, col, row);
    return;
  }
  if (clicked && clicked.side === 'foe') {
    const [lo, hi] = classOf(sel).range;
    log(`✗ ${clicked.name} is out of ${sel.name}'s range (${lo}–${hi}). Move closer${lo > 1 ? ' — but not adjacent' : ''}.`);
    floater(col, row, 'OUT OF RANGE', '#fda4af', 16);
  }
}

function setMode(mode) {
  const sel = selected();
  if (!sel || sel.acted || state.phase !== 'player') return;
  if (mode === 'ability' && sel.cooldown > 0) { log(`✦ ${classOf(sel).ability.name} is on cooldown (${sel.cooldown}).`); return; }
  state.mode = mode;
  state.reach = mode === 'move' && !sel.moved ? reachableTiles(state, sel) : null;
  sfx.select();
}
function doWait() {
  const sel = selected();
  if (!sel || sel.acted || state.phase !== 'player') return;
  log(`${sel.name} holds position and watches the tide.`);
  afterAction(sel);
}
function doUndo() {
  const snap = state.undoSnapshot;
  const sel = selected();
  if (!snap || !sel || sel.id !== snap.unitId || sel.acted) { log('↩ Nothing to undo.'); return; }
  sel.col = snap.col; sel.row = snap.row; sel.walk = [];
  sel.moved = false; state.mode = 'move';
  state.reach = reachableTiles(state, sel);
  state.undoSnapshot = null;
  log(`↩ ${sel.name} steps back.`);
  refreshIntent();
}
function nextWarden() {
  const list = wardens().filter((u) => alive(u) && !u.acted);
  if (!list.length) return;
  const idx = list.findIndex((u) => u.id === state.selectedId);
  selectUnit(list[(idx + 1) % list.length]);
  sfx.select();
}
function advanceScreen() {
  if (state.screen === 'title' || state.screen === 'victory' || state.screen === 'defeat') startCampaign();
  else if (state.screen === 'mapclear') {
    const carry = wardens().map((u) => Math.min(u.maxHp, Math.max(Math.ceil(u.maxHp / 2), u.hp + Math.ceil(u.maxHp / 2))));
    loadMap(state.mapIndex + 1, carry);
    state.screen = 'play';
    banner(MAPS[state.mapIndex].name, MAPS[state.mapIndex].intro, 3.2);
    sfx.turn();
  }
}

// ---- input ----
function toView(e) {
  const r = canvas.getBoundingClientRect();
  return { x: (e.clientX - r.left) * VIEW.width / r.width, y: (e.clientY - r.top) * VIEW.height / r.height };
}
function tileAtPoint(p) {
  const col = Math.floor((p.x - BOARD.x) / BOARD.tile), row = Math.floor((p.y - BOARD.y) / BOARD.tile);
  return inBoard(col, row) ? { col, row } : null;
}
function updateHover(tile) {
  state.hover = tile;
  state.forecastTarget = null; state.hoverPath = null;
  const sel = selected();
  if (!tile || !sel || state.phase !== 'player') return;
  const target = unitAt(state, tile.col, tile.row);
  if (state.mode === 'move' && state.reach?.has(tile.col + ',' + tile.row)) {
    state.hoverPath = pathTo(state.reach, tile.col, tile.row);
  }
  if (target && target.side === 'foe' && (state.mode === 'attack' || state.mode === 'ability' || inRange(state, sel, target))) {
    if (inRange(state, sel, target) || (state.mode === 'ability' && sel.cls === 'knight')) {
      state.forecastTarget = target;
      state.forecastOpts = state.mode === 'ability' && sel.cls === 'knight' ? { atk: 8 } : null;
    }
  }
}
canvas.addEventListener('mousemove', (e) => updateHover(tileAtPoint(toView(e))));
canvas.addEventListener('click', (e) => {
  const p = toView(e);
  if (state.screen !== 'play') { advanceScreen(); return; }
  for (const b of panelButtons(state)) {
    if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) {
      if (b.action === 'endturn') endPlayerTurn();
      else if (b.action === 'wait') doWait();
      else if (b.action === 'undo') doUndo();
      else setMode(b.action);
      return;
    }
  }
  const tile = tileAtPoint(p);
  if (tile) { state.cursor = tile; clickTile(tile.col, tile.row); updateHover(tile); }
});
window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (k === 'm') { state.muted = toggleMute(); log(state.muted ? '🔇 Sound off.' : '🔊 Sound on.'); return; }
  if (state.screen !== 'play') { if (k === 'enter' || k === ' ') advanceScreen(); return; }
  if (k === 'tab') { e.preventDefault(); nextWarden(); }
  else if (k === '1') setMode('attack');
  else if (k === '2') setMode('ability');
  else if (k === '3') doWait();
  else if (k === 'u') doUndo();
  else if (k === ' ') { e.preventDefault(); endPlayerTurn(); }
  else if (k === 'escape') { state.mode = 'move'; refreshReach(); }
  else if (['w', 'a', 's', 'd', 'arrowup', 'arrowleft', 'arrowdown', 'arrowright'].includes(k)) {
    const cur = state.cursor || (selected() ? { col: selected().col, row: selected().row } : { col: 0, row: 0 });
    if (k === 'w' || k === 'arrowup') cur.row--;
    if (k === 's' || k === 'arrowdown') cur.row++;
    if (k === 'a' || k === 'arrowleft') cur.col--;
    if (k === 'd' || k === 'arrowright') cur.col++;
    cur.col = Math.max(0, Math.min(BOARD.cols - 1, cur.col));
    cur.row = Math.max(0, Math.min(BOARD.rows - 1, cur.row));
    state.cursor = cur; updateHover(cur);
  } else if (k === 'enter' && state.cursor) {
    clickTile(state.cursor.col, state.cursor.row);
    updateHover(state.cursor);
  }
});

// ---- main loop ----
function resize() {
  const scale = Math.min(window.innerWidth / VIEW.width, window.innerHeight / VIEW.height);
  canvas.width = VIEW.width; canvas.height = VIEW.height;
  canvas.style.width = VIEW.width * scale + 'px';
  canvas.style.height = VIEW.height * scale + 'px';
  canvas.style.left = (window.innerWidth - VIEW.width * scale) / 2 + 'px';
  canvas.style.top = (window.innerHeight - VIEW.height * scale) / 2 + 'px';
}
window.addEventListener('resize', resize);
resize();

let last = performance.now();
function tick(now) {
  const dt = state.frozen ? 0 : Math.min(0.05, (now - last) / 1000);
  last = now;
  state.time += dt;
  state.shake = Math.max(0, state.shake - dt * 1.6);
  if (state.banner) { state.banner.t += dt; if (state.banner.t > state.banner.life) state.banner = null; }
  // queued enemy-phase steps
  for (const q of state.queue) q.t -= dt;
  const ready = state.queue.filter((q) => q.t <= 0);
  state.queue = state.queue.filter((q) => q.t > 0);
  for (const q of ready) q.fn();
  // walking animation along paths
  for (const u of state.units) {
    u.flash = Math.max(0, u.flash - dt * 2.2);
    if (u.walk?.length) {
      const target = u.walk[0];
      const dx = target.col - u.px, dy = target.row - u.py;
      const dist = Math.hypot(dx, dy), step = dt * 5.2;
      if (dist <= step) { u.px = target.col; u.py = target.row; u.walk.shift(); }
      else { u.px += dx / dist * step; u.py += dy / dist * step; }
    } else { u.px += (u.col - u.px) * Math.min(1, dt * 10); u.py += (u.row - u.py) * Math.min(1, dt * 10); }
  }
  for (const p of state.particles) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 260 * dt; }
  state.particles = state.particles.filter((p) => p.t < p.life);
  for (const f of state.floaters) f.t += dt;
  state.floaters = state.floaters.filter((f) => f.t < f.life);
  for (const pr of state.projectiles) pr.t += dt * 2.6;
  state.projectiles = state.projectiles.filter((pr) => pr.t < 1);
  drawGame(ctx, state);
  requestAnimationFrame(tick);
}

loadMap(0, null);
const shot = params.get('shot');
if (shot) {
  stageShot(state, shot, { loadMap, selectUnit, refreshIntent, log, banner });
  state.frozen = true;
  state.time = 1.37;
}
requestAnimationFrame(tick);
export { startCampaign, endPlayerTurn, clickTile };
