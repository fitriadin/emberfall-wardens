// Emberfall Wardens — class, terrain and ability definitions.
// Every number the battle engine uses lives here so maps and UI stay honest.

export const TILE = 72;
export const COLS = 12;
export const ROWS = 9;

export const TERRAIN = {
  '.': { name: 'Meadow', cost: 1, cover: 0, atk: 0, pass: true, blurb: 'Open ground. No cover.' },
  F: { name: 'Pinewood', cost: 2, cover: 20, atk: 0, pass: true, blurb: 'Cover: −20% to be hit. Costs 2 move.' },
  H: { name: 'High ground', cost: 2, cover: 10, atk: 2, pass: true, blurb: '+2 damage, −10% to be hit. Costs 2 move.' },
  R: { name: 'Ruin wall', cost: 99, cover: 0, atk: 0, pass: false, blurb: 'Impassable. Blocks movement, not arrows.' },
  W: { name: 'River', cost: 99, cover: 0, atk: 0, pass: false, blurb: 'Impassable water. Cross at a bridge.' },
  B: { name: 'Bridge', cost: 1, cover: 0, atk: 0, pass: true, blurb: 'A narrow crossing. Hold it or lose it.' },
  S: { name: 'Ember shrine', cost: 1, cover: 10, atk: 0, pass: true, heal: 4, blurb: 'Heals its holder 4 HP each round.' },
  G: { name: 'Sky gate', cost: 1, cover: 10, atk: 0, pass: true, blurb: 'Seize this gate to win the chapter.' },
  E: { name: 'Ember vent', cost: 1, cover: 0, atk: 3, pass: true, burn: 2, blurb: '+3 damage, but burns its holder for 2.' },
};

export const CLASSES = {
  warden: {
    name: 'Warden', side: 'player', hp: 30, atk: 9, def: 4, move: 4, speed: 6,
    range: [1, 1], hit: 92, crit: 8, glyph: 'W', color: '#3f7fbf', accent: '#ffd166',
    weapon: 'Oathblade', ability: 'shieldwall',
    blurb: 'Armoured anchor. Shield Wall guards nearby allies.',
  },
  archer: {
    name: 'Sky Archer', side: 'player', hp: 21, atk: 8, def: 1, move: 5, speed: 9,
    range: [2, 3], hit: 90, crit: 16, glyph: 'A', color: '#4c9a6c', accent: '#e8f5c8',
    weapon: 'Gale bow', ability: 'volley',
    blurb: 'Range 2–3, cannot counter up close. Volley pins a foe.',
  },
  pyro: {
    name: 'Pyromancer', side: 'player', hp: 20, atk: 10, def: 1, move: 4, speed: 7,
    range: [1, 2], hit: 86, crit: 12, glyph: 'P', color: '#c2543a', accent: '#ffb347',
    weapon: 'Ember staff', ability: 'fireball',
    blurb: 'Splash damage. Fireball scorches a 3×3 patch.',
  },
  cleric: {
    name: 'Dawn Cleric', side: 'player', hp: 22, atk: 6, def: 2, move: 5, speed: 8,
    range: [1, 2], hit: 88, crit: 5, glyph: 'C', color: '#e8e3d3', accent: '#f2c14e',
    weapon: 'Sun mace', ability: 'mend',
    blurb: 'Mends allies for 12 HP. Keep her behind the line.',
  },
  rider: {
    name: 'Cloud Rider', side: 'player', hp: 26, atk: 9, def: 3, move: 7, speed: 11,
    range: [1, 1], hit: 90, crit: 14, glyph: 'R', color: '#7a5fb5', accent: '#cfe8ff',
    weapon: 'Storm lance', ability: 'charge',
    blurb: 'Fastest unit. +1 damage per tile charged (max +5).',
  },
  husk: {
    name: 'Rust Husk', side: 'enemy', hp: 22, atk: 8, def: 2, move: 4, speed: 5,
    range: [1, 1], hit: 88, crit: 6, glyph: 'h', color: '#8a5a3b', accent: '#d98e4a',
    weapon: 'Scrap claws', ability: null,
    blurb: 'A shambling frame of rivets and hunger.',
  },
  spitter: {
    name: 'Slag Spitter', side: 'enemy', hp: 18, atk: 8, def: 1, move: 4, speed: 8,
    range: [2, 3], hit: 86, crit: 10, glyph: 's', color: '#6b7f3a', accent: '#c6e265',
    weapon: 'Slag spit', ability: null,
    blurb: 'Lobs molten slag from range 2–3.',
  },
  brute: {
    name: 'Furnace Brute', side: 'enemy', hp: 40, atk: 12, def: 4, move: 3, speed: 3,
    range: [1, 1], hit: 84, crit: 8, glyph: 'B', color: '#7a3b2e', accent: '#ff8c42',
    weapon: 'Furnace fists', ability: 'slam',
    blurb: 'Slow, huge, and hits like a dropped anvil.',
  },
  wraith: {
    name: 'Ash Wraith', side: 'enemy', hp: 19, atk: 9, def: 1, move: 6, speed: 12,
    range: [1, 1], hit: 92, crit: 20, glyph: 'w', color: '#4a4a6a', accent: '#b8c6ff',
    weapon: 'Ash talons', ability: null, flying: true,
    blurb: 'Flies over river and ruin. Fragile, very fast.',
  },
  hexer: {
    name: 'Hex Scribe', side: 'enemy', hp: 20, atk: 7, def: 2, move: 4, speed: 9,
    range: [1, 2], inflict: 'poison',
    hit: 90, crit: 8, glyph: 'x', color: '#5b3a6e', accent: '#d8a7ff',
    weapon: 'Poison quill', ability: null,
    blurb: 'Its hits poison: 3 HP at each round start.',
  },
  tyrant: {
    name: 'The Ember Tyrant', side: 'enemy', hp: 50, atk: 12, def: 4, move: 4, speed: 7,
    range: [1, 2], hit: 90, crit: 14, glyph: 'T', color: '#93332b', accent: '#ffd166',
    weapon: 'Crown of cinders', ability: 'slam', boss: true,
    blurb: 'The furnace-heart that woke the rust. End it.',
  },
};

export const ABILITIES = {
  shieldwall: { name: 'Shield Wall', icon: '🛡', cooldown: 3, target: 'self',
    blurb: 'Guard: you and adjacent allies take −4 damage until your next turn.' },
  volley: { name: 'Pinning Volley', icon: '➶', cooldown: 3, target: 'enemy',
    blurb: 'A shot that also roots the target: it cannot move next turn.' },
  fireball: { name: 'Fireball', icon: '✹', cooldown: 3, target: 'tile',
    blurb: 'Range 2–3. 8 damage to every enemy in a 3×3 patch.' },
  mend: { name: 'Mend', icon: '✚', cooldown: 2, target: 'ally',
    blurb: 'Restore 12 HP to an ally within range 2 (or yourself).' },
  charge: { name: 'Storm Charge', icon: '⚡', cooldown: 3, target: 'enemy',
    blurb: 'Attack with +2 damage per tile moved this turn (max +8).' },
  slam: { name: 'Furnace Slam', icon: '✸', cooldown: 3, target: 'enemy',
    blurb: 'A crushing blow that also stuns: the target loses its next turn.' },
};

export const DIFFICULTY = {
  story: { name: 'Story', enemyHp: 0.85, enemyAtk: -1, playerHeal: 6 },
  warden: { name: 'Warden', enemyHp: 1.0, enemyAtk: 0, playerHeal: 0 },
  tyrant: { name: 'Tyrant', enemyHp: 1.18, enemyAtk: 1, playerHeal: 0 },
};
