// Emberfall Wardens — game flow and input. Owns the turn state machine
// (move → act → enemy turns), animates the engine's events, renders the
// side panels (unit card, damage forecast, battle log) and the overlays
// (campaign menu, help, victory / defeat).

import { TILE, COLS, ROWS, CLASSES, TERRAIN, ABILITIES, DIFFICULTY } from './config.js';
import { CHAPTERS } from './maps.js';
import {
  createBattle, currentUnit, reachableTiles, threatTiles, forecast,
  applyMove, undoMove, applyAttack, applyAbility, applyWait, aiTakeTurn,
  advance, unitAt, terrainAt, alive, inRange, distance, checkEnd,
} from './engine.js';
import { drawBoard, tileCenter } from './render.js';
import { ensureAudio, setMuted, isMuted, sfx, startMusic } from './audio.js';

const $ = (id) => document.getElementById(id);
const canvas = $('board');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');

const view = {
  time: 0, reachable: null, threat: null, path: null, targets: [],
  mode: null, cursor: null, hoverTile: null, activeId: null,
  anims: new Map(), effects: [],
};

let state = null;
let chapterIndex = 0;
let difficulty = 'warden';
let stage = 'menu'; // menu | move | act | target-ability | animating | over
let busy = false;
let hoverUnit = null;
let progress = loadProgress();

function loadProgress() {
  try {
    return JSON.parse(localStorage.getItem('emberfall-wardens') || '{}');
  } catch { return {}; }
}
function saveProgress() {
  try { localStorage.setItem('emberfall-wardens', JSON.stringify(progress)); } catch { /* private mode */ }
}
const unlocked = () => Math.min(CHAPTERS.length - 1, progress.unlocked || 0);

// ---------------------------------------------------------------- battle setup
function startChapter(index, seed = (Date.now() % 100000) + 1) {
  chapterIndex = index;
  state = createBattle(index, difficulty, seed);
  advance(state);
  hideOverlay();
  $('chapter-title').textContent = state.chapter.title;
  $('objective').textContent = state.chapter.objective;
  view.effects = [];
  refreshAll();
  maybeRunAi();
}

function activeUnit() {
  return state && state.phase === 'battle' ? currentUnit(state) : null;
}

function refreshAll() {
  renderTurnStrip();
  renderUnitCard(hoverUnit || activeUnit());
  renderLog();
  updateStageUi();
}

function updateStageUi() {
  const unit = activeUnit();
  view.activeId = unit ? unit.id : null;
  view.reachable = null;
  view.threat = null;
  view.targets = [];
  view.path = null;
  if (unit && unit.side === 'player' && !busy && state.phase === 'battle') {
    if (stage === 'move') {
      view.reachable = reachableTiles(state, unit);
      // Enemy threat, faint red, so positioning reads at a glance.
      view.threat = new Set();
      for (const foe of alive(state, 'enemy'))
        for (const key of threatTiles(state, foe)) view.threat.add(key);
    } else if (stage === 'act') {
      view.targets = alive(state, 'enemy').filter((f) => inRange(unit, unit, f));
      view.mode = 'attack';
    } else if (stage === 'target-ability') {
      view.targets = abilityTargets(unit);
      view.mode = unit.ability === 'mend' ? 'mend' : unit.ability;
    }
  }
  renderActions();
  renderPhase();
}

function abilityTargets(unit) {
  if (unit.ability === 'mend')
    return alive(state, 'player').filter((u) => distance(unit, u) <= 2 && u.hp < u.maxHp);
  if (unit.ability === 'volley' || unit.ability === 'charge')
    return alive(state, 'enemy').filter((f) => inRange(unit, unit, f));
  return [];
}

function renderPhase() {
  const unit = activeUnit();
  const label = $('phase-label');
  if (!state || state.phase !== 'battle') {
    label.textContent = state && state.winner === 'player' ? 'Victory' : 'Battle over';
    label.className = '';
  } else if (unit && unit.side === 'player') {
    label.textContent = stage === 'move' ? `${unit.name}: move` : `${unit.name}: act`;
    label.className = '';
  } else {
    label.textContent = unit ? `${unit.name} (enemy) acts…` : 'Enemy turn';
    label.className = 'enemy';
  }
  $('round-label').textContent = state ? `Round ${state.round}` : 'Round 1';
  if (state) {
    $('army-counts').textContent =
      `Wardens ${alive(state, 'player').length} · Enemies ${alive(state, 'enemy').length}`;
  }
}

