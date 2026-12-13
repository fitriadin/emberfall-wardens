// Emberfall Wardens — the battle engine. Pure logic, no DOM: the browser UI
// and the headless playtest drive exactly the same rules through this file.
//
// Turn structure: every round, all living units act once in speed order
// (the turn-order strip). On its turn a unit may move, then attack, use its
// ability, or wait. Attacks can be countered if the defender is in range.

import { CLASSES, TERRAIN, DIFFICULTY, COLS, ROWS } from './config.js';
import { CHAPTERS } from './maps.js';

export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let nextId = 1;
function makeUnit(kind, x, y, name, diff) {
  const c = CLASSES[kind];
  const hp = c.side === 'enemy' ? Math.round(c.hp * diff.enemyHp) : c.hp + diff.playerHeal;
  return {
    id: nextId++, kind, name, side: c.side, x, y,
    hp, maxHp: hp, atk: c.atk + (c.side === 'enemy' ? diff.enemyAtk : 0),
    def: c.def, move: c.move, speed: c.speed, range: c.range, hit: c.hit,
    crit: c.crit, ability: c.ability, flying: !!c.flying, boss: !!c.boss,
    inflict: c.inflict || null, movedTiles: 0, cooldown: 0,
    poison: 0, stunned: false, rooted: false, guarding: false, acted: false,
    fromX: x, fromY: y,
  };
}

export function createBattle(chapterIndex, difficulty = 'warden', seed = 1) {
  const chapter = CHAPTERS[chapterIndex];
  const diff = DIFFICULTY[difficulty] || DIFFICULTY.warden;
  const state = {
    chapterIndex, chapter, difficulty, seed,
    rng: makeRng(seed * 7919 + chapterIndex * 104729 + 13),
    grid: chapter.grid.map((row) => row.split('')),
    units: [], round: 1, order: [], turnIndex: 0,
    phase: 'battle', winner: null, reason: '',
    log: [], events: [], kills: 0, losses: 0, damageDealt: 0,
  };
  for (const [kind, x, y, name] of chapter.players) state.units.push(makeUnit(kind, x, y, name, diff));
  for (const [kind, x, y, name] of chapter.enemies) state.units.push(makeUnit(kind, x, y, name, diff));
  startRound(state, true);
  log(state, `${chapter.title} — ${chapter.objective}`);
  return state;
}

export function log(state, text, kind = 'info') {
  state.log.push({ text, kind, round: state.round });
  if (state.log.length > 80) state.log.shift();
}

export const inBounds = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
export const terrainAt = (state, x, y) => TERRAIN[state.grid[y][x]];
export const unitAt = (state, x, y) =>
  state.units.find((u) => u.hp > 0 && u.x === x && u.y === y) || null;
export const alive = (state, side) => state.units.filter((u) => u.hp > 0 && u.side === side);
export const currentUnit = (state) =>
  state.order.slice(state.turnIndex).find((u) => u.hp > 0) || null;

function startRound(state, first = false) {
  if (!first) {
    state.round++;
    for (const u of state.units) {
      if (u.hp <= 0) continue;
      const t = terrainAt(state, u.x, u.y);
      if (t.heal && u.hp < u.maxHp) {
        const healed = Math.min(t.heal, u.maxHp - u.hp);
        u.hp += healed;
        state.events.push({ type: 'heal', unit: u, amount: healed, why: 'shrine' });
        log(state, `${u.name} is mended by the shrine (+${healed} HP).`, 'heal');
      }
      if (t.burn) hurt(state, u, t.burn, 'the ember vent');
      if (u.poison > 0) {
        hurt(state, u, 3, 'poison');
        u.poison--;
      }
      if (u.cooldown > 0) u.cooldown--;
    }
    log(state, `— Round ${state.round} —`, 'round');
  }
  for (const u of state.units) {
    u.acted = false; u.movedTiles = 0; u.guarding = false;
    u.fromX = u.x; u.fromY = u.y;
  }
  state.order = state.units
    .filter((u) => u.hp > 0)
    .sort((a, b) => b.speed - a.speed || a.id - b.id);
  state.turnIndex = 0;
  checkEnd(state);
}

