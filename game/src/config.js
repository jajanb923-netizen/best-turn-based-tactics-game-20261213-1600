// Embergrid board geometry, palette and tuning constants.
export const VIEW = { width: 1280, height: 720 };
export const BOARD = { cols: 12, rows: 9, tile: 68, x: 24, y: 84 };
export const PANEL = { x: 872, width: 384 };
export const TOPBAR_H = 64;

export const TERRAIN = {
  '.': { name: 'Salt grass', moveCost: 1, def: 0, dodge: 0, blurb: 'Open ground.' },
  '~': { name: 'Tidewater', moveCost: 2, def: -1, dodge: -10, blurb: 'Slow wading. Exposed: -1 DEF, -10 dodge. Douses Burn.' },
  '^': { name: 'High rock', moveCost: 2, def: 1, dodge: 10, high: true, blurb: 'High ground: +1 DEF, +10 dodge, +1 range and +2 damage downhill.' },
  'r': { name: 'Reed cover', moveCost: 1, def: 0, dodge: 25, cover: true, blurb: 'Reeds hide you: +25 dodge against ranged attacks.' },
  'e': { name: 'Ember vent', moveCost: 1, def: 0, dodge: 0, vent: true, blurb: 'Ending a turn here sets you Burning (3 dmg/turn).' },
  '#': { name: 'Sunken ruin', moveCost: 99, def: 0, dodge: 0, wall: true, blurb: 'Broken pillars. Blocks movement and sight.' },
  'B': { name: 'Ember brazier', moveCost: 99, def: 0, dodge: 0, wall: true, brazier: true, blurb: 'Warden-fire. Blocks movement and sight; warms the coast.' },
};

export const PALETTE = {
  ink: '#eaf6f2', dim: '#9fc4bd', gold: '#ffc857', ember: '#ff7a3c',
  tide: '#37c8d9', foe: '#ff5d73', panel: 'rgba(8,26,36,0.92)',
  panelEdge: 'rgba(120,220,205,0.35)', move: 'rgba(55,200,217,0.34)',
  range: 'rgba(255,93,115,0.30)', heal: 'rgba(120,255,170,0.34)',
};

export function tileCenter(col, row) {
  return { x: BOARD.x + col * BOARD.tile + BOARD.tile / 2, y: BOARD.y + row * BOARD.tile + BOARD.tile / 2 };
}
export function inBoard(col, row) { return col >= 0 && row >= 0 && col < BOARD.cols && row < BOARD.rows; }
export function manhattan(a, b) { return Math.abs(a.col - b.col) + Math.abs(a.row - b.row); }
export function key(col, row) { return col + ',' + row; }