function renderTurnStrip() {
  const list = $('turn-order');
  list.innerHTML = '';
  if (!state) return;
  const now = activeUnit();
  for (const unit of state.order) {
    const li = document.createElement('li');
    li.className = unit.side + (unit === now ? ' now' : '') +
      (unit.acted || unit.hp <= 0 ? ' done' : '');
    const c = CLASSES[unit.kind];
    li.innerHTML = `<span class="dot" style="background:${c.color}">${c.glyph}</span>` +
      `${unit.name} <span class="hp">${Math.max(0, unit.hp)}♥</span>`;
    li.title = `${unit.name} — ${c.name}, speed ${unit.speed}`;
    list.appendChild(li);
  }
}

function renderUnitCard(unit) {
  const card = $('unit-card');
  if (!unit) {
    card.innerHTML = '<h2>Unit</h2><p class="hp-text">Hover a unit to inspect it.</p>';
    return;
  }
  const c = CLASSES[unit.kind];
  const frac = Math.max(0, unit.hp / unit.maxHp);
  const ability = unit.ability ? ABILITIES[unit.ability] : null;
  const pills = [];
  if (unit.poison > 0) pills.push(`☠ Poisoned (${unit.poison})`);
  if (unit.stunned) pills.push('✦ Stunned');
  if (unit.rooted) pills.push('⚓ Rooted');
  if (unit.guarding) pills.push('🛡 Guarding');
  if (unit.boss) pills.push('★ Boss');
  card.innerHTML = `
    <div class="unit-head">
      <div class="unit-badge" style="background:${c.color}">${c.glyph}</div>
      <div>
        <h3>${unit.name}</h3>
        <div class="class-line">${c.name} · ${unit.side === 'player' ? 'Warden' : 'Enemy'} · ${c.weapon}</div>
      </div>
    </div>
    <div class="hp-track"><div class="hp-fill ${frac <= 0.3 ? 'low' : ''}" style="width:${frac * 100}%"></div></div>
    <div class="hp-text">HP ${Math.max(0, unit.hp)} / ${unit.maxHp} · ${c.blurb}</div>
    <div class="stat-grid">
      <div><b>${unit.atk}</b><span>Attack</span></div>
      <div><b>${unit.def}</b><span>Defence</span></div>
      <div><b>${unit.move}</b><span>Move</span></div>
      <div><b>${unit.range[0]}–${unit.range[1]}</b><span>Range</span></div>
      <div><b>${unit.speed}</b><span>Speed</span></div>
      <div><b>${unit.hit}%</b><span>Hit</span></div>
      <div><b>${unit.crit}%</b><span>Crit</span></div>
      <div><b>${terrainAt(state, unit.x, unit.y).name}</b><span>Ground</span></div>
    </div>
    ${ability ? `<p class="ability-line"><b>${ability.icon} ${ability.name}</b>${unit.cooldown > 0 ? ` (ready in ${unit.cooldown})` : ''} — ${ability.blurb}</p>` : ''}
    ${pills.length ? `<div class="status-pills">${pills.map((p) => `<span>${p}</span>`).join('')}</div>` : ''}`;
}

function renderForecast(attacker, defender) {
  const box = $('forecast');
  if (!attacker || !defender || attacker.side === defender.side) {
    box.hidden = true;
    return;
  }
  const f = forecast(state, attacker, defender);
  const notes = [];
  if (f.cover) notes.push(`${defender.name} has cover: −${f.cover}% to be hit.`);
  if (f.flank) notes.push('Flanked! +15% hit, +2 damage from your ally opposite.');
  if (f.charge) notes.push(`Charge momentum: +${f.charge} damage.`);
  if (!f.counter) notes.push('No counterattack — you are outside their range.');
  box.innerHTML = `
    <h2>⚔ Combat forecast</h2>
    <div class="forecast-row"><span>${attacker.name} → ${defender.name}</span>
      <b class="${f.kills ? 'kill' : ''}">${f.damage} dmg${f.kills ? ' · KILL' : ''}</b></div>
    <div class="forecast-row"><span>Hit / crit</span><b>${f.hit}% / ${f.crit}% (crit ${f.critDamage})</b></div>
    <div class="forecast-row"><span>${defender.name} HP</span><b>${defender.hp} → ${Math.max(0, defender.hp - f.damage)}</b></div>
    ${f.counter ? `<div class="forecast-row"><span>Counterattack</span>
      <b>${f.counter.damage} dmg · ${f.counter.hit}% hit</b></div>` : ''}
    ${notes.length ? `<p class="forecast-note">${notes.join(' ')}</p>` : ''}`;
  box.hidden = false;
}

