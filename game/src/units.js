// Warden and drowned-host unit classes: stats, silhouettes and abilities that combine.
export const CLASSES = {
  knight: {
    name: 'Ember Knight', side: 'warden', hp: 30, move: 4, atk: 9, def: 3, speed: 6,
    range: [1, 1], color: '#ffc857', dark: '#8a5a16', glyph: 'K',
    ability: { name: 'Shield Slam', key: '2', cooldown: 2, blurb: 'Bash an adjacent foe: 6 dmg and shove it 1 tile (into water or a vent, ideally).' },
    blurb: 'Armoured front line. Holds the causeway so others can shoot.',
  },
  archer: {
    name: 'Gull Archer', side: 'warden', hp: 20, move: 5, atk: 8, def: 1, speed: 9,
    range: [2, 4], color: '#7ee787', dark: '#256b35', glyph: 'A',
    ability: { name: 'Pinning Shot', key: '2', cooldown: 2, blurb: 'A shot that roots: normal damage and the foe cannot move next turn.' },
    blurb: 'Long bow, longer patience. Deadly from high rock, blind up close.',
  },
  pyro: {
    name: 'Cinder Pyromancer', side: 'warden', hp: 19, move: 4, atk: 7, def: 1, speed: 7,
    range: [1, 3], color: '#ff7a3c', dark: '#8f3410', glyph: 'P', aoe: true,
    ability: { name: 'Ember Nova', key: '2', cooldown: 3, blurb: 'Blast a 3x3 area at range 3: 7 dmg to every foe inside and set them Burning.' },
    blurb: 'Splashes fire over clustered husks. Water douses her Burn — shove first, burn second.',
  },
  tide: {
    name: 'Tidecaller', side: 'warden', hp: 22, move: 5, atk: 6, def: 2, speed: 8,
    range: [1, 3], color: '#37c8d9', dark: '#155e6b', glyph: 'T',
    ability: { name: 'Mending Wave', key: '2', cooldown: 2, heal: true, blurb: 'Heal an ally in range 3 for 12 HP and wash away Burn.' },
    blurb: 'Healer and tide-pusher. Her wave attack shoves foes one tile.',
  },
  husk: {
    name: 'Salt Husk', side: 'foe', hp: 16, move: 4, atk: 7, def: 1, speed: 5,
    range: [1, 1], color: '#c9b8a3', dark: '#6e5c47', glyph: 'h',
    blurb: 'A drowned crab-thing in a borrowed shell. Slow, numerous, hungry.',
  },
  spitter: {
    name: 'Eel Spitter', side: 'foe', hp: 14, move: 4, atk: 7, def: 0, speed: 8,
    range: [2, 3], color: '#b388ff', dark: '#55307e', glyph: 's', poison: true,
    blurb: 'Spits venom from the reeds. Its poison ticks 2 dmg a turn.',
  },
  brute: {
    name: 'Wreck Brute', side: 'foe', hp: 34, move: 3, atk: 11, def: 3, speed: 3,
    range: [1, 1], color: '#ff5d73', dark: '#7e2436', glyph: 'B', big: true,
    blurb: 'A shipwreck that learned to walk. Shove it into deep water and keep it there.',
  },
  wraith: {
    name: 'Lantern Wraith', side: 'foe', hp: 15, move: 6, atk: 8, def: 0, speed: 11,
    range: [1, 2], color: '#a5f3fc', dark: '#2b6b7a', glyph: 'w', flying: true,
    blurb: 'Fast, ignores terrain cost, and hunts your back line first.',
  },
  tyrant: {
    name: 'The Tide Tyrant', side: 'foe', hp: 52, move: 3, atk: 12, def: 3, speed: 4,
    range: [1, 2], color: '#f43f5e', dark: '#5f1020', glyph: '♛', big: true, boss: true,
    blurb: 'It wears a drowned crown and telegraphs a crushing slam. Do not stand in the red.',
  },
};

let nextId = 1;
export function makeUnit(cls, col, row, name) {
  const c = CLASSES[cls];
  return {
    id: nextId++, cls, name: name || c.name, side: c.side, col, row,
    hp: c.hp, maxHp: c.hp, moved: false, acted: false, cooldown: 0,
    burn: 0, poison: 0, rooted: false, flash: 0, bobSeed: (col * 7 + row * 13) % 10,
    px: col, py: row, // animated position in tile units
  };
}
export function classOf(unit) { return CLASSES[unit.cls]; }
export function alive(unit) { return unit.hp > 0; }
