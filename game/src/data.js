// The Ninth Tide — roster, bestiary and missions. Pure data, no logic.
// Every hero carries two abilities; every enemy type fights differently;
// the tide floods low ground on a fixed, forecast rhythm.

export const COLS = 12;
export const ROWS = 8;

// Terrain codes used by the mission maps below.
export const TERRAIN = {
  '.': { name: 'Sand',      move: 1, def: 0, color: '#e8cf8f', edge: '#c9a95e' },
  'l': { name: 'Low sand',  move: 1, def: 0, color: '#dfc078', edge: '#b8934a', low: true },
  'g': { name: 'Seagrass',  move: 1, def: 2, color: '#57b96a', edge: '#3d8a4c' },
  'r': { name: 'Coral rock', move: 2, def: 3, color: '#e07a5f', edge: '#b8563d' },
  'h': { name: 'High reef', move: 2, def: 2, color: '#f2a65a', edge: '#c97e35', high: true },
  '~': { name: 'Shallows',  move: 2, def: 0, color: '#3fa7c4', edge: '#2b7d96', water: true },
  '#': { name: 'Reef wall', move: 99, def: 0, color: '#8d5a97', edge: '#68406f', wall: true },
};

// icon = the big class glyph drawn on the unit token; shape = token silhouette.
export const HEROES = [
  { id: 'mara', name: 'Mara', cls: 'Tidecaller', icon: '≈', shape: 'drop',
    hp: 34, atk: 9, def: 2, move: 4, range: 3, speed: 12, color: '#19c2e6', dark: '#0a6d8a',
    abilities: [
      { name: 'Riptide', key: '1', cd: 3, range: 3, power: 13, blurb: '13 dmg, pushes target 2 tiles' },
      { name: 'Calm Water', key: '2', cd: 4, range: 3, heal: 14, blurb: 'Heal an ally for 14' },
    ] },
  { id: 'bram', name: 'Bram', cls: 'Shellguard', icon: '⬟', shape: 'shield',
    hp: 52, atk: 10, def: 6, move: 3, range: 1, speed: 7, color: '#ffb703', dark: '#9a6a00',
    abilities: [
      { name: 'Shell Slam', key: '1', cd: 3, range: 1, power: 16, blurb: '16 dmg, stuns for 1 turn' },
      { name: 'Bulwark', key: '2', cd: 4, range: 0, shield: 12, blurb: '+12 shield, taunt nearby foes' },
    ] },
  { id: 'suki', name: 'Suki', cls: 'Harpooner', icon: '➶', shape: 'spear',
    hp: 28, atk: 11, def: 2, move: 4, range: 4, speed: 13, color: '#ef476f', dark: '#9c1f42',
    abilities: [
      { name: 'Piercing Shot', key: '1', cd: 3, range: 5, power: 15, blurb: '15 dmg, ignores defence' },
      { name: 'Net Throw', key: '2', cd: 3, range: 3, power: 6, blurb: '6 dmg, roots target in place' },
    ] },
  { id: 'teo', name: 'Teo', cls: 'Storm Diver', icon: 'ϟ', shape: 'bolt',
    hp: 32, atk: 10, def: 3, move: 5, range: 2, speed: 15, color: '#9b5de5', dark: '#5b2ea6',
    abilities: [
      { name: 'Chain Spark', key: '1', cd: 3, range: 3, power: 11, blurb: '11 dmg, arcs to a neighbour' },
      { name: 'Slipstream', key: '2', cd: 3, range: 0, blurb: 'Dash up to 4 extra tiles' },
    ] },
  { id: 'nina', name: 'Nina', cls: 'Pearl Mender', icon: '✚', shape: 'pearl',
    hp: 27, atk: 7, def: 2, move: 4, range: 3, speed: 11, color: '#06d6a0', dark: '#04785c',
    abilities: [
      { name: 'Pearl Mend', key: '1', cd: 2, range: 3, heal: 16, blurb: 'Heal an ally for 16' },
      { name: 'Sun Flare', key: '2', cd: 4, range: 3, power: 12, blurb: '12 dmg to a 2x2 patch' },
    ] },
];