function renderActions() {
  const box = $('actions');
  box.innerHTML = '';
  const unit = activeUnit();
  const mine = unit && unit.side === 'player' && !busy && state.phase === 'battle';
  const add = (label, fn, opts = {}) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.disabled = !mine || !!opts.disabled;
    if (opts.primary) b.className = 'primary';
    if (opts.armed) b.classList.add('armed');
    if (opts.wide) b.classList.add('wide');
    b.title = opts.title || '';
    b.addEventListener('click', () => { ensureAudio(); fn(); });
    box.appendChild(b);
    return b;
  };
  if (!mine) {
    add(state && state.phase === 'over' ? 'Battle over' : 'Enemy is acting…', () => {}, { wide: true, disabled: true });
    return;
  }
  if (stage === 'move') {
    add('➜ Move (click a blue tile)', () => {}, { primary: true, wide: true });
    add('⏭ Wait here', () => playerWait(), { title: 'End this unit’s turn without moving (Space)' });
    add('? Help', showHelp);
  } else {
    const targets = alive(state, 'enemy').filter((f) => inRange(unit, unit, f));
    add(`⚔ Attack${targets.length ? ` (${targets.length})` : ''}`,
      () => { stage = 'act'; updateStageUi(); },
      { primary: targets.length > 0, disabled: targets.length === 0, armed: stage === 'act',
        title: 'Click a red-ringed enemy; hover first to see the forecast (A)' });
    if (unit.ability) {
      const a = ABILITIES[unit.ability];
      add(`${a.icon} ${a.name}${unit.cooldown ? ` (${unit.cooldown})` : ''}`,
        () => useAbility(),
        { disabled: unit.cooldown > 0, armed: stage === 'target-ability', title: `${a.blurb} (Q)` });
    }
    add('↩ Undo move', () => {
      undoMove(state, unit);
      stage = 'move';
      sfx.select();
      refreshAll();
    }, { title: 'Take back the move before acting (Esc)' });
    add('⏭ Wait', () => playerWait(), { title: 'End this unit’s turn (Space)' });
  }
}

function renderLog() {
  const list = $('log');
  list.innerHTML = '';
  if (!state) return;
  for (const entry of state.log.slice(-40)) {
    const li = document.createElement('li');
    li.className = entry.kind;
    li.textContent = entry.text;
    list.appendChild(li);
  }
  list.scrollTop = list.scrollHeight;
  const last = state.log[state.log.length - 1];
  if (last) $('status').textContent = last.text;
}

function renderTerrain(x, y) {
  const t = terrainAt(state, x, y);
  $('terrain-card').innerHTML =
    `<b>${t.name}</b> — ${t.blurb}` +
    (t.cover ? ` Cover −${t.cover}% hit.` : '') +
    (t.atk ? ` Attack +${t.atk}.` : '');
}

// ------------------------------------------------------------------- animation
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function addFx(fx) { view.effects.push({ age: 0, life: 1, ...fx }); }

function burst(x, y, color, n = 14) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = 40 + Math.random() * 110;
    addFx({ kind: 'particle', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60,
      r: 2 + Math.random() * 3, color, life: 0.7 });
  }
}