function hurt(state, unit, amount, why) {
  if (unit.hp <= 0 || amount <= 0) return;
  unit.hp = Math.max(0, unit.hp - amount);
  state.events.push({ type: 'damage', unit, amount, why });
  if (unit.hp === 0) onDeath(state, unit, why);
}

function onDeath(state, unit, why) {
  state.events.push({ type: 'death', unit, why });
  log(state, `${unit.name} falls${why ? ` to ${why}` : ''}!`, unit.side === 'enemy' ? 'good' : 'bad');
  if (unit.side === 'enemy') state.kills++; else state.losses++;
  checkEnd(state);
}

export function checkEnd(state) {
  if (state.phase !== 'battle') return state.winner;
  const players = alive(state, 'player');
  const enemies = alive(state, 'enemy');
  const kind = state.chapter.kind;
  const shrine = findTile(state, 'S');
  const gate = findTile(state, 'G');
  const finish = (winner, reason) => {
    state.phase = 'over'; state.winner = winner; state.reason = reason;
    log(state, reason, winner === 'player' ? 'good' : 'bad');
    return winner;
  };
  if (players.length === 0) return finish('enemy', 'The wardens have fallen. The sky-road goes dark.');
  if (kind === 'boss' && !enemies.some((u) => u.boss))
    return finish('player', 'The Ember Tyrant is extinguished. The sky-road is safe!');
  if (enemies.length === 0)
    return finish('player', 'Victory! Every enemy is defeated.');
  if (kind === 'seize' && gate && players.some((u) => u.x === gate.x && u.y === gate.y))
    return finish('player', 'Victory! The sky gate is seized.');
  if (kind === 'defend') {
    if (shrine && enemies.some((u) => u.x === shrine.x && u.y === shrine.y))
      return finish('enemy', 'A husk reached the shrine and the flame died.');
    if (state.round > state.chapter.rounds)
      return finish('player', `Victory! The shrine flame survived ${state.chapter.rounds} rounds.`);
  }
  return null;
}

function findTile(state, ch) {
  for (let y = 0; y < ROWS; y++)
    for (let x = 0; x < COLS; x++)
      if (state.grid[y][x] === ch) return { x, y };
  return null;
}

// Dijkstra over terrain costs. Returns Map "x,y" -> {x,y,cost,path}.
export function reachableTiles(state, unit) {
  const result = new Map();
  if (unit.rooted) {
    result.set(`${unit.x},${unit.y}`, { x: unit.x, y: unit.y, cost: 0, path: [{ x: unit.x, y: unit.y }] });
    return result;
  }
  const best = new Map([[`${unit.x},${unit.y}`, 0]]);
  const queue = [{ x: unit.x, y: unit.y, cost: 0, path: [{ x: unit.x, y: unit.y }] }];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    const key = `${cur.x},${cur.y}`;
    if (cur.cost > (best.get(key) ?? Infinity)) continue;
    const occupant = unitAt(state, cur.x, cur.y);
    if (!occupant || occupant === unit) result.set(key, cur);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = cur.x + dx, y = cur.y + dy;
      if (!inBounds(x, y)) continue;
      const t = terrainAt(state, x, y);
      if (!t.pass && !unit.flying) continue;
      const other = unitAt(state, x, y);
      if (other && other.side !== unit.side) continue; // cannot pass through foes
      const cost = cur.cost + (unit.flying ? 1 : t.cost);
      if (cost > unit.move) continue;
      const k = `${x},${y}`;
      if (cost < (best.get(k) ?? Infinity)) {
        best.set(k, cost);
        queue.push({ x, y, cost, path: [...cur.path, { x, y }] });
      }
    }
  }
  return result;
}

export const distance = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
export const inRange = (unit, from, target) => {
  const d = Math.abs(from.x - target.x) + Math.abs(from.y - target.y);
  return d >= unit.range[0] && d <= unit.range[1];
};

// Tiles a unit could attack after moving (for the range overlay).
export function threatTiles(state, unit) {
  const tiles = new Set();
  for (const spot of reachableTiles(state, unit).values())
    for (let y = 0; y < ROWS; y++)
      for (let x = 0; x < COLS; x++) {
        const d = Math.abs(spot.x - x) + Math.abs(spot.y - y);
        if (d >= unit.range[0] && d <= unit.range[1]) tiles.add(`${x},${y}`);
      }
  return tiles;
}

