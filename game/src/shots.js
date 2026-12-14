// Screenshot scenes (?shot=cover|battle|boss|victory). Each stages a real
// mid-game position through the game's own state and rules — units placed on
// real terrain, real move/range overlays, real forecast — then freezes time
// so the same seed always renders the same frame.
import { reachableTiles } from './rules.js';

function place(state, cls, col, row, hp) {
  const u = state.units.find((x) => x.cls === cls && x.hp > 0) || state.units.find((x) => x.cls === cls);
  u.col = col; u.row = row; u.px = col; u.py = row; u.walk = [];
  if (hp != null) u.hp = hp;
  return u;
}
function foeAt(state, index, col, row, hp) {
  const foes = state.units.filter((u) => u.side === 'foe');
  const u = foes[index];
  u.col = col; u.row = row; u.px = col; u.py = row; u.walk = [];
  if (hp != null) u.hp = hp;
  return u;
}
function common(state, api, round, score, kills) {
  state.screen = 'play'; state.phase = 'player'; state.round = round;
  state.score = score; state.kills = kills; state.banner = null; state.queue = [];
  api.refreshIntent();
}

export function stageShot(state, name, api) {
  state.log = [];
  if (name === 'battle') {
    api.loadMap(1, [26, 17, 19, 20]);
    const pyro = place(state, 'pyro', 4, 4);
    place(state, 'knight', 6, 5, 24); place(state, 'archer', 6, 1, 17); place(state, 'tide', 3, 5, 20);
    const brute = foeAt(state, 1, 7, 4, 27);
    foeAt(state, 0, 7, 3, 12); foeAt(state, 5, 8, 5, 16); foeAt(state, 2, 8, 2, 14);
    foeAt(state, 4, 8, 7, 15); foeAt(state, 3, 11, 6, 9); foeAt(state, 6, 6, 6, 16);
    common(state, api, 3, 640, 6);
    api.log('🛡 Bram shoves a Salt Husk into tidewater — exposed!');
    api.log('🏹 Sella pins the Eel Spitter from high rock.');
    api.log('🔥 Ivo readies Ember Nova over the clustered host…');
    api.selectUnit(pyro);
    state.mode = 'ability'; state.reach = null;
    state.hover = { col: 7, row: 4 };
    state.forecastTarget = brute; state.forecastOpts = null;
    return;
  }
  if (name === 'boss') {
    api.loadMap(2, [28, 18, 16, 21]);
    const knight = place(state, 'knight', 6, 4, 28);
    place(state, 'archer', 1, 1, 18); place(state, 'pyro', 3, 6, 16); place(state, 'tide', 4, 5, 21);
    foeAt(state, 0, 9, 4, 34); foeAt(state, 1, 8, 2, 26); foeAt(state, 2, 10, 6, 15);
    foeAt(state, 3, 11, 3, 14);
    const burning = foeAt(state, 4, 7, 5, 9); burning.burn = 2;
    foeAt(state, 5, 7, 3, 16); foeAt(state, 6, 11, 7, 11);
    common(state, api, 4, 1210, 13);
    state.slamTiles = [];
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      state.slamTiles.push({ col: 6 + dc, row: 4 + dr });
    }
    api.log('👑 The Tide Tyrant raises its trident — red tiles slam next turn. MOVE!');
    api.log('♨ A Salt Husk burns on the ember vent.');
    api.log('🌊 Maren mends Bram for 12 and washes away venom.');
    api.selectUnit(knight);
    state.mode = 'move';
    state.reach = reachableTiles(state, knight);
    state.hover = { col: 4, row: 3 };
    state.hoverPath = [{ col: 5, row: 4 }, { col: 5, row: 3 }, { col: 4, row: 3 }];
    return;
  }
  if (name === 'victory') {
    api.loadMap(2, [24, 15, 12, 19]);
    for (const u of state.units) if (u.side === 'foe') u.hp = 0;
    common(state, api, 6, 2140, 20);
    state.totalRounds = 17;
    state.screen = 'victory';
    api.log('👑 The Tide Tyrant sinks beneath its own harbour bell.');
    return;
  }
  // cover: map I mid-battle, archer on high rock with a live forecast
  api.loadMap(0, [27, 20, 19, 22]);
  const archer = place(state, 'archer', 1, 2, 20);
  place(state, 'knight', 6, 4, 27); place(state, 'pyro', 3, 6, 19); place(state, 'tide', 2, 7, 22);
  foeAt(state, 0, 7, 4, 10); foeAt(state, 1, 8, 3, 16);
  const spitter = foeAt(state, 2, 6, 2, 14);
  foeAt(state, 3, 8, 6, 13); foeAt(state, 4, 9, 4, 15); foeAt(state, 5, 10, 7, 16);
  common(state, api, 2, 310, 2);
  api.log('🛡 Bram holds the causeway against two husks.');
  api.log('♨ Ivo sets a Salt Husk Burning; the tide will douse it if it retreats.');
  api.log('🏹 Sella climbs high rock — +1 range, +2 damage downhill.');
  api.selectUnit(archer);
  state.mode = 'attack'; state.reach = null;
  state.hover = { col: 6, row: 2 };
  state.forecastTarget = spitter; state.forecastOpts = null;
}