async function animateEvents(events) {
  for (const ev of events) {
    if (ev.type === 'move' && ev.path.length > 1) {
      sfx.move();
      const unit = ev.unit;
      for (let i = 1; i < ev.path.length; i++) {
        const from = ev.path[i - 1], to = ev.path[i];
        const t0 = performance.now();
        while (performance.now() - t0 < 150) {
          const p = (performance.now() - t0) / 150;
          view.anims.set(unit.id, {
            x: from.x + (to.x - from.x) * p,
            y: from.y + (to.y - from.y) * p,
            lift: Math.sin(p * Math.PI) * 5,
          });
          await wait(16);
        }
      }
      view.anims.delete(unit.id);
    } else if (ev.type === 'strike') {
      const a = tileCenter(ev.by.x, ev.by.y);
      const d = tileCenter(ev.unit.x, ev.unit.y);
      const ranged = distance(ev.by, ev.unit) > 1;
      if (ranged) {
        sfx.shoot();
        addFx({ kind: 'projectile', x: a.x, y: a.y - 18, tx: d.x, ty: d.y - 14,
          color: ev.by.side === 'player' ? '#ffe9a8' : '#ffb08a', life: 0.32 });
        await wait(330);
      } else {
        sfx.swing();
        const dx = Math.sign(ev.unit.x - ev.by.x) * 0.32;
        const dy = Math.sign(ev.unit.y - ev.by.y) * 0.32;
        view.anims.set(ev.by.id, { x: ev.by.x + dx, y: ev.by.y + dy, lift: 4 });
        await wait(170);
        view.anims.delete(ev.by.id);
      }
      if (ev.crit) sfx.crit(); else sfx.hit();
      view.anims.set(ev.unit.id, { x: ev.unit.x, y: ev.unit.y, flash: 1 });
      addFx({ kind: 'text', x: d.x, y: d.y - 34, life: 1.05,
        text: ev.crit ? `${ev.amount} CRIT!` : `−${ev.amount}`,
        color: ev.crit ? '#ffd166' : ev.unit.side === 'player' ? '#ff8a75' : '#ffffff',
        size: ev.crit ? 30 : 25 });
      burst(d.x, d.y - 12, ev.crit ? '#ffd166' : '#ff9a6a', ev.crit ? 22 : 13);
      await wait(300);
      view.anims.delete(ev.unit.id);
    } else if (ev.type === 'miss') {
      const d = tileCenter(ev.unit.x, ev.unit.y);
      sfx.miss();
      addFx({ kind: 'text', x: d.x, y: d.y - 34, life: 0.95,
        text: ev.cover ? 'MISS · cover' : 'MISS', color: '#cfd8e3', size: 20 });
      await wait(300);
    } else if (ev.type === 'heal') {
      const d = tileCenter(ev.unit.x, ev.unit.y);
      sfx.heal();
      addFx({ kind: 'text', x: d.x, y: d.y - 34, life: 1,
        text: `+${ev.amount} HP`, color: '#7be495', size: 23 });
      addFx({ kind: 'ring', x: d.x, y: d.y, color: '#7be495', life: 0.6 });
      burst(d.x, d.y - 10, '#a8e6ff', 10);
      await wait(320);
    } else if (ev.type === 'fireball') {
      const d = tileCenter(ev.x, ev.y);
      sfx.fire();
      addFx({ kind: 'ring', x: d.x, y: d.y, color: '#ff9a3c', life: 0.55 });
      burst(d.x, d.y, '#ffb347', 34);
      burst(d.x, d.y, '#ff6a3c', 22);
      await wait(420);
    } else if (ev.type === 'damage' && ev.why !== undefined && !ev.by) {
      const d = tileCenter(ev.unit.x, ev.unit.y);
      addFx({ kind: 'text', x: d.x, y: d.y - 30, life: 0.9,
        text: `−${ev.amount} ${ev.why}`, color: '#c6e265', size: 17 });
      await wait(240);
    } else if (ev.type === 'death') {
      const d = tileCenter(ev.unit.x, ev.unit.y);
      sfx.death();
      addFx({ kind: 'ring', x: d.x, y: d.y, color: ev.unit.side === 'enemy' ? '#ffd166' : '#ff6a55', life: 0.7 });
      burst(d.x, d.y - 10, CLASSES[ev.unit.kind].color, 26);
      addFx({ kind: 'text', x: d.x, y: d.y - 40, life: 1.1,
        text: 'DEFEATED', color: '#ffd166', size: 19 });
      await wait(380);
    } else if (ev.type === 'ability') {
      const d = tileCenter(ev.unit.x, ev.unit.y);
      sfx.guard();
      addFx({ kind: 'ring', x: d.x, y: d.y, color: '#9fd0ff', life: 0.6 });
      addFx({ kind: 'text', x: d.x, y: d.y - 38, life: 1,
        text: ev.name.toUpperCase(), color: '#9fd0ff', size: 18 });
      await wait(340);
    }
    refreshAll();
  }
}