export const ENEMIES = {
  crab:   { name: 'Snap Crab',   icon: '✂', shape: 'crab',   hp: 24, atk: 8,  def: 4, move: 3, range: 1, speed: 8,  color: '#e63946', dark: '#8f1d2c', blurb: 'Armoured melee snapper' },
  eel:    { name: 'Volt Eel',    icon: 'ϟ', shape: 'eel',    hp: 20, atk: 10, def: 1, move: 4, range: 3, speed: 14, color: '#ffd60a', dark: '#997f00', blurb: 'Long-range electric bite' },
  urchin: { name: 'Spine Urchin', icon: '✹', shape: 'urchin', hp: 38, atk: 8, def: 6, move: 2, range: 1, speed: 5,  color: '#3a0ca3', dark: '#1d0557', blurb: 'Slow tank, spikes hurt attackers' },
  gull:   { name: 'Storm Gull',  icon: '➤', shape: 'gull',   hp: 18, atk: 9,  def: 0, move: 6, range: 1, speed: 16, color: '#f1fa8c', dark: '#8a8f3a', blurb: 'Flies over walls and water' },
  boss:   { name: 'The Ninth Leviathan', icon: '♛', shape: 'boss', hp: 84, atk: 13, def: 5, move: 3, range: 2, speed: 9, color: '#7209b7', dark: '#3a0460', blurb: 'Calls the tide early when hurt' },
};

// Each mission: map rows, hero start tiles, enemy placements, objective text.
export const MISSIONS = [
  {
    name: 'Mission 1 — First Flood',
    objective: 'Defeat all reef raiders. The tide floods low sand every 3rd round!',
    map: [
      '....gg....#.',
      '.ll....rr...',
      '.ll..~~...g.',
      '....~~~~.rr.',
      '.g..~~~~....',
      '....~~..ll..',
      '.rr.....ll..',
      '....gg......',
    ],
    heroes: [[1, 7], [2, 6], [0, 5], [3, 7], [1, 4]],
    enemies: [
      ['crab', 9, 1], ['crab', 10, 3], ['eel', 8, 5], ['gull', 11, 0], ['urchin', 9, 6],
    ],
  },
  {
    name: 'Mission 2 — Coral Ambush',
    objective: 'Hold the high reef. Coral rock gives +3 defence; low ground drowns.',
    map: [
      '..rr....ll..',
      '.rhh..~~.ll.',
      '....#.~~....',
      '.gg.#....rr.',
      '.gg....hh...',
      '....~~.hh.g.',
      '.ll.~~......',
      '.ll....rr...',
    ],
    heroes: [[0, 7], [1, 6], [0, 4], [2, 7], [1, 3]],
    enemies: [
      ['eel', 10, 0], ['gull', 11, 2], ['crab', 8, 3], ['crab', 9, 5],
      ['urchin', 7, 4], ['eel', 11, 6], ['gull', 9, 7],
    ],
  },
  {
    name: 'Mission 3 — The Ninth Tide',
    objective: 'Slay the Ninth Leviathan before the ninth tide swallows the reef.',
    map: [
      '.ll..##..ll.',
      '.ll..##.....',
      '...~~~~..rr.',
      '.g.~~~~.....',
      '.g.~~~~.hh..',
      '...~~~~.hh..',
      '.rr......ll.',
      '....gg...ll.',
    ],
    heroes: [[0, 7], [1, 6], [0, 5], [2, 7], [1, 4]],
    enemies: [
      ['boss', 10, 3], ['eel', 9, 1], ['crab', 8, 5], ['gull', 11, 0],
      ['urchin', 9, 6], ['crab', 11, 5], ['eel', 11, 7],
    ],
  },
];

export const TIDE_PERIOD = 3;      // flood lands at the end of every 3rd round
export const FLOOD_DAMAGE = 8;     // standing on flooded low ground
export const HIT_BASE = 90;        // percent, before terrain modifiers
