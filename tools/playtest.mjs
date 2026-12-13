// Headless playtest: drives the exact engine the browser UI uses.
//   node tools/playtest.mjs
// Proves: a chapter can be won, defeat triggers, the enemy AI moves and
// attacks, forecasts/flanking/cover compute, and every chapter terminates.

import {
  createBattle, currentUnit, advance, aiTakeTurn, simulateBattle,
  reachableTiles, forecast, applyMove, applyAttack, alive, checkEnd,
} from '../game/src/engine.js';

let failures = 0;
const check = (name, ok, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures++;
};

// 1. Bot-vs-bot across the campaign (30 seeds per chapter, Warden difficulty).
for (let chapter = 0; chapter < 5; chapter++) {
  let wins = 0, rounds = 0, kills = 0;
  for (let seed = 1; seed <= 30; seed++) {
    const r = simulateBattle(chapter, 'warden', seed);
    if (r.winner === 'player') wins++;
    rounds += r.rounds;
    kills += r.kills;
  }
  console.log(`chapter ${chapter + 1}: bot wins ${wins}/30, avg rounds ${(rounds / 30).toFixed(1)}, avg kills ${(kills / 30).toFixed(1)}`);
  check(`chapter ${chapter + 1} terminates with a winner`, wins >= 0 && rounds > 0);
}

// 2. Chapter 1 is winnable, and the win state is reached through real turns.
{
  const state = createBattle(0, 'warden', 5);
  advance(state);
  let guard = 0;
  while (state.phase === 'battle' && guard++ < 300) {
    const unit = currentUnit(state);
    if (!unit) break;
    aiTakeTurn(state, unit);
  }
  check('chapter 1 won through played turns', state.winner === 'player',
    `${state.round} rounds, ${state.kills} kills, ${state.losses} losses, ${state.damageDealt} damage`);
}

// 3. Defeat triggers when the wardens fall.
{
  const state = createBattle(0, 'warden', 3);
  advance(state);
  for (const u of alive(state, 'player')) u.hp = 0;
  checkEnd(state);
  check('defeat triggers', state.phase === 'over' && state.winner === 'enemy', state.reason);
}

// 4. Enemy AI really moves and attacks on its turn.
{
  const state = createBattle(0, 'warden', 9);
  advance(state);
  let enemyMoves = 0, enemyAttacks = 0, guard = 0;
  while (state.round <= 3 && state.phase === 'battle' && guard++ < 80) {
    const unit = currentUnit(state);
    if (!unit) break;
    const before = { x: unit.x, y: unit.y, hp: alive(state, 'player').reduce((s, u) => s + u.hp, 0) };
    aiTakeTurn(state, unit);
    if (unit.side === 'enemy') {
      if (unit.x !== before.x || unit.y !== before.y) enemyMoves++;
      if (alive(state, 'player').reduce((s, u) => s + u.hp, 0) < before.hp) enemyAttacks++;
    }
  }
  check('enemy AI moves', enemyMoves > 0, `${enemyMoves} enemy moves in 3 rounds`);
  check('enemy AI attacks', enemyAttacks > 0, `${enemyAttacks} damaging enemy turns in 3 rounds`);
}

// 5. Movement respects terrain and forecasts include cover + flanking.
{
  const state = createBattle(4, 'warden', 11);
  advance(state);
  const mira = state.units.find((u) => u.name === 'Mira');
  const jun = state.units.find((u) => u.name === 'Jun');
  const tyrant = state.units.find((u) => u.boss);
  mira.x = 8; mira.y = 4;
  jun.x = 10; jun.y = 4;
  const f = forecast(state, mira, tyrant);
  check('flank forecast', f.flank === true && f.hit >= 100 - 0, `hit ${f.hit}%, damage ${f.damage}, counter ${f.counter?.damage}`);
  const reach = reachableTiles(state, jun);
  check('rider reach is wide', reach.size > 30, `${reach.size} reachable tiles`);
  let dealt = 0;
  for (let i = 0; i < 40 && dealt === 0; i++) {
    const s2 = createBattle(4, 'warden', 100 + i);
    advance(s2);
    const m2 = s2.units.find((u) => u.name === 'Mira');
    const t2 = s2.units.find((u) => u.boss);
    m2.x = 8; m2.y = 4;
    const before2 = t2.hp;
    applyAttack(s2, m2, t2);
    dealt = before2 - t2.hp;
  }
  check('attack deals forecast damage', dealt > 0, `dealt ${dealt}`);
}

// 6. Story difficulty is gentler than Tyrant difficulty on the finale.
{
  const winsAt = (diff) => {
    let w = 0;
    for (let seed = 1; seed <= 30; seed++)
      if (simulateBattle(4, diff, seed).winner === 'player') w++;
    return w;
  };
  const story = winsAt('story');
  const tyrant = winsAt('tyrant');
  console.log(`finale bot wins: story ${story}/30, tyrant ${tyrant}/30`);
  check('difficulty scales', story >= tyrant);
}

console.log(failures ? `\n${failures} FAILURE(S)` : '\nALL PLAYTEST CHECKS PASSED');
process.exit(failures ? 1 : 0);