async function runAction(fn) {
  busy = true;
  updateStageUi();
  const before = state.events.length;
  fn();
  const events = state.events.splice(before);
  // Damage events from strikes are already shown by the strike itself.
  await animateEvents(events.filter((e) => e.type !== 'damage' || e.why === 'poison' || e.why === 'the ember vent'));
  busy = false;
  afterAction();
}

function afterAction() {
  checkEnd(state);
  refreshAll();
  if (state.phase === 'over') {
    stage = 'over';
    showEnd();
    return;
  }
  const unit = activeUnit();
  if (unit && unit.side === 'player') {
    stage = 'move';
    sfx.turn();
    refreshAll();
  } else {
    maybeRunAi();
  }
}

async function maybeRunAi() {
  if (busy || !state || state.phase !== 'battle' || SHOT) return;
  const unit = activeUnit();
  if (!unit || unit.side !== 'enemy') {
    if (unit) { stage = 'move'; refreshAll(); }
    return;
  }
  busy = true;
  updateStageUi();
  await wait(480);
  const before = state.events.length;
  aiTakeTurn(state, unit);
  const events = state.events.splice(before);
  await animateEvents(events.filter((e) => e.type !== 'damage' || e.why === 'poison' || e.why === 'the ember vent'));
  busy = false;
  afterAction();
}

// ---------------------------------------------------------------- player input
function playerWait() {
  const unit = activeUnit();
  if (!unit || busy) return;
  runAction(() => applyWait(state, unit));
}

function useAbility() {
  const unit = activeUnit();
  if (!unit || busy || unit.cooldown > 0) return;
  if (unit.ability === 'shieldwall') {
    runAction(() => applyAbility(state, unit, unit));
  } else if (unit.ability === 'fireball') {
    stage = 'target-ability';
    view.mode = 'fireball';
    updateStageUi();
    view.mode = 'fireball';
  } else {
    stage = 'target-ability';
    updateStageUi();
  }
}

async function clickTile(x, y) {
  if (busy || !state || state.phase !== 'battle') return;
  ensureAudio(); startMusic();
  const unit = activeUnit();
  if (!unit || unit.side !== 'player') return;
  const clicked = unitAt(state, x, y);

  if (stage === 'move') {
    const spot = reachableTiles(state, unit).get(`${x},${y}`);
    if (spot) {
      busy = true;
      const before = state.events.length;
      applyMove(state, unit, spot);
      const events = state.events.splice(before);
      await animateEvents(events);
      busy = false;
      stage = 'act';
      sfx.select();
      refreshAll();
      // Standing on the gate can end a seize chapter at once.
      checkEnd(state);
      if (state.phase === 'over') showEnd();
    }
    return;
  }

  if (stage === 'target-ability') {
    if (unit.ability === 'fireball') {
      const d = Math.abs(unit.x - x) + Math.abs(unit.y - y);
      if (d >= 2 && d <= 3) {
        runAction(() => applyAbility(state, unit, { x, y }));
        return;
      }
    } else if (clicked && abilityTargets(unit).includes(clicked)) {
      runAction(() => applyAbility(state, unit, clicked));
      return;
    }
    stage = 'act';
    updateStageUi();
    return;
  }

  // stage === 'act': click a marked enemy to attack it.
  if (clicked && clicked.side === 'enemy' && inRange(unit, unit, clicked)) {
    $('forecast').hidden = true;
    runAction(() => applyAttack(state, unit, clicked));
  }
}

function hoverTile(x, y) {
  view.hoverTile = { x, y };
  view.cursor = { x, y };
  if (!state) return;
  renderTerrain(x, y);
  const unit = activeUnit();
  const hovered = unitAt(state, x, y);
  hoverUnit = hovered;
  renderUnitCard(hovered || unit);
  if (unit && unit.side === 'player' && hovered && hovered.side === 'enemy' &&
      (stage === 'act' || stage === 'target-ability') && inRange(unit, unit, hovered)) {
    renderForecast(unit, hovered);
  } else if (unit && unit.side === 'player' && stage === 'move' && hovered?.side === 'enemy') {
    $('forecast').hidden = true;
  }
  if (stage === 'move' && unit && unit.side === 'player') {
    const spot = reachableTiles(state, unit).get(`${x},${y}`);
    view.path = spot ? spot.path : null;
  } else {
    view.path = null;
  }
}