function flankBonus(state, attacker, defender, from) {
  // +15 hit / +2 damage when an ally stands on the defender's far side.
  const dx = Math.sign(defender.x - from.x), dy = Math.sign(defender.y - from.y);
  const beyond = unitAt(state, defender.x + dx, defender.y + dy);
  return beyond && beyond.side === attacker.side && beyond !== attacker;
}

export function forecast(state, attacker, defender, from = attacker, bonusDamage = 0) {
  const atkTerrain = terrainAt(state, from.x, from.y);
  const defTerrain = terrainAt(state, defender.x, defender.y);
  const flank = flankBonus(state, attacker, defender, from);
  const charge = attacker.kind === 'rider'
    ? Math.min(5, Math.max(0, attacker.movedTiles - 2)) : 0;
  let damage = attacker.atk + atkTerrain.atk + charge + bonusDamage
    - defender.def + (flank ? 2 : 0);
  if (defender.guarding) damage -= 4;
  if (guardedByAlly(state, defender)) damage -= 2;
  damage = Math.max(1, damage);
  const hit = Math.max(30, Math.min(100,
    attacker.hit - defTerrain.cover + (flank ? 15 : 0)));
  const critDamage = Math.round(damage * 1.6);
  const counter = defender.hp > 0 && inRange(defender, defender, from)
    ? forecastCounter(state, defender, attacker, from) : null;
  return {
    damage, hit, crit: attacker.crit, critDamage, flank, charge,
    cover: defTerrain.cover, counter,
    kills: damage >= defender.hp,
    expected: (damage * hit) / 100 + ((critDamage - damage) * attacker.crit * hit) / 10000,
  };
}

function forecastCounter(state, defender, attacker, attackerPos) {
  const t = terrainAt(state, defender.x, defender.y);
  const cover = terrainAt(state, attackerPos.x, attackerPos.y).cover;
  let damage = Math.max(1, defender.atk + t.atk - attacker.def - (attacker.guarding ? 4 : 0));
  const hit = Math.max(30, Math.min(100, defender.hit - cover));
  return { damage, hit, kills: damage >= attacker.hp };
}

function guardedByAlly(state, unit) {
  return state.units.some((u) => u.hp > 0 && u !== unit && u.side === unit.side &&
    u.guarding && distance(u, unit) === 1);
}

export function applyMove(state, unit, spot) {
  const path = spot.path;
  unit.fromX = unit.x; unit.fromY = unit.y;
  unit.x = spot.x; unit.y = spot.y;
  unit.movedTiles = Math.max(0, path.length - 1);
  state.events.push({ type: 'move', unit, path });
  return path;
}

export function undoMove(state, unit) {
  unit.x = unit.fromX; unit.y = unit.fromY; unit.movedTiles = 0;
}

function strike(state, attacker, defender, bonusDamage = 0, opts = {}) {
  const f = forecast(state, attacker, defender, attacker, bonusDamage);
  const roll = state.rng() * 100;
  const critRoll = state.rng() * 100;
  if (roll >= f.hit) {
    state.events.push({ type: 'miss', unit: defender, by: attacker, cover: f.cover });
    log(state, `${attacker.name} attacks ${defender.name} — MISS${f.cover ? ` (cover −${f.cover}%)` : ''}.`, 'miss');
    return { hit: false, damage: 0, killed: false, forecast: f };
  }
  const crit = critRoll < f.crit;
  const damage = crit ? f.critDamage : f.damage;
  if (attacker.side === 'player') state.damageDealt += damage;
  state.events.push({ type: 'strike', unit: defender, by: attacker, amount: damage, crit, flank: f.flank });
  log(state, `${attacker.name} hits ${defender.name} for ${damage}${crit ? ' CRITICAL' : ''}${f.flank ? ' (flanked!)' : ''}.`,
    attacker.side === 'player' ? 'good' : 'bad');
  if (attacker.inflict === 'poison' && defender.hp > damage) {
    defender.poison = 2;
    log(state, `${defender.name} is poisoned!`, 'bad');
  }
  if (opts.root && defender.hp > damage) defender.rooted = true;
  if (opts.stun && defender.hp > damage) defender.stunned = true;
  hurt(state, defender, damage, attacker.name);
  return { hit: true, damage, crit, killed: defender.hp <= 0, forecast: f };
}

