// Emberfall Wardens — canvas rendering. All art is drawn from code:
// textured terrain tiles, distinct unit silhouettes per class, move and
// range overlays that tint the board without hiding it, HP bars, damage
// numbers and particles.

import { TILE, COLS, ROWS, CLASSES } from './config.js';
import { terrainAt } from './engine.js';

export const BOARD_W = COLS * TILE;
export const BOARD_H = ROWS * TILE;

function hash(x, y, n = 0) {
  let h = (x * 374761393 + y * 668265263 + n * 974634211) >>> 0;
  h = Math.imul(h ^ (h >> 13), 1274126177);
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}

const TILE_COLORS = {
  '.': ['#7fae5c', '#74a354'], F: ['#5d8f4e', '#548547'],
  H: ['#a8a06b', '#9c945f'], R: ['#8d8578', '#7e7668'],
  W: ['#3e7ca8', '#35709c'], B: ['#a67c52', '#966f47'],
  S: ['#c9b458', '#bda84c'], G: ['#7fb8c9', '#6fabbf'],
  E: ['#6e4a3a', '#5f3f31'],
};

export function drawBoard(ctx, state, view) {
  const t = view.time / 1000;
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const ch = state.grid[y][x];
      const px = x * TILE, py = y * TILE;
      const [c1, c2] = TILE_COLORS[ch];
      ctx.fillStyle = (x + y) % 2 ? c1 : c2;
      ctx.fillRect(px, py, TILE, TILE);
      drawTerrainDetail(ctx, ch, px, py, x, y, t);
      ctx.strokeStyle = 'rgba(30,40,25,0.18)';
      ctx.lineWidth = 1;
      ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
    }
  }
  drawOverlays(ctx, state, view, t);
  const sorted = [...state.units].filter((u) => u.hp > 0).sort((a, b) => a.y - b.y);
  for (const unit of sorted) drawUnit(ctx, state, unit, view, t);
  drawEffects(ctx, view);
  if (view.cursor) {
    const { x, y } = view.cursor;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    const p = 4 + Math.sin(t * 5) * 1.5;
    ctx.strokeRect(x * TILE + p, y * TILE + p, TILE - p * 2, TILE - p * 2);
  }
}