function tileFromEvent(event) {
  const rect = canvas.getBoundingClientRect();
  const x = Math.floor(((event.clientX - rect.left) / rect.width) * COLS);
  const y = Math.floor(((event.clientY - rect.top) / rect.height) * ROWS);
  return { x: Math.max(0, Math.min(COLS - 1, x)), y: Math.max(0, Math.min(ROWS - 1, y)) };
}

canvas.addEventListener('mousemove', (e) => {
  const { x, y } = tileFromEvent(e);
  hoverTile(x, y);
});
canvas.addEventListener('click', (e) => {
  const { x, y } = tileFromEvent(e);
  hoverTile(x, y);
  clickTile(x, y);
});

document.addEventListener('keydown', (e) => {
  ensureAudio();
  const unit = activeUnit();
  const cursor = view.cursor || (unit ? { x: unit.x, y: unit.y } : { x: 0, y: 0 });
  const moves = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1],
    a: null, A: null };
  if (e.key.startsWith('Arrow')) {
    e.preventDefault();
    const [dx, dy] = moves[e.key];
    hoverTile(Math.max(0, Math.min(COLS - 1, cursor.x + dx)),
      Math.max(0, Math.min(ROWS - 1, cursor.y + dy)));
  } else if (e.key === 'Enter') {
    e.preventDefault();
    clickTile(cursor.x, cursor.y);
  } else if (e.key === ' ' && unit && unit.side === 'player' && !busy) {
    e.preventDefault();
    if (stage === 'move') clickTile(unit.x, unit.y).then(() => playerWait());
    else playerWait();
  } else if ((e.key === 'q' || e.key === 'Q') && stage !== 'move') {
    useAbility();
  } else if (e.key === 'Escape') {
    if (stage === 'target-ability') { stage = 'act'; updateStageUi(); }
    else if (stage === 'act' && unit && unit.side === 'player' && !busy) {
      undoMove(state, unit);
      stage = 'move';
      refreshAll();
    }
  } else if (e.key === 'h' || e.key === 'H') {
    showHelp();
  } else if (e.key === 'm' || e.key === 'M') {
    toggleSound();
  }
});

// --------------------------------------------------------------------- overlays
function showOverlay(html) {
  const overlay = $('overlay');
  overlay.innerHTML = `<div class="overlay-card">${html}</div>`;
  overlay.hidden = false;
}
function hideOverlay() { $('overlay').hidden = true; }

function showMenu() {
  stage = 'menu';
  const chapters = CHAPTERS.map((ch, i) => {
    const locked = i > unlocked();
    const stars = progress.stars?.[i] ? '★★★'.slice(0, progress.stars[i]) : '';
    return `<button type="button" data-chapter="${i}" ${locked ? 'disabled' : ''}>
      <span>${locked ? '🔒 ' : ''}${ch.title}<small>${ch.objective}</small></span>
      <span class="stars">${stars}</span></button>`;
  }).join('');
  const diffs = Object.entries(DIFFICULTY).map(([key, d]) =>
    `<button type="button" data-diff="${key}" class="${difficulty === key ? 'armed' : ''}">${d.name}</button>`).join('');
  showOverlay(`
    <div class="flame">🔥</div>
    <h2>Emberfall Wardens</h2>
    <p class="tagline">Five chapters · six classes · one sky-road to save</p>
    <p class="left">The Ember Tyrant has woken the rust below the sky-road. Command Mira's
    wardens across grid battlefields: move with terrain cover, flank for bonus damage,
    read the forecast before you commit, and break the Tyrant's court. Every unit acts
    in speed order — the strip above the board is the turn order.</p>
    <div class="chapter-list">${chapters}</div>
    <div class="difficulty-row">${diffs}</div>
    <div class="overlay-actions">
      <button type="button" class="primary" id="ov-start">▶ ${progress.unlocked ? 'Continue campaign' : 'Begin Chapter 1'}</button>
      <button type="button" id="ov-help">How to play</button>
    </div>`);
  $('overlay').querySelectorAll('[data-chapter]').forEach((b) =>
    b.addEventListener('click', () => { ensureAudio(); startMusic(); startChapter(Number(b.dataset.chapter)); }));
  $('overlay').querySelectorAll('[data-diff]').forEach((b) =>
    b.addEventListener('click', () => { difficulty = b.dataset.diff; showMenu(); }));
  $('ov-start').addEventListener('click', () => {
    ensureAudio(); startMusic(); startChapter(unlocked());
  });
  $('ov-help').addEventListener('click', showHelp);
}