export function applyAttack(state, attacker, defender, opts = {}) {
  const result = strike(state, attacker, defender, opts.bonusDamage || 0, opts);
  // Counterattack: a surviving defender in range strikes back once.
  if (!opts.noCounter && defender.hp > 0 && attacker.hp > 0 &&
      inRange(defender, defender, attacker)) {
    const back = strike(state, defender, attacker);
    result.counter = back;
  }
  finishTurn(state, attacker);
  return result;
}

export function applyAbility(state, unit, target) {
  const ability = unit.ability;
  unit.cooldown = 3;
  if (ability === 'shieldwall') {
    unit.guarding = true;
    state.events.push({ type: 'ability', unit, name: 'Shield Wall' });
    log(state, `${unit.name} raises Shield Wall — adjacent allies are guarded.`, 'good');
  } else if (ability === 'mend') {
    const healed = Math.min(12, target.maxHp - target.hp);
    target.hp += healed;
    target.poison = 0;
    state.events.push({ type: 'heal', unit: target, amount: healed, by: unit, why: 'mend' });
    log(state, `${unit.name} mends ${target.name} (+${healed} HP, poison cleansed).`, 'heal');
  } else if (ability === 'fireball') {
    state.events.push({ type: 'fireball', x: target.x, y: target.y, by: unit });
    log(state, `${unit.name} hurls a fireball!`, 'good');
    for (const foe of alive(state, 'enemy')) {
      if (Math.abs(foe.x - target.x) <= 1 && Math.abs(foe.y - target.y) <= 1) {
        const dmg = Math.max(1, 8 - Math.floor(foe.def / 2));
        state.damageDealt += dmg;
        log(state, `  ${foe.name} is scorched for ${dmg}.`, 'good');
        hurt(state, foe, dmg, 'fireball');
      }
    }
  } else if (ability === 'volley') {
    log(state, `${unit.name} looses a pinning volley at ${target.name}.`, 'good');
    strike(state, unit, target, 0, { root: true });
  } else if (ability === 'charge') {
    const bonus = Math.min(8, unit.movedTiles * 2);
    log(state, `${unit.name} charges ${target.name} (+${bonus} damage)!`, 'good');
    strike(state, unit, target, bonus);
    if (target.hp > 0 && unit.hp > 0 && inRange(target, target, unit))
      strike(state, target, unit);
  } else if (ability === 'slam') {
    log(state, `${unit.name} slams ${target.name}!`, 'bad');
    strike(state, unit, target, 2, { stun: true });
  }
  finishTurn(state, unit);
}

export function applyWait(state, unit) {
  log(state, `${unit.name} waits.`, 'info');
  finishTurn(state, unit);
}

export function finishTurn(state, unit) {
  unit.acted = true;
  unit.rooted = false;
  checkEnd(state);
  advance(state);
}

export function advance(state) {
  if (state.phase !== 'battle') return;
  while (state.turnIndex < state.order.length) {
    const unit = state.order[state.turnIndex];
    if (unit.hp <= 0 || unit.acted) { state.turnIndex++; continue; }
    if (unit.stunned) {
      unit.stunned = false; unit.acted = true;
      log(state, `${unit.name} is stunned and loses the turn.`, 'bad');
      state.events.push({ type: 'stunskip', unit });
      state.turnIndex++;
      continue;
    }
    return; // a living unit is ready to act
  }
  startRound(state);
  advance(state);
}