function drawTerrainDetail(ctx, ch, px, py, x, y, t) {
  ctx.save();
  if (ch === '.' || ch === 'F' || ch === 'H') {
    ctx.strokeStyle = 'rgba(40,70,35,0.35)';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 5; i++) {
      const gx = px + 8 + hash(x, y, i) * (TILE - 16);
      const gy = py + 10 + hash(y, x, i + 9) * (TILE - 18);
      ctx.beginPath();
      ctx.moveTo(gx, gy);
      ctx.lineTo(gx - 2, gy - 6);
      ctx.moveTo(gx + 3, gy);
      ctx.lineTo(gx + 5, gy - 7);
      ctx.stroke();
    }
  }
  if (ch === 'F') {
    for (const [ox, oy, s] of [[20, 44, 1], [46, 38, 0.8], [34, 56, 0.65]]) {
      const cx = px + ox, cy = py + oy;
      ctx.fillStyle = '#5a4632';
      ctx.fillRect(cx - 2.5 * s, cy - 8 * s, 5 * s, 10 * s);
      for (let i = 0; i < 3; i++) {
        const w = (22 - i * 5) * s, top = cy - 12 * s - i * 11 * s;
        ctx.fillStyle = ['#2e5d3a', '#35704a', '#3f8557'][i];
        ctx.beginPath();
        ctx.moveTo(cx - w / 2, top + 14 * s);
        ctx.lineTo(cx, top);
        ctx.lineTo(cx + w / 2, top + 14 * s);
        ctx.closePath(); ctx.fill();
      }
    }
  } else if (ch === 'H') {
    ctx.fillStyle = 'rgba(120,105,70,0.85)';
    ctx.beginPath();
    ctx.moveTo(px + 8, py + 58); ctx.lineTo(px + 30, py + 24);
    ctx.lineTo(px + 44, py + 42); ctx.lineTo(px + 56, py + 28);
    ctx.lineTo(px + 66, py + 58); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,250,230,0.9)';
    ctx.beginPath();
    ctx.moveTo(px + 24, py + 32); ctx.lineTo(px + 30, py + 24);
    ctx.lineTo(px + 36, py + 32); ctx.lineTo(px + 30, py + 36);
    ctx.closePath(); ctx.fill();
  } else if (ch === 'W') {
    ctx.strokeStyle = 'rgba(210,240,255,0.55)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const wy = py + 16 + i * 20 + Math.sin(t * 2 + x + i) * 2;
      ctx.beginPath();
      ctx.moveTo(px + 8, wy);
      ctx.quadraticCurveTo(px + 24, wy - 5, px + 38, wy);
      ctx.quadraticCurveTo(px + 52, wy + 5, px + 64, wy);
      ctx.stroke();
    }
  } else if (ch === 'B') {
    ctx.fillStyle = '#8a6238';
    for (let i = 0; i < 5; i++) ctx.fillRect(px + 4, py + 6 + i * 13, TILE - 8, 9);
    ctx.fillStyle = '#6e4c2a';
    ctx.fillRect(px + 6, py + 2, 6, TILE - 4);
    ctx.fillRect(px + TILE - 12, py + 2, 6, TILE - 4);
  } else if (ch === 'R') {
    ctx.fillStyle = '#6f675c';
    ctx.fillRect(px + 6, py + 14, TILE - 12, TILE - 20);
    ctx.fillStyle = '#857c6e';
    for (let r = 0; r < 3; r++)
      for (let c = 0; c < 3; c++)
        ctx.fillRect(px + 10 + c * 19 + (r % 2) * 6, py + 18 + r * 15, 15, 11);
    ctx.strokeStyle = 'rgba(40,35,30,0.5)';
    ctx.beginPath();
    ctx.moveTo(px + 18, py + 14); ctx.lineTo(px + 28, py + 34); ctx.lineTo(px + 22, py + 52);
    ctx.stroke();
  } else if (ch === 'S') {
    const cx = px + TILE / 2, cy = py + TILE / 2;
    ctx.fillStyle = '#8d8578';
    ctx.beginPath(); ctx.arc(cx, cy + 8, 20, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#a89d8c';
    ctx.beginPath(); ctx.arc(cx, cy + 4, 16, 0, Math.PI * 2); ctx.fill();
    const flick = Math.sin(t * 7 + x) * 2;
    const grad = ctx.createRadialGradient(cx, cy - 6, 2, cx, cy - 6, 20);
    grad.addColorStop(0, 'rgba(255,240,190,0.95)');
    grad.addColorStop(0.5, 'rgba(255,160,60,0.75)');
    grad.addColorStop(1, 'rgba(255,90,30,0)');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(cx, cy - 6, 20, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffdf8a';
    ctx.beginPath();
    ctx.moveTo(cx - 6, cy + 2);
    ctx.quadraticCurveTo(cx - 7, cy - 12 + flick, cx, cy - 22 - flick);
    ctx.quadraticCurveTo(cx + 7, cy - 12 - flick, cx + 6, cy + 2);
    ctx.closePath(); ctx.fill();
  } else if (ch === 'G') {
    const cx = px + TILE / 2;
    ctx.strokeStyle = '#eaf7ff';
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(cx, py + 44, 22, Math.PI, 0); ctx.stroke();
    ctx.strokeStyle = 'rgba(160,220,255,0.8)';
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(cx, py + 44, 15, Math.PI, 0); ctx.stroke();
    ctx.fillStyle = '#dfeef5';
    ctx.fillRect(cx - 27, py + 40, 9, 26);
    ctx.fillRect(cx + 18, py + 40, 9, 26);
    ctx.fillStyle = '#ffd166';
    ctx.beginPath(); ctx.arc(cx, py + 20 + Math.sin(t * 3) * 2, 4, 0, Math.PI * 2); ctx.fill();
  } else if (ch === 'E') {
    ctx.strokeStyle = `rgba(255,${120 + Math.round(Math.sin(t * 4 + x * 2) * 40)},40,0.9)`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(px + 10, py + 58); ctx.lineTo(px + 28, py + 40);
    ctx.lineTo(px + 38, py + 50); ctx.lineTo(px + 56, py + 26);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,170,60,0.8)';
    for (let i = 0; i < 4; i++) {
      const ex = px + 14 + hash(x, y, i + 30) * 44;
      const ey = py + 54 - ((t * 14 + i * 17) % 38);
      ctx.beginPath(); ctx.arc(ex, ey, 2, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
}

function drawOverlays(ctx, state, view, t) {
  const pulse = 0.16 + Math.sin(t * 4) * 0.05;
  if (view.threat) {
    ctx.fillStyle = 'rgba(235,60,40,0.20)';
    for (const key of view.threat) {
      const [x, y] = key.split(',').map(Number);
      ctx.fillRect(x * TILE, y * TILE, TILE, TILE);
    }
  }
  if (view.reachable) {
    for (const spot of view.reachable.values()) {
      ctx.fillStyle = `rgba(60,145,255,${pulse + 0.24})`;
      ctx.fillRect(spot.x * TILE + 2, spot.y * TILE + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = 'rgba(190,225,255,0.55)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(spot.x * TILE + 2.5, spot.y * TILE + 2.5, TILE - 5, TILE - 5);
      ctx.fillStyle = 'rgba(230,245,255,0.85)';
      ctx.beginPath();
      ctx.arc(spot.x * TILE + TILE / 2, spot.y * TILE + TILE / 2, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (view.path && view.path.length > 1) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    view.path.forEach((p, i) => {
      const cx = p.x * TILE + TILE / 2, cy = p.y * TILE + TILE / 2;
      if (i === 0) ctx.moveTo(cx, cy); else ctx.lineTo(cx, cy);
    });
    ctx.stroke();
    ctx.setLineDash([]);
  }
  for (const target of view.targets || []) {
    const cx = target.x * TILE + TILE / 2, cy = target.y * TILE + TILE / 2;
    ctx.strokeStyle = view.mode === 'mend' ? '#7be495' : '#ff5a47';
    ctx.lineWidth = 3.5;
    const r = 27 + Math.sin(t * 6) * 2.5;
    for (let i = 0; i < 4; i++) {
      const a = (Math.PI / 2) * i + Math.PI / 4;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a - 0.42) * r, cy + Math.sin(a - 0.42) * r);
      ctx.arc(cx, cy, r, a - 0.42, a + 0.42);
      ctx.stroke();
    }
  }
  if (view.hoverTile && view.mode === 'fireball') {
    ctx.fillStyle = 'rgba(255,120,40,0.35)';
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++)
        ctx.fillRect((view.hoverTile.x + dx) * TILE, (view.hoverTile.y + dy) * TILE, TILE, TILE);
  }
}

// Unit silhouettes: each class is drawn from simple shapes so the classes
// read at a glance — shield, bow, staff, halo, horse, claws, sac, horns,
// ghost, mask, crown.
function drawUnit(ctx, state, unit, view, t) {
  const anim = view.anims.get(unit.id);
  let gx = unit.x, gy = unit.y, lift = 0, flash = 0;
  if (anim) {
    gx = anim.x; gy = anim.y; lift = anim.lift || 0; flash = anim.flash || 0;
  }
  const bob = unit.flying ? Math.sin(t * 3 + unit.id) * 3 : Math.sin(t * 2 + unit.id * 1.7) * 1.2;
  const cx = gx * TILE + TILE / 2;
  const cy = gy * TILE + TILE / 2 + bob - lift;
  const c = CLASSES[unit.kind];
  const big = unit.kind === 'brute' || unit.boss;
  const s = big ? 1.22 : 1;
  const active = view.activeId === unit.id;
  const spent = unit.acted && state.phase === 'battle';

  ctx.save();
  // ground shadow + team ring
  ctx.fillStyle = 'rgba(20,30,18,0.35)';
  ctx.beginPath(); ctx.ellipse(cx, gy * TILE + TILE - 9, 20 * s, 6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = unit.side === 'player' ? '#57b6ff' : '#ff6a55';
  ctx.lineWidth = active ? 4 : 2.5;
  ctx.beginPath(); ctx.ellipse(cx, gy * TILE + TILE - 10, 23 * s, 8, 0, 0, Math.PI * 2); ctx.stroke();
  if (active) {
    ctx.fillStyle = '#ffd166';
    const ay = cy - 52 * s + Math.sin(t * 5) * 3;
    ctx.beginPath();
    ctx.moveTo(cx - 8, ay); ctx.lineTo(cx + 8, ay); ctx.lineTo(cx, ay + 11);
    ctx.closePath(); ctx.fill();
  }
  if (spent && !active) ctx.globalAlpha = 0.55;
  ctx.translate(cx, cy);
  ctx.scale(s, s);
  const body = flash > 0 ? '#ffffff' : c.color;
  const accent = c.accent;
  const skin = unit.side === 'player' ? '#f2c49b' : '#c9b8a3';

  const robe = (color, w = 15) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(-w, 24); ctx.quadraticCurveTo(-w + 2, -6, -7, -14);
    ctx.lineTo(7, -14); ctx.quadraticCurveTo(w - 2, -6, w, 24);
    ctx.closePath(); ctx.fill();
  };
  const head = (color = skin, r = 8.5) => {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(0, -21, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(30,25,20,0.85)';
    ctx.beginPath(); ctx.arc(-3, -21, 1.4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(3, -21, 1.4, 0, Math.PI * 2); ctx.fill();
  };

  switch (unit.kind) {
    case 'warden': {
      robe(body, 14);
      ctx.fillStyle = accent; ctx.fillRect(-14, 16, 28, 5);
      head();
      ctx.fillStyle = '#d7dee8'; // helm + plume
      ctx.beginPath(); ctx.arc(0, -24, 9.5, Math.PI, 0); ctx.fill();
      ctx.fillStyle = '#e2543e';
      ctx.beginPath(); ctx.ellipse(0, -35, 4, 8, 0.3, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#9fb4c8'; // shield
      ctx.beginPath();
      ctx.moveTo(-24, -10); ctx.lineTo(-9, -14); ctx.lineTo(-9, 8);
      ctx.quadraticCurveTo(-16, 20, -24, 10); ctx.closePath(); ctx.fill();
      ctx.fillStyle = accent;
      ctx.beginPath(); ctx.arc(-16.5, -1, 4, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#e8eef5'; ctx.lineWidth = 3.5; // sword
      ctx.beginPath(); ctx.moveTo(13, 2); ctx.lineTo(26, -16); ctx.stroke();
      break;
    }
    case 'archer': {
      robe(body, 12);
      head();
      ctx.fillStyle = '#35684a'; // hood
      ctx.beginPath(); ctx.arc(0, -23, 11, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-11, -23); ctx.lineTo(0, -38); ctx.lineTo(11, -23); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#7a5230'; ctx.lineWidth = 3.5; // bow
      ctx.beginPath(); ctx.arc(16, -4, 17, -1.25, 1.25); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 1.2;
      const bx = 16 + Math.cos(1.25) * 17, by = -4 + Math.sin(1.25) * 17;
      ctx.beginPath(); ctx.moveTo(bx, by - 2 * (by + 4)); ctx.lineTo(bx, by); ctx.stroke();
      ctx.strokeStyle = '#e8dcc0'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(4, -4); ctx.lineTo(28, -4); ctx.stroke();
      break;
    }
    case 'pyro': {
      robe(body, 13);
      ctx.fillStyle = accent; ctx.fillRect(-13, 18, 26, 4);
      head();
      ctx.fillStyle = '#8a3b2a'; // pointed hat
      ctx.beginPath(); ctx.moveTo(-13, -26); ctx.lineTo(3, -48); ctx.lineTo(13, -26); ctx.closePath(); ctx.fill();
      ctx.fillRect(-15, -28, 30, 4);
      ctx.strokeStyle = '#6e4c2a'; ctx.lineWidth = 3.5; // staff
      ctx.beginPath(); ctx.moveTo(15, 22); ctx.lineTo(19, -26); ctx.stroke();
      const fl = Math.sin(t * 9 + unit.id) * 2;
      const grad = ctx.createRadialGradient(19, -31, 1, 19, -31, 13);
      grad.addColorStop(0, 'rgba(255,240,190,1)');
      grad.addColorStop(1, 'rgba(255,110,40,0)');
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.arc(19, -31 + fl * 0.4, 13, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'cleric': {
      robe(body, 14);
      ctx.fillStyle = accent;
      ctx.beginPath(); ctx.moveTo(-4, -12); ctx.lineTo(4, -12); ctx.lineTo(7, 24); ctx.lineTo(-7, 24); ctx.closePath(); ctx.fill();
      head();
      ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 3; // halo
      ctx.beginPath(); ctx.ellipse(0, -36, 10, 3.5, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = '#8a6238'; ctx.lineWidth = 3.5; // mace
      ctx.beginPath(); ctx.moveTo(13, 6); ctx.lineTo(22, -12); ctx.stroke();
      ctx.fillStyle = '#f2c14e';
      ctx.beginPath(); ctx.arc(23, -15, 6, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'rider': {
      // horse
      ctx.fillStyle = '#e8e2d4';
      ctx.beginPath(); ctx.ellipse(0, 12, 21, 11, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(19, 0, 8, 6, -0.6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#c9bfa8';
      for (const lx of [-14, -6, 9, 16]) ctx.fillRect(lx, 18, 4.5, 12);
      ctx.strokeStyle = '#7a5fb5'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(-20, 6); ctx.quadraticCurveTo(-28, 16, -24, 26); ctx.stroke();
      ctx.fillStyle = body; ctx.fillRect(-10, 2, 18, 8); // saddle cloth
      robe(body, 10);
      ctx.save(); ctx.translate(0, -14); head(); ctx.restore();
      ctx.fillStyle = '#5a4490';
      ctx.beginPath(); ctx.arc(0, -38, 9, Math.PI, 0); ctx.fill();
      ctx.strokeStyle = '#dfe8f2'; ctx.lineWidth = 3; // lance
      ctx.beginPath(); ctx.moveTo(6, -12); ctx.lineTo(34, -26); ctx.stroke();
      ctx.fillStyle = accent;
      ctx.beginPath(); ctx.moveTo(34, -26); ctx.lineTo(26, -27); ctx.lineTo(30, -20); ctx.closePath(); ctx.fill();
      break;
    }
    case 'husk': {
      ctx.fillStyle = body;
      ctx.beginPath(); ctx.ellipse(0, 4, 16, 20, 0.15, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#6e4526';
      for (let i = 0; i < 4; i++) ctx.fillRect(-13, -6 + i * 9, 26, 3);
      head('#a88a6a', 8);
      ctx.fillStyle = '#ffcf5c'; // furnace eyes
      ctx.beginPath(); ctx.arc(-3, -21, 1.8, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(3, -21, 1.8, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#d8d2c4'; ctx.lineWidth = 2.6; // claws
      for (const side of [-1, 1])
        for (let i = 0; i < 3; i++) {
          ctx.beginPath();
          ctx.moveTo(side * 15, 8 + i * 3);
          ctx.lineTo(side * (24 + i * 2), 16 + i * 4);
          ctx.stroke();
        }
      break;
    }
    case 'spitter': {
      robe(body, 14);
      ctx.fillStyle = accent; // slag sac
      ctx.beginPath(); ctx.ellipse(0, 8, 12, 13, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,150,50,0.85)';
      ctx.beginPath(); ctx.arc(-3, 6, 4, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(4, 13, 3, 0, Math.PI * 2); ctx.fill();
      head('#9aa873', 8);
      ctx.fillStyle = '#4a5a2a';
      ctx.beginPath(); ctx.ellipse(0, -15, 6, 3.4, 0, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'brute': {
      ctx.fillStyle = body;
      ctx.beginPath(); ctx.ellipse(0, 6, 20, 21, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#5e2d22';
      ctx.beginPath(); ctx.ellipse(0, 10, 13, 13, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffb347'; // furnace belly
      ctx.beginPath(); ctx.arc(0, 10, 7 + Math.sin(t * 5) * 1.2, 0, Math.PI * 2); ctx.fill();
      head('#b08a6a', 9);
      ctx.strokeStyle = '#e8dcc8'; ctx.lineWidth = 4; // horns
      ctx.beginPath(); ctx.moveTo(-8, -28); ctx.quadraticCurveTo(-20, -34, -19, -22); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(8, -28); ctx.quadraticCurveTo(20, -34, 19, -22); ctx.stroke();
      ctx.fillStyle = body; // fists
      ctx.beginPath(); ctx.arc(-22, 14, 8, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(22, 14, 8, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'wraith': {
      const grad = ctx.createLinearGradient(0, -34, 0, 26);
      grad.addColorStop(0, 'rgba(90,95,140,0.95)');
      grad.addColorStop(1, 'rgba(90,95,140,0.15)');
      ctx.fillStyle = flash > 0 ? '#fff' : grad;
      ctx.beginPath();
      ctx.moveTo(-13, 24);
      ctx.quadraticCurveTo(-16, -18, 0, -30);
      ctx.quadraticCurveTo(16, -18, 13, 24);
      ctx.lineTo(7, 16); ctx.lineTo(2, 25); ctx.lineTo(-3, 16); ctx.lineTo(-8, 25);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#cfe0ff';
      ctx.beginPath(); ctx.arc(-4.5, -16, 2.4, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(4.5, -16, 2.4, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(200,215,255,0.9)'; ctx.lineWidth = 2.4;
      for (const side of [-1, 1])
        for (let i = 0; i < 3; i++) {
          ctx.beginPath();
          ctx.moveTo(side * 12, 2 + i * 3);
          ctx.lineTo(side * (21 + i * 2), 10 + i * 4);
          ctx.stroke();
        }
      break;
    }
    case 'hexer': {
      robe(body, 13);
      ctx.fillStyle = accent; ctx.fillRect(-13, 18, 26, 4);
      head('#d8c8e8', 8.5);
      ctx.fillStyle = '#3a2450'; // mask + tall hat
      ctx.beginPath(); ctx.ellipse(0, -20, 7.5, 9, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#d8a7ff';
      ctx.beginPath(); ctx.arc(-3, -22, 1.7, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(3, -22, 1.7, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#4a3066';
      ctx.beginPath(); ctx.moveTo(-12, -27); ctx.lineTo(0, -50); ctx.lineTo(12, -27); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#e8e0ff'; ctx.lineWidth = 2.6; // quill
      ctx.beginPath(); ctx.moveTo(13, 4); ctx.quadraticCurveTo(26, -14, 20, -26); ctx.stroke();
      ctx.fillStyle = '#9be15d';
      ctx.beginPath(); ctx.arc(20, -26, 3, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'tyrant': {
      // wings
      ctx.fillStyle = 'rgba(90,35,30,0.92)';
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(side * 8, -8);
        ctx.quadraticCurveTo(side * 38, -34, side * 34, -4);
        ctx.quadraticCurveTo(side * 26, -10, side * 24, 8);
        ctx.quadraticCurveTo(side * 15, 0, side * 10, 12);
        ctx.closePath(); ctx.fill();
      }
      robe(body, 16);
      ctx.fillStyle = '#5e2018';
      ctx.beginPath(); ctx.ellipse(0, 8, 11, 14, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffb347';
      ctx.beginPath(); ctx.arc(0, 8, 6 + Math.sin(t * 6) * 1.4, 0, Math.PI * 2); ctx.fill();
      head('#c99a7a', 9.5);
      ctx.fillStyle = '#ffd166'; // crown of cinders
      ctx.beginPath();
      ctx.moveTo(-11, -28); ctx.lineTo(-11, -40); ctx.lineTo(-5, -32);
      ctx.lineTo(0, -44); ctx.lineTo(5, -32); ctx.lineTo(11, -40); ctx.lineTo(11, -28);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ff5a3c';
      ctx.beginPath(); ctx.arc(0, -33, 3, 0, Math.PI * 2); ctx.fill();
      break;
    }
    default:
      robe(body); head();
  }
  ctx.restore();

  // HP bar + status pips
  const w = 46 * s, hx = cx - w / 2, hy = gy * TILE + TILE - 20;
  ctx.fillStyle = 'rgba(15,20,15,0.72)';
  ctx.fillRect(hx - 1, hy - 1, w + 2, 8);
  const frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = frac > 0.5 ? '#6fce62' : frac > 0.25 ? '#f2c14e' : '#ef5350';
  ctx.fillRect(hx, hy, w * frac, 6);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 10px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${unit.hp}`, cx, hy + 6);
  const pips = [];
  if (unit.poison > 0) pips.push(['☠', '#9be15d']);
  if (unit.stunned) pips.push(['✦', '#ffd166']);
  if (unit.rooted) pips.push(['⚓', '#cfe8ff']);
  if (unit.guarding) pips.push(['🛡', '#9fd0ff']);
  pips.forEach(([glyph, color], i) => {
    ctx.fillStyle = color;
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillText(glyph, cx - 18 + i * 15, gy * TILE + 15);
  });
  if (unit.boss) {
    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.fillText('★ BOSS', cx, gy * TILE + 14);
  }
}

function drawEffects(ctx, view) {
  for (const fx of view.effects) {
    const a = Math.max(0, 1 - fx.age / fx.life);
    if (fx.kind === 'text') {
      ctx.save();
      ctx.globalAlpha = a;
      ctx.font = `900 ${fx.size || 24}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(20,15,10,0.85)';
      const y = fx.y - fx.age * 42;
      ctx.strokeText(fx.text, fx.x, y);
      ctx.fillStyle = fx.color;
      ctx.fillText(fx.text, fx.x, y);
      ctx.restore();
    } else if (fx.kind === 'ring') {
      ctx.save();
      ctx.globalAlpha = a;
      ctx.strokeStyle = fx.color;
      ctx.lineWidth = 4 * a + 1;
      ctx.beginPath();
      ctx.arc(fx.x, fx.y, 10 + fx.age * 90, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else if (fx.kind === 'particle') {
      ctx.save();
      ctx.globalAlpha = a;
      ctx.fillStyle = fx.color;
      ctx.beginPath();
      ctx.arc(fx.x + fx.vx * fx.age, fx.y + fx.vy * fx.age + 160 * fx.age * fx.age, fx.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (fx.kind === 'projectile') {
      const p = Math.min(1, fx.age / fx.life);
      const x = fx.x + (fx.tx - fx.x) * p;
      const y = fx.y + (fx.ty - fx.y) * p - Math.sin(p * Math.PI) * 26;
      ctx.save();
      ctx.fillStyle = fx.color;
      ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath(); ctx.arc(x, y, 2.2, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
  }
}

export function tileCenter(x, y) {
  return { x: x * TILE + TILE / 2, y: y * TILE + TILE / 2 };
}