function showHelp() {
  showOverlay(`
    <h2>How to play</h2>
    <p class="tagline">Move, then act — in speed order</p>
    <div class="help-grid">
      <p><b>Turn order.</b> Each round every unit acts once, fastest first. The strip above
      the board shows who is next; the gold arrow marks the active unit.</p>
      <p><b>Move.</b> Blue tiles are reachable; the dashed line previews your path.
      Faint red tiles are enemy threat range. Pinewood costs 2 move and gives cover
      (−20% to be hit); high ground adds +2 damage; ember vents add +3 but burn you;
      shrines heal. Rivers and ruins block movement — wraiths fly over both.</p>
      <p><b>Attack.</b> After moving, red rings mark targets. Hover one for the forecast:
      damage, hit and crit chance, and the counterattack you would take. Archers and
      spitters strike at range 2–3 and cannot counter up close.</p>
      <p><b>Flanking.</b> Attack with an ally on the enemy's far side for +15% hit and
      +2 damage. Positioning wins battles.</p>
      <p><b>Abilities</b> (Q) recharge over 2–3 rounds: Shield Wall, Pinning Volley,
      Fireball, Mend, Storm Charge. Brutes and the Tyrant can stun you.</p>
      <p><b>Keys.</b> Arrows move the cursor, Enter confirms, Space waits, Esc undoes
      your move, H help, M mute.</p>
    </div>
    <div class="overlay-actions">
      <button type="button" class="primary" id="ov-back">${stage === 'menu' ? 'Back to campaign' : 'Back to battle'}</button>
    </div>`);
  $('ov-back').addEventListener('click', () => {
    if (stage === 'menu' || !state) showMenu();
    else { hideOverlay(); refreshAll(); }
  });
}

function showEnd() {
  const won = state.winner === 'player';
  if (won) sfx.victory(); else sfx.defeat();
  let stars = 0;
  if (won) {
    stars = 1 + (state.losses === 0 ? 1 : 0) + (state.round <= 6 ? 1 : 0);
    progress.unlocked = Math.max(progress.unlocked || 0, Math.min(CHAPTERS.length - 1, chapterIndex + 1));
    progress.stars = progress.stars || {};
    progress.stars[chapterIndex] = Math.max(progress.stars[chapterIndex] || 0, stars);
    saveProgress();
  }
  const last = chapterIndex >= CHAPTERS.length - 1;
  showOverlay(`
    <div class="flame">${won ? '🏆' : '🌑'}</div>
    <h2>${won ? (last ? 'The sky-road is safe!' : 'Victory!') : 'Defeat'}</h2>
    <p class="tagline">${state.chapter.title}</p>
    <p>${state.reason}</p>
    ${won ? `<p class="score-line">${'★'.repeat(stars)}${'☆'.repeat(3 - stars)} ·
      finished in <b>${state.round} rounds</b> · <b>${state.kills} enemies</b> defeated ·
      <b>${state.losses} wardens</b> lost · <b>${state.damageDealt} damage</b> dealt</p>` : ''}
    <div class="overlay-actions">
      ${won && !last ? '<button type="button" class="primary" id="ov-next">Next chapter ▶</button>' : ''}
      <button type="button" id="ov-retry">${won ? 'Replay chapter' : 'Try again'}</button>
      <button type="button" id="ov-menu">Campaign map</button>
    </div>`);
  if (won && !last) $('ov-next').addEventListener('click', () => startChapter(chapterIndex + 1));
  $('ov-retry').addEventListener('click', () => startChapter(chapterIndex));
  $('ov-menu').addEventListener('click', showMenu);
  refreshAll();
}

function toggleSound() {
  ensureAudio();
  setMuted(!isMuted());
  $('btn-sound').textContent = isMuted() ? '♪ Sound off' : '♪ Sound on';
  $('btn-sound').setAttribute('aria-pressed', String(isMuted()));
  if (!isMuted()) startMusic();
}

$('btn-help').addEventListener('click', () => { ensureAudio(); showHelp(); });
$('btn-menu').addEventListener('click', () => { ensureAudio(); showMenu(); });
$('btn-sound').addEventListener('click', toggleSound);