// ---- Enemy / bot AI -------------------------------------------------------
// Scores every (destination, target) pair by expected damage, kills, cover
// and danger, then takes the best. Clerics mend; brutes slam; the shrine
// and gate objectives pull enemies toward them.
export function aiTakeTurn(state, unit) {
  const foes = alive(state, unit.side === 'player' ? 'enemy' : 'player');
  const spots = [...reachableTiles(state, unit).values()];

  if (unit.ability === 'mend' && unit.cooldown === 0) {
    const wounded = alive(state, unit.side)
      .filter((u) => u.hp <= u.maxHp - 6)
      .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
    if (wounded) {
      const spot = spots
        .filter((s) => Math.abs(s.x - wounded.x) + Math.abs(s.y - wounded.y) <= 2)
        .sort((a, b) => terrainAt(state, b.x, b.y).cover - terrainAt(state, a.x, a.y).cover)[0];
      if (spot) {
        applyMove(state, unit, spot);
        applyAbility(state, unit, wounded);
        return 'mend';
      }
    }
  }

  let best = null;
  for (const spot of spots) {
    const cover = terrainAt(state, spot.x, spot.y).cover;
    const danger = foes.filter((f) => inRange(f, f, spot)).length;
    for (const foe of foes) {
      if (!inRange(unit, spot, foe)) continue;
      const probe = { ...unit, x: spot.x, y: spot.y, movedTiles: Math.max(0, spot.path.length - 1) };
      const f = forecast(state, probe, foe, spot);
      let score = f.expected * 2 + cover * 0.04 - danger * 1.2;
      if (f.kills) score += 14;
      if (foe.kind === 'cleric') score += 3;
      if (foe.hp <= 8) score += 2;
      if (f.counter) score -= (f.counter.damage * f.counter.hit) / 100 * 1.1;
      if (state.chapter.kind === 'defend' && unit.side === 'enemy') {
        const shrine = findTile(state, 'S');
        if (shrine && spot.x === shrine.x && spot.y === shrine.y) score += 30;
      }
      if (!best || score > best.score) best = { score, spot, foe };
    }
  }

  if (best) {
    applyMove(state, unit, best.spot);
    if (unit.ability === 'slam' && unit.cooldown === 0 && distance(unit, best.foe) === 1)
      applyAbility(state, unit, best.foe);
    else if (unit.ability === 'fireball' && unit.cooldown === 0 &&
        foes.filter((f) => Math.abs(f.x - best.foe.x) <= 1 && Math.abs(f.y - best.foe.y) <= 1).length >= 2)
      applyAbility(state, unit, best.foe);
    else if (unit.ability === 'volley' && unit.cooldown === 0 && best.foe.move >= 6)
      applyAbility(state, unit, best.foe);
    else applyAttack(state, unit, best.foe);
    return 'attack';
  }

  // No target in reach: advance toward the nearest foe (or the objective),
  // preferring cover and staying out of clustered danger.
  const objective = unit.side === 'enemy' && state.chapter.kind === 'defend'
    ? findTile(state, 'S')
    : unit.side === 'player' && state.chapter.kind === 'seize'
      ? findTile(state, 'G') : null;
  let bestSpot = spots[0], bestScore = -Infinity;
  for (const spot of spots) {
    const nearest = Math.min(...foes.map((f) => Math.abs(f.x - spot.x) + Math.abs(f.y - spot.y)));
    const toObjective = objective
      ? Math.abs(objective.x - spot.x) + Math.abs(objective.y - spot.y) : nearest;
    const cover = terrainAt(state, spot.x, spot.y).cover;
    const danger = foes.filter((f) => inRange(f, f, spot)).length;
    const score = -toObjective * 2 - nearest * 0.5 + cover * 0.05 - danger * 0.8
      + state.rng() * 0.4;
    if (score > bestScore) { bestScore = score; bestSpot = spot; }
  }
  applyMove(state, unit, bestSpot);
  if (unit.ability === 'shieldwall' && unit.cooldown === 0 &&
      foes.some((f) => distance(f, unit) <= 5)) {
    applyAbility(state, unit, unit);
    return 'guard';
  }
  applyWait(state, unit);
  return 'advance';
}

// Play a whole battle with the AI on both sides (playtest / balance probe).
export function simulateBattle(chapterIndex, difficulty = 'warden', seed = 1, maxRounds = 40) {
  const state = createBattle(chapterIndex, difficulty, seed);
  advance(state);
  let guard = 0;
  while (state.phase === 'battle' && state.round <= maxRounds && guard++ < 4000) {
    const unit = currentUnit(state);
    if (!unit) break;
    aiTakeTurn(state, unit);
  }
  return {
    winner: state.winner, rounds: state.round, kills: state.kills,
    losses: state.losses, damageDealt: state.damageDealt,
    playersLeft: alive(state, 'player').length,
    enemiesLeft: alive(state, 'enemy').length,
    reason: state.reason,
  };
}