// ------------------------------------------------------------------ render loop
let lastFrame = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  view.time = now;
  view.effects = view.effects.filter((fx) => (fx.age += dt) < fx.life);
  if (state) drawBoard(ctx, state, view);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// ------------------------------------------------- screenshot staging (?shot=)
// Deterministic mid-battle states built through the real engine, so the
// screenshots in screenshots/ are genuine renders of this code.
function stageShot(name) {
  difficulty = 'warden';
  if (name === 'cover') {
    // Chapter 1 at the ford, two rounds in: Jun to move, path previewed,
    // enemy threat tinted red, battle log showing real exchanges.
    state = createBattle(0, difficulty, 42);
    chapterIndex = 0;
    advance(state);
    let guard = 0;
    while (state.round < 3 && state.phase === 'battle' && guard++ < 60) {
      const unit = currentUnit(state);
      if (!unit) break;
      aiTakeTurn(state, unit);
    }
    const jun = state.units.find((u) => u.name === 'Jun' && u.hp > 0) ||
      alive(state, 'player')[0];
    state.order = [jun, ...state.order.filter((u) => u !== jun)];
    state.turnIndex = 0;
    jun.acted = false;
    stage = 'move';
    $('chapter-title').textContent = state.chapter.title;
    $('objective').textContent = state.chapter.objective;
    refreshAll();
    const reach = [...reachableTiles(state, jun).values()]
      .sort((a, b) => b.cost - a.cost)[0];
    if (reach) hoverTile(reach.x, reach.y);
    renderUnitCard(jun);
  } else if (name === 'move') {
    // Chapter 2: Jun the rider to move — full reachable overlay + path.
    state = createBattle(1, difficulty, 7);
    chapterIndex = 1;
    advance(state);
    const jun = state.units.find((u) => u.name === 'Jun');
    const wraith = state.units.find((u) => u.kind === 'wraith');
    wraith.x = 6; wraith.y = 3;
    state.order = [jun, ...state.order.filter((u) => u !== jun)];
    state.turnIndex = 0;
    jun.acted = false;
    stage = 'move';
    $('chapter-title').textContent = state.chapter.title;
    $('objective').textContent = state.chapter.objective;
    refreshAll();
    hoverTile(5, 4);
  } else if (name === 'combat') {
    // Chapter 5: Mira flanks the Ember Tyrant, forecast open.
    state = createBattle(4, difficulty, 11);
    chapterIndex = 4;
    advance(state);
    const mira = state.units.find((u) => u.name === 'Mira');
    const jun = state.units.find((u) => u.name === 'Jun');
    const tyrant = state.units.find((u) => u.boss);
    mira.x = 8; mira.y = 4; mira.hp = 24;
    jun.x = 10; jun.y = 4; jun.hp = 19;
    tyrant.hp = 31;
    const asha = state.units.find((u) => u.name === 'Asha');
    asha.x = 7; asha.y = 6;
    state.order = [mira, ...state.order.filter((u) => u !== mira)];
    state.turnIndex = 0;
    mira.acted = false;
    stage = 'act';
    $('chapter-title').textContent = state.chapter.title;
    $('objective').textContent = state.chapter.objective;
    refreshAll();
    hoverTile(9, 4);
    renderForecast(mira, tyrant);
  } else if (name === 'victory') {
    // Chapter 1 won: the victory overlay over the final board.
    state = createBattle(0, difficulty, 5);
    chapterIndex = 0;
    advance(state);
    let guard = 0;
    while (state.phase === 'battle' && guard++ < 300) {
      const unit = currentUnit(state);
      if (!unit) break;
      aiTakeTurn(state, unit);
    }
    $('chapter-title').textContent = state.chapter.title;
    $('objective').textContent = state.chapter.objective;
    stage = 'over';
    refreshAll();
    showEnd();
  }
  view.time = 1200;
  drawBoard(ctx, state, view);
}

if (SHOT) {
  stageShot(SHOT);
} else {
  state = createBattle(0, difficulty, 20261213);
  advance(state);
  $('chapter-title').textContent = state.chapter.title;
  $('objective').textContent = state.chapter.objective;
  refreshAll();
  showMenu();
}

// Exposed for the headless playtest: the same engine the UI drives.
window.__emberfall = { createBattle, aiTakeTurn, currentUnit, advance, CHAPTERS };
