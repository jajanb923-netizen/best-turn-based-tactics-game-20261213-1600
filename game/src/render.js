// Canvas renderer: a painterly drowned coast, readable grid, distinct unit
// silhouettes, range overlays that never hide the board, turn-order bar,
// damage-forecast panel and combat feedback (floaters, particles, shake).
import { BOARD, PANEL, PALETTE, TERRAIN, TOPBAR_H, VIEW, key, manhattan, tileCenter } from './config.js';
import { CLASSES, classOf, alive } from './units.js';
import { attackTiles, forecast, terrainAt, unitAt } from './rules.js';
import { hash2 } from './random.js';

export function panelButtons(state) {
  const x = PANEL.x + 16, w = PANEL.width - 32;
  return [
    { action: 'attack', label: '⚔ Attack', hint: '1', x, y: 410, w: (w - 8) / 2, h: 40 },
    { action: 'ability', label: '✦ Ability', hint: '2', x: x + (w + 8) / 2, y: 410, w: (w - 8) / 2, h: 40 },
    { action: 'wait', label: '◷ Wait', hint: '3', x, y: 456, w: (w - 8) / 2, h: 36 },
    { action: 'undo', label: '↩ Undo move', hint: 'U', x: x + (w + 8) / 2, y: 456, w: (w - 8) / 2, h: 36 },
    { action: 'endturn', label: state.phase === 'player' ? 'END TURN  ⏎' : 'ENEMY TURN…', hint: 'Space', x, y: 640, w, h: 48 },
  ];
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function text(ctx, s, x, y, size, color, align = 'left', weight = 600) {
  ctx.font = `${weight} ${size}px "Segoe UI", system-ui, sans-serif`;
  ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillText(s, x, y);
}
function wrap(ctx, s, x, y, maxW, size, color, lh = 17) {
  ctx.font = `500 ${size}px "Segoe UI", system-ui, sans-serif`;
  const words = s.split(' '); let line = '', yy = y;
  for (const w of words) {
    if (ctx.measureText(line + w).width > maxW && line) { text(ctx, line, x, yy, size, color, 'left', 500); yy += lh; line = ''; }
    line += w + ' ';
  }
  if (line) text(ctx, line.trim(), x, yy, size, color, 'left', 500);
  return yy + lh;
}

const TILE_FILL = {
  '.': ['#2e5d4b', '#26503f'], '~': ['#155e75', '#0e4a63'], '^': ['#6b6f7a', '#545863'],
  'r': ['#2a5a44', '#214a38'], 'e': ['#4a3226', '#3a271d'], '#': ['#3d4a52', '#2f3a42'], 'B': ['#33524a', '#2a443e'],
};

function drawTile(ctx, state, col, row, time) {
  const x = BOARD.x + col * BOARD.tile, y = BOARD.y + row * BOARD.tile, t = BOARD.tile;
  const ch = state.grid[row][col];
  const [c1, c2] = TILE_FILL[ch] || TILE_FILL['.'];
  const g = ctx.createLinearGradient(x, y, x + t, y + t);
  g.addColorStop(0, c1); g.addColorStop(1, c2);
  ctx.fillStyle = g; ctx.fillRect(x, y, t, t);
  const h = hash2(col, row);
  // deterministic speckle so the coast feels painted, not tiled
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  for (let i = 0; i < 5; i++) {
    const sx = x + hash2(col * 9 + i, row * 3) * t, sy = y + hash2(col * 4, row * 11 + i) * t;
    ctx.beginPath(); ctx.arc(sx, sy, 1 + hash2(i, col + row) * 2.2, 0, 7); ctx.fill();
  }
  if (ch === '~') {
    ctx.strokeStyle = 'rgba(140,230,240,0.5)'; ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const wy = y + 14 + i * 20 + Math.sin(time * 1.6 + col + i * 2) * 2;
      ctx.beginPath();
      for (let px = 6; px <= t - 6; px += 6) ctx.lineTo(x + px, wy + Math.sin(px * 0.35 + time * 2.4 + row) * 2.4);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(190,245,255,0.10)'; ctx.fillRect(x, y, t, 7);
  } else if (ch === '^') {
    ctx.fillStyle = 'rgba(0,0,0,0.28)'; ctx.fillRect(x, y + t - 12, t, 12);
    ctx.fillStyle = '#828896';
    ctx.beginPath(); ctx.moveTo(x + 6, y + t - 10); ctx.lineTo(x + 24, y + 12); ctx.lineTo(x + 44, y + 26);
    ctx.lineTo(x + t - 6, y + t - 10); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#a7adbb';
    ctx.beginPath(); ctx.moveTo(x + 24, y + 12); ctx.lineTo(x + 44, y + 26); ctx.lineTo(x + 34, y + t - 10); ctx.lineTo(x + 18, y + t - 10); ctx.closePath(); ctx.fill();
    text(ctx, '▲', x + t - 12, y + 12, 13, '#ffe9a8', 'center', 800);
  } else if (ch === 'r') {
    ctx.strokeStyle = '#57b877'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    for (let i = 0; i < 7; i++) {
      const bx = x + 8 + i * 9 + h * 4, sway = Math.sin(time * 1.8 + col * 2 + i) * 3;
      ctx.beginPath(); ctx.moveTo(bx, y + t - 6);
      ctx.quadraticCurveTo(bx + sway, y + t * 0.5, bx + sway * 1.6, y + 12 + (i % 3) * 6); ctx.stroke();
    }
    ctx.fillStyle = '#d9c27a';
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.ellipse(x + 16 + i * 20, y + 16 + (i % 2) * 8, 3, 7, 0.3, 0, 7); ctx.fill(); }
  } else if (ch === 'e') {
    const pulse = 0.65 + Math.sin(time * 3.2 + col * 1.7 + row) * 0.35;
    ctx.strokeStyle = `rgba(255,122,60,${0.55 * pulse})`; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x + 8, y + t - 12); ctx.lineTo(x + 26, y + 34); ctx.lineTo(x + 40, y + 44); ctx.lineTo(x + t - 10, y + 14); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x + 26, y + 34); ctx.lineTo(x + 20, y + 14); ctx.stroke();
    const rg = ctx.createRadialGradient(x + t / 2, y + t / 2, 2, x + t / 2, y + t / 2, 34);
    rg.addColorStop(0, `rgba(255,160,60,${0.4 * pulse})`); rg.addColorStop(1, 'rgba(255,120,40,0)');
    ctx.fillStyle = rg; ctx.fillRect(x, y, t, t);
    text(ctx, '♨', x + t - 12, y + 12, 14, '#ffb37a', 'center', 800);
  } else if (ch === '#') {
    ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.ellipse(x + t / 2, y + t - 10, 26, 7, 0, 0, 7); ctx.fill();
    for (const [px, ph] of [[14, 40], [30, 52], [46, 34]]) {
      const pg = ctx.createLinearGradient(x + px, y, x + px + 12, y);
      pg.addColorStop(0, '#8b98a3'); pg.addColorStop(1, '#57636d');
      ctx.fillStyle = pg; ctx.fillRect(x + px, y + t - 12 - ph, 12, ph);
      ctx.fillStyle = '#aeb9c2'; ctx.fillRect(x + px - 2, y + t - 14 - ph, 16, 6);
      ctx.strokeStyle = 'rgba(40,60,55,0.7)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x + px + 3, y + t - 12 - ph + 8); ctx.lineTo(x + px + 8, y + t - 16); ctx.stroke();
    }
  } else if (ch === 'B') {
    const pulse = 0.8 + Math.sin(time * 5 + col) * 0.2;
    ctx.fillStyle = '#54453a'; ctx.fillRect(x + 28, y + 38, 12, 20);
    ctx.fillStyle = '#2c2c34'; ctx.beginPath(); ctx.ellipse(x + t / 2, y + 38, 20, 8, 0, 0, 7); ctx.fill();
    const fg = ctx.createRadialGradient(x + t / 2, y + 26, 2, x + t / 2, y + 26, 34 * pulse);
    fg.addColorStop(0, 'rgba(255,210,110,0.85)'); fg.addColorStop(0.45, 'rgba(255,122,60,0.5)'); fg.addColorStop(1, 'rgba(255,90,40,0)');
    ctx.fillStyle = fg; ctx.beginPath(); ctx.arc(x + t / 2, y + 26, 34 * pulse, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffd166';
    ctx.beginPath(); ctx.moveTo(x + t / 2 - 8, y + 38);
    ctx.quadraticCurveTo(x + t / 2 - 3, y + 14 - pulse * 6, x + t / 2 + 2, y + 6);
    ctx.quadraticCurveTo(x + t / 2 + 9, y + 20, x + t / 2 + 8, y + 38); ctx.closePath(); ctx.fill();
  } else {
    ctx.strokeStyle = 'rgba(140,220,160,0.35)'; ctx.lineWidth = 2; ctx.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      const bx = x + 8 + hash2(col * 13 + i, row * 7) * (t - 16), by = y + 16 + hash2(col * 5, row * 17 + i) * (t - 24);
      ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + 3, by - 8); ctx.stroke();
    }
    if (h > 0.82) { ctx.fillStyle = '#ffd9e8'; ctx.beginPath(); ctx.arc(x + 18 + h * 30, y + 20 + h * 24, 3, 0, 7); ctx.fill(); }
  }
  ctx.strokeStyle = 'rgba(6,24,30,0.55)'; ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, t - 1, t - 1);
}

function drawOverlays(ctx, state, time) {
  const t = BOARD.tile;
  // boss slam telegraph: hatched red, board still readable
  for (const s of state.slamTiles || []) {
    const x = BOARD.x + s.col * t, y = BOARD.y + s.row * t;
    ctx.fillStyle = `rgba(244,63,94,${0.28 + Math.sin(time * 6) * 0.1})`; ctx.fillRect(x + 2, y + 2, t - 4, t - 4);
    ctx.strokeStyle = '#f43f5e'; ctx.lineWidth = 3; ctx.strokeRect(x + 3, y + 3, t - 6, t - 6);
    text(ctx, '⚠', x + t / 2, y + 14, 16, '#ffe4e6', 'center', 900);
  }
  const sel = state.units.find((u) => u.id === state.selectedId);
  if (sel && alive(sel) && state.phase === 'player') {
    if (state.mode === 'move' && state.reach) {
      for (const v of state.reach.values()) {
        if (v.col === sel.col && v.row === sel.row) continue;
        const x = BOARD.x + v.col * t, y = BOARD.y + v.row * t;
        ctx.fillStyle = PALETTE.move; rr(ctx, x + 4, y + 4, t - 8, t - 8, 9); ctx.fill();
        ctx.fillStyle = 'rgba(220,250,255,0.9)';
        ctx.beginPath(); ctx.arc(x + t / 2, y + t / 2, 4, 0, 7); ctx.fill();
      }
    }
    if (state.mode === 'attack' || state.mode === 'ability') {
      const ability = classOf(sel).ability;
      const range = state.mode === 'ability' && ability && (ability.heal || sel.cls === 'pyro') ? [0, 3]
        : state.mode === 'ability' && sel.cls === 'knight' ? [1, 1] : undefined;
      const tiles = attackTiles(state, sel, range);
      const healMode = state.mode === 'ability' && ability?.heal;
      for (const v of tiles) {
        const x = BOARD.x + v.col * t, y = BOARD.y + v.row * t;
        ctx.strokeStyle = healMode ? '#78ffaa' : '#ff5d73'; ctx.lineWidth = 3; ctx.lineCap = 'round';
        const c = 13, p = 5;
        for (const [cx, cy, dx, dy] of [[x + p, y + p, 1, 1], [x + t - p, y + p, -1, 1], [x + p, y + t - p, 1, -1], [x + t - p, y + t - p, -1, -1]]) {
          ctx.beginPath(); ctx.moveTo(cx + dx * c, cy); ctx.lineTo(cx, cy); ctx.lineTo(cx, cy + dy * c); ctx.stroke();
        }
        ctx.fillStyle = healMode ? 'rgba(120,255,170,0.12)' : PALETTE.range.replace('0.30', '0.13');
        ctx.fillRect(x + 3, y + 3, t - 6, t - 6);
      }
      // AoE footprint preview under the cursor for Ember Nova
      if (state.mode === 'ability' && sel.cls === 'pyro' && state.hover) {
        for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
          const col = state.hover.col + dc, row = state.hover.row + dr;
          if (col < 0 || row < 0 || col >= BOARD.cols || row >= BOARD.rows) continue;
          const x = BOARD.x + col * t, y = BOARD.y + row * t;
          ctx.fillStyle = 'rgba(255,140,50,0.4)'; ctx.fillRect(x + 2, y + 2, t - 4, t - 4);
          ctx.strokeStyle = '#ffb37a'; ctx.lineWidth = 2; ctx.strokeRect(x + 2, y + 2, t - 4, t - 4);
        }
      }
    }
    // hover path preview
    if (state.mode === 'move' && state.hoverPath?.length) {
      ctx.strokeStyle = '#ffe9a8'; ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.setLineDash([2, 9]);
      ctx.beginPath();
      const start = tileCenter(sel.col, sel.row); ctx.moveTo(start.x, start.y);
      for (const p of state.hoverPath) { const c = tileCenter(p.col, p.row); ctx.lineTo(c.x, c.y); }
      ctx.stroke(); ctx.setLineDash([]);
    }
  }
  if (state.hover) {
    const x = BOARD.x + state.hover.col * t, y = BOARD.y + state.hover.row * t;
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 2.5;
    rr(ctx, x + 2, y + 2, t - 4, t - 4, 8); ctx.stroke();
  }
  if (state.cursor) {
    const x = BOARD.x + state.cursor.col * t, y = BOARD.y + state.cursor.row * t;
    ctx.strokeStyle = PALETTE.gold; ctx.lineWidth = 3;
    rr(ctx, x + 6, y + 6, t - 12, t - 12, 10); ctx.stroke();
  }
}

/** Distinct silhouette per class — readable at contact-sheet size. */
export function drawUnitFigure(ctx, unit, cx, cy, scale, time) {
  const c = classOf(unit);
  const s = scale * (c.boss ? 1.38 : c.big ? 1.22 : 1);
  const bob = Math.sin(time * 2.4 + unit.bobSeed) * 2 * s;
  const y = cy + bob;
  ctx.save(); ctx.translate(cx, y); ctx.scale(s, s);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(0, 24 - bob / s, 20, 6, 0, 0, 7); ctx.fill();
  const body = (color, dark) => {
    const g = ctx.createLinearGradient(0, -26, 0, 24);
    g.addColorStop(0, color); g.addColorStop(1, dark);
    ctx.fillStyle = g;
  };
  ctx.lineCap = 'round';
  if (unit.cls === 'knight') {
    body('#f4b942', '#8a5a16');
    ctx.beginPath(); ctx.moveTo(-13, 22); ctx.lineTo(-10, -8); ctx.quadraticCurveTo(0, -18, 10, -8); ctx.lineTo(13, 22); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#d7dee8'; ctx.beginPath(); ctx.arc(0, -18, 10, 0, 7); ctx.fill(); // helm
    ctx.fillStyle = '#334155'; ctx.fillRect(-7, -20, 14, 4); // visor
    ctx.strokeStyle = '#ff5d73'; ctx.lineWidth = 5; // plume
    ctx.beginPath(); ctx.moveTo(0, -28); ctx.quadraticCurveTo(12, -34, 16, -22); ctx.stroke();
    ctx.fillStyle = '#b45309'; // shield
    ctx.beginPath(); ctx.moveTo(-24, -10); ctx.lineTo(-10, -14); ctx.lineTo(-10, 8); ctx.quadraticCurveTo(-17, 20, -24, 8); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#ffe9a8'; ctx.lineWidth = 2.5; ctx.stroke();
    text(ctx, '✦', -17, 0, 13, '#ffe9a8', 'center', 900);
    ctx.strokeStyle = '#e8eef5'; ctx.lineWidth = 4.5; // sword
    ctx.beginPath(); ctx.moveTo(13, 2); ctx.lineTo(27, -18); ctx.stroke();
    ctx.strokeStyle = '#8a5a16'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(10, 6); ctx.lineTo(15, -1); ctx.stroke();
  } else if (unit.cls === 'archer') {
    body('#3f9e57', '#1e5631');
    ctx.beginPath(); ctx.moveTo(-12, 22); ctx.quadraticCurveTo(-14, -14, 0, -20); ctx.quadraticCurveTo(14, -14, 12, 22); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f2c99a'; ctx.beginPath(); ctx.arc(0, -15, 8.5, 0, 7); ctx.fill();
    ctx.fillStyle = '#256b35'; // hood
    ctx.beginPath(); ctx.arc(0, -17, 11, Math.PI * 0.95, Math.PI * 2.05); ctx.quadraticCurveTo(0, -30, -11, -17); ctx.fill();
    ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = 4; // bow
    ctx.beginPath(); ctx.arc(16, -2, 19, -1.25, 1.25); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1.6;
    const bx = 16 + Math.cos(1.25) * 19, by = Math.sin(1.25) * 19;
    ctx.beginPath(); ctx.moveTo(bx, -by); ctx.lineTo(10, -2); ctx.lineTo(bx, by); ctx.stroke();
    ctx.strokeStyle = '#e8eef5'; ctx.lineWidth = 2.5; // arrow
    ctx.beginPath(); ctx.moveTo(6, -2); ctx.lineTo(30, -2); ctx.stroke();
    ctx.fillStyle = '#7ee787'; ctx.beginPath(); ctx.moveTo(30, -6); ctx.lineTo(36, -2); ctx.lineTo(30, 2); ctx.closePath(); ctx.fill();
  } else if (unit.cls === 'pyro') {
    body('#e85d26', '#7c2d12');
    ctx.beginPath(); ctx.moveTo(-14, 23); ctx.quadraticCurveTo(-10, -12, 0, -16); ctx.quadraticCurveTo(10, -12, 14, 23); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f2c99a'; ctx.beginPath(); ctx.arc(0, -16, 8.5, 0, 7); ctx.fill();
    ctx.fillStyle = '#431407'; // pointed hat
    ctx.beginPath(); ctx.moveTo(-13, -20); ctx.quadraticCurveTo(2, -44, 14, -38); ctx.quadraticCurveTo(6, -28, 13, -20); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffc857'; ctx.beginPath(); ctx.arc(14, -38, 4, 0, 7); ctx.fill();
    ctx.strokeStyle = '#6b3410'; ctx.lineWidth = 4.5; // staff
    ctx.beginPath(); ctx.moveTo(16, 22); ctx.lineTo(20, -22); ctx.stroke();
    const fl = 1 + Math.sin(time * 7 + unit.bobSeed) * 0.18;
    const fg = ctx.createRadialGradient(21, -28, 1, 21, -28, 15 * fl);
    fg.addColorStop(0, '#fff3c4'); fg.addColorStop(0.5, '#ff9a3c'); fg.addColorStop(1, 'rgba(255,90,40,0)');
    ctx.fillStyle = fg; ctx.beginPath(); ctx.arc(21, -28, 15 * fl, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffd166';
    ctx.beginPath(); ctx.moveTo(15, -20); ctx.quadraticCurveTo(21, -38 * fl, 27, -20); ctx.quadraticCurveTo(21, -14, 15, -20); ctx.fill();
  } else if (unit.cls === 'tide') {
    body('#1d9db4', '#0f4c5c');
    ctx.beginPath(); ctx.moveTo(-14, 23); ctx.quadraticCurveTo(-16, -8, 0, -15); ctx.quadraticCurveTo(16, -8, 14, 23);
    ctx.quadraticCurveTo(7, 17, 0, 23); ctx.quadraticCurveTo(-7, 17, -14, 23); ctx.fill();
    ctx.fillStyle = '#f2c99a'; ctx.beginPath(); ctx.arc(0, -16, 8.5, 0, 7); ctx.fill();
    ctx.strokeStyle = '#a5f3fc'; ctx.lineWidth = 4; // wave hair
    ctx.beginPath(); ctx.arc(0, -18, 10, Math.PI, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-10, -16); ctx.quadraticCurveTo(-16, -6, -11, 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(10, -16); ctx.quadraticCurveTo(16, -6, 11, 2); ctx.stroke();
    ctx.strokeStyle = '#d7dee8'; ctx.lineWidth = 3.5; // trident
    ctx.beginPath(); ctx.moveTo(18, 22); ctx.lineTo(18, -24); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(11, -16); ctx.lineTo(11, -27); ctx.moveTo(25, -16); ctx.lineTo(25, -27);
    ctx.moveTo(11, -16); ctx.quadraticCurveTo(18, -10, 25, -16); ctx.stroke();
    ctx.strokeStyle = 'rgba(165,243,252,0.8)'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(-12, 12); ctx.quadraticCurveTo(-4, 6, 4, 12); ctx.quadraticCurveTo(10, 16, 13, 12); ctx.stroke();
  } else if (unit.cls === 'husk') {
    // crab-husk: spiked dome shell, stalk eyes, two big claws, scuttling legs
    ctx.strokeStyle = '#7a6248'; ctx.lineWidth = 4.5;
    for (const dir of [-1, 1]) for (let i = 0; i < 3; i++) {
      ctx.beginPath(); ctx.moveTo(dir * 13, 10 + i * 4);
      ctx.lineTo(dir * (23 + i * 3), 14 + i * 4); ctx.lineTo(dir * (26 + i * 3), 23); ctx.stroke();
    }
    body('#d8c3a5', '#7a6248');
    ctx.beginPath(); ctx.arc(0, 12, 21, Math.PI, 0); ctx.quadraticCurveTo(21, 20, 12, 21);
    ctx.lineTo(-12, 21); ctx.quadraticCurveTo(-21, 20, -21, 12); ctx.fill();
    ctx.fillStyle = '#a68b6b';
    for (const [sx, sy] of [[-14, -2], [-6, -8], [3, -9], [12, -4], [-10, 6], [8, 5]]) {
      ctx.beginPath(); ctx.moveTo(sx - 4, sy + 5); ctx.lineTo(sx, sy - 6); ctx.lineTo(sx + 4, sy + 5); ctx.closePath(); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(90,70,50,0.65)'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(0, 13, 14, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
    for (const dir of [-1, 1]) { // claws
      ctx.fillStyle = '#b89a76';
      ctx.beginPath(); ctx.arc(dir * 24, -4, 9, 0, 7); ctx.fill();
      ctx.fillStyle = '#8a755a';
      ctx.beginPath(); ctx.moveTo(dir * 24, -13); ctx.lineTo(dir * 31, -19); ctx.lineTo(dir * 29, -8); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(dir * 27, -2); ctx.lineTo(dir * 34, -4); ctx.lineTo(dir * 28, 4); ctx.closePath(); ctx.fill();
    }
    ctx.strokeStyle = '#6e5c47'; ctx.lineWidth = 3; // eye stalks
    ctx.beginPath(); ctx.moveTo(-6, -6); ctx.lineTo(-9, -17); ctx.moveTo(6, -6); ctx.lineTo(9, -17); ctx.stroke();
    ctx.fillStyle = '#ff5d73';
    ctx.beginPath(); ctx.arc(-9, -18, 4, 0, 7); ctx.arc(9, -18, 4, 0, 7); ctx.fill();
    ctx.fillStyle = '#1f2937';
    ctx.beginPath(); ctx.arc(-9, -18, 1.8, 0, 7); ctx.arc(9, -18, 1.8, 0, 7); ctx.fill();
  } else if (unit.cls === 'spitter') {
    body('#9d6bff', '#4c2a85');
    ctx.beginPath(); ctx.moveTo(-10, 23); ctx.quadraticCurveTo(-18, 2, -6, -10); ctx.quadraticCurveTo(2, -20, 10, -12);
    ctx.quadraticCurveTo(16, 4, 10, 23); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#c4a6ff'; ctx.beginPath(); ctx.ellipse(2, -14, 10, 8, 0.4, 0, 7); ctx.fill(); // eel head
    ctx.fillStyle = '#2e1065'; ctx.beginPath(); ctx.arc(6, -16, 3, 0, 7); ctx.fill();
    ctx.fillStyle = '#a3e635'; // venom sac
    ctx.beginPath(); ctx.arc(-4, 2, 7 + Math.sin(time * 4) * 1.2, 0, 7); ctx.fill();
    ctx.strokeStyle = '#7c4dff'; ctx.lineWidth = 4; // fins
    ctx.beginPath(); ctx.moveTo(-12, 0); ctx.quadraticCurveTo(-24, -8, -20, 8); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(12, 2); ctx.quadraticCurveTo(24, -4, 20, 12); ctx.stroke();
  } else if (unit.cls === 'brute') {
    body('#8a4a3a', '#4a241c');
    ctx.beginPath(); ctx.moveTo(-19, 24); ctx.lineTo(-16, -12); ctx.quadraticCurveTo(0, -22, 16, -12); ctx.lineTo(19, 24); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#6e5c47'; ctx.fillRect(-19, -2, 38, 7); ctx.fillRect(-19, 10, 38, 6); // wreck planks
    ctx.fillStyle = '#c9b8a3'; ctx.beginPath(); ctx.arc(0, -18, 11, 0, 7); ctx.fill(); // skull-ish head
    ctx.fillStyle = '#1f2937'; ctx.beginPath(); ctx.arc(-4, -19, 2.8, 0, 7); ctx.arc(4, -19, 2.8, 0, 7); ctx.fill();
    ctx.strokeStyle = '#d7dee8'; ctx.lineWidth = 4; // anchor arm
    ctx.beginPath(); ctx.moveTo(18, -4); ctx.lineTo(28, 14); ctx.stroke();
    ctx.beginPath(); ctx.arc(28, 16, 8, 0.2, Math.PI - 0.2); ctx.stroke();
    ctx.strokeStyle = '#5b3a2a'; ctx.lineWidth = 7; // club arm
    ctx.beginPath(); ctx.moveTo(-17, -6); ctx.lineTo(-27, 10); ctx.stroke();
  } else if (unit.cls === 'wraith') {
    ctx.globalAlpha = 0.88;
    body('#cffafe', '#2b6b7a');
    ctx.beginPath(); ctx.moveTo(-13, 20); ctx.quadraticCurveTo(-15, -16, 0, -22); ctx.quadraticCurveTo(15, -16, 13, 20);
    ctx.quadraticCurveTo(7, 12, 2, 21); ctx.quadraticCurveTo(-3, 12, -8, 21); ctx.quadraticCurveTo(-11, 14, -13, 20); ctx.fill();
    ctx.fillStyle = '#164e63';
    ctx.beginPath(); ctx.ellipse(-5, -12, 3, 5, 0, 0, 7); ctx.ellipse(5, -12, 3, 5, 0, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.ellipse(0, -2, 3.4, 5, 0, 0, 7); ctx.fill();
    ctx.globalAlpha = 1;
    const lg = ctx.createRadialGradient(20, 2, 1, 20, 2, 17);
    lg.addColorStop(0, 'rgba(190,242,255,0.95)'); lg.addColorStop(1, 'rgba(103,232,249,0)');
    ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(20, 2, 17, 0, 7); ctx.fill(); // lantern
    ctx.strokeStyle = '#334155'; ctx.lineWidth = 2.5; ctx.strokeRect(15, -4, 10, 13);
  } else if (unit.cls === 'tyrant') {
    body('#7f1d2e', '#3d0a16');
    ctx.beginPath(); ctx.moveTo(-21, 25); ctx.quadraticCurveTo(-24, -14, 0, -20); ctx.quadraticCurveTo(24, -14, 21, 25);
    ctx.quadraticCurveTo(10, 17, 0, 25); ctx.quadraticCurveTo(-10, 17, -21, 25); ctx.fill();
    ctx.fillStyle = '#e7c9a9'; ctx.beginPath(); ctx.arc(0, -19, 11, 0, 7); ctx.fill();
    ctx.fillStyle = '#111827'; ctx.beginPath(); ctx.arc(-4, -20, 2.8, 0, 7); ctx.arc(4, -20, 2.8, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffc857'; // drowned crown
    ctx.beginPath(); ctx.moveTo(-12, -27); ctx.lineTo(-12, -38); ctx.lineTo(-5, -30); ctx.lineTo(0, -41);
    ctx.lineTo(5, -30); ctx.lineTo(12, -38); ctx.lineTo(12, -27); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#37c8d9'; ctx.beginPath(); ctx.arc(0, -31, 3, 0, 7); ctx.fill();
    ctx.strokeStyle = '#d7dee8'; ctx.lineWidth = 4; // great trident
    ctx.beginPath(); ctx.moveTo(24, 24); ctx.lineTo(24, -30); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(16, -20); ctx.lineTo(16, -34); ctx.moveTo(32, -20); ctx.lineTo(32, -34);
    ctx.moveTo(16, -20); ctx.quadraticCurveTo(24, -13, 32, -20); ctx.stroke();
    ctx.strokeStyle = 'rgba(55,200,217,0.75)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-16, 12); ctx.quadraticCurveTo(-6, 5, 4, 12); ctx.quadraticCurveTo(12, 17, 17, 11); ctx.stroke();
  }
  if (unit.flash > 0) {
    ctx.globalAlpha = Math.min(0.75, unit.flash);
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(0, -4, 24, 0, 7); ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

function drawUnits(ctx, state, time) {
  const sorted = state.units.filter(alive).slice().sort((a, b) => a.py - b.py);
  for (const unit of sorted) {
    const cx = BOARD.x + unit.px * BOARD.tile + BOARD.tile / 2;
    const cy = BOARD.y + unit.py * BOARD.tile + BOARD.tile / 2 + 4;
    const sel = unit.id === state.selectedId;
    const done = unit.side === 'warden' && unit.acted && state.phase === 'player';
    // side ring: gold wardens, rose foes — teams read at a glance
    ctx.strokeStyle = sel ? '#ffe9a8' : unit.side === 'warden' ? 'rgba(255,200,87,0.85)' : 'rgba(255,93,115,0.8)';
    ctx.lineWidth = sel ? 4 : 2.5;
    ctx.beginPath(); ctx.ellipse(cx, cy + 25, sel ? 27 + Math.sin(time * 5) * 2 : 24, 8, 0, 0, 7); ctx.stroke();
    if (done) ctx.globalAlpha = 0.55;
    drawUnitFigure(ctx, unit, cx, cy, 1, time);
    ctx.globalAlpha = 1;
    // name + HP bar
    const bw = 46, bx = cx - bw / 2, by = cy - 46;
    ctx.fillStyle = 'rgba(4,18,24,0.78)'; rr(ctx, bx - 2, by - 11, bw + 4, 24, 5); ctx.fill();
    text(ctx, unit.name, cx, by - 4, 10.5, unit.side === 'warden' ? '#ffe9a8' : '#fecdd3', 'center', 800);
    ctx.fillStyle = '#1f2937'; rr(ctx, bx, by + 3, bw, 6, 3); ctx.fill();
    const frac = Math.max(0, unit.hp / unit.maxHp);
    ctx.fillStyle = frac > 0.5 ? '#4ade80' : frac > 0.25 ? '#facc15' : '#f87171';
    if (frac > 0) { rr(ctx, bx, by + 3, bw * frac, 6, 3); ctx.fill(); }
    text(ctx, `${unit.hp}`, cx + bw / 2 + 11, by + 6, 10, '#eaf6f2', 'center', 800);
    const badges = [];
    if (unit.burn > 0) badges.push(['♨', '#ffb37a']);
    if (unit.poison > 0) badges.push(['☠', '#a3e635']);
    if (unit.rooted) badges.push(['⚓', '#a5f3fc']);
    if (done) badges.push(['✓', '#9fc4bd']);
    badges.forEach(([g, col], i) => text(ctx, g, cx - 22 + i * 15, cy + 34, 13, col, 'center', 900));
    // foe intent: red ! when it can reach a warden next turn
    if (unit.side === 'foe' && state.intent?.has(unit.id)) {
      ctx.fillStyle = '#f43f5e'; ctx.beginPath(); ctx.arc(cx + 25, cy - 34, 10, 0, 7); ctx.fill();
      text(ctx, '!', cx + 25, cy - 34, 14, '#fff', 'center', 900);
    }
  }
}

function drawTopBar(ctx, state, time) {
  ctx.fillStyle = 'rgba(6,22,31,0.96)'; ctx.fillRect(0, 0, VIEW.width, TOPBAR_H);
  ctx.fillStyle = PALETTE.gold; ctx.fillRect(0, TOPBAR_H - 2, VIEW.width, 2);
  text(ctx, 'EMBERGRID', 24, 22, 24, '#ffe9a8', 'left', 900);
  text(ctx, 'Wardens of the Drowned Coast', 24, 46, 12.5, PALETTE.dim, 'left', 600);
  text(ctx, `ROUND ${state.round}`, 268, 24, 17, PALETTE.ink, 'left', 900);
  const phaseTxt = state.phase === 'player' ? '▶ WARDEN TURN' : state.phase === 'enemy' ? '▶ DROWNED TURN' : '…';
  text(ctx, phaseTxt, 268, 47, 13, state.phase === 'player' ? '#7ee787' : '#ff8fa3', 'left', 800);
  // turn order chips, fastest first
  text(ctx, 'TURN ORDER', 430, 14, 10.5, PALETTE.dim, 'left', 800);
  const order = state.units.filter(alive).slice().sort((a, b) => classOf(b).speed - classOf(a).speed || a.id - b.id);
  order.forEach((u, i) => {
    const x = 430 + i * 52, y = 24;
    const active = u.id === state.selectedId || u.id === state.actingId;
    ctx.fillStyle = active ? 'rgba(255,200,87,0.28)' : 'rgba(20,48,60,0.9)';
    rr(ctx, x, y, 46, 34, 8); ctx.fill();
    ctx.strokeStyle = u.side === 'warden' ? PALETTE.gold : PALETTE.foe; ctx.lineWidth = active ? 3 : 1.6;
    rr(ctx, x, y, 46, 34, 8); ctx.stroke();
    drawUnitFigure(ctx, { ...u, flash: 0 }, x + 14, y + 19, 0.42, time);
    text(ctx, `${classOf(u).speed}`, x + 35, y + 12, 12, PALETTE.ink, 'center', 900);
    text(ctx, `${u.hp}♥`, x + 34, y + 26, 10, u.hp / u.maxHp > 0.35 ? '#9fc4bd' : '#f87171', 'center', 800);
    if (u.side === 'warden' && u.acted) text(ctx, '✓', x + 41, y + 5, 12, '#7ee787', 'center', 900);
  });
  text(ctx, `Score ${state.score} · Kills ${state.kills} · Map ${state.mapIndex + 1}/3`, VIEW.width - 24, 20, 14, PALETTE.ink, 'right', 800);
  text(ctx, state.muted ? 'M sound off' : 'M sound on', VIEW.width - 24, 44, 12, PALETTE.dim, 'right', 600);
}

function drawPanel(ctx, state) {
  const x = PANEL.x, w = PANEL.width;
  ctx.fillStyle = PALETTE.panel; rr(ctx, x, TOPBAR_H + 12, w, VIEW.height - TOPBAR_H - 24, 14); ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge; ctx.lineWidth = 1.5; rr(ctx, x, TOPBAR_H + 12, w, VIEW.height - TOPBAR_H - 24, 14); ctx.stroke();
  const px = x + 16, pw = w - 32;
  text(ctx, state.mapName, px, TOPBAR_H + 36, 19, '#ffe9a8', 'left', 900);
  wrap(ctx, '🎯 ' + state.objective, px, TOPBAR_H + 60, pw, 13.5, PALETTE.ink, 18);

  const sel = state.units.find((u) => u.id === state.selectedId && alive(u));
  const hoverUnit = state.hover ? unitAt(state, state.hover.col, state.hover.row) : null;
  const focus = hoverUnit || sel;
  let yy = TOPBAR_H + 104;
  if (focus) {
    const c = classOf(focus);
    ctx.fillStyle = 'rgba(18,44,56,0.9)'; rr(ctx, px, yy, pw, 100, 10); ctx.fill();
    ctx.strokeStyle = c.color; ctx.lineWidth = 2; rr(ctx, px, yy, pw, 100, 10); ctx.stroke();
    drawUnitFigure(ctx, { ...focus, flash: 0 }, px + 34, yy + 52, 0.95, state.time);
    text(ctx, `${focus.name} — ${c.name}`, px + 66, yy + 18, 16, PALETTE.ink, 'left', 900);
    text(ctx, `HP ${focus.hp}/${focus.maxHp}   Move ${c.move}   ATK ${c.atk}   DEF ${c.def}   Range ${c.range[0]}–${c.range[1]}`, px + 66, yy + 40, 13, PALETTE.dim, 'left', 700);
    const status = [focus.burn ? '♨ Burning' : '', focus.poison ? '☠ Poisoned' : '', focus.rooted ? '⚓ Rooted' : '',
      focus.cooldown ? `✦ ready in ${focus.cooldown}` : ''].filter(Boolean).join('  ');
    if (status) text(ctx, status, px + 66, yy + 59, 12.5, '#ffb37a', 'left', 700);
    wrap(ctx, c.blurb, px + 66, yy + 78, pw - 74, 12, '#c7e3dc', 15);
    yy += 108;
  }

  // forecast / terrain box — the decision panel
  ctx.fillStyle = 'rgba(12,34,44,0.92)'; rr(ctx, px, yy, pw, 86, 10); ctx.fill();
  ctx.strokeStyle = 'rgba(255,200,87,0.45)'; ctx.lineWidth = 1.5; rr(ctx, px, yy, pw, 86, 10); ctx.stroke();
  const target = state.forecastTarget;
  if (sel && state.mode === 'ability' && sel.cls === 'pyro' && state.hover) {
    const inside = state.units.filter((u) => u.side === 'foe' && alive(u)
      && Math.abs(u.col - state.hover.col) <= 1 && Math.abs(u.row - state.hover.row) <= 1);
    text(ctx, '🔥 EMBER NOVA FORECAST', px + 12, yy + 17, 14.5, '#ffb37a', 'left', 900);
    text(ctx, `7 dmg × ${inside.length} foe${inside.length === 1 ? '' : 's'}`, px + 12, yy + 42, 24, '#fff', 'left', 900);
    text(ctx, 'no miss · +Burning', px + 210, yy + 42, 15, '#7ee787', 'left', 800);
    wrap(ctx, inside.length ? `Catches ${inside.map((u) => u.name).join(', ')} in the 3×3 blast.`
      : 'No foe inside the blast — move the cursor over a cluster.', px + 12, yy + 66, pw - 24, 12.5, '#c7e3dc', 15);
  } else if (sel && target && alive(target)) {
    const f = forecast(state, sel, target, state.forecastOpts || {});
    text(ctx, `⚔ FORECAST  ${sel.name} → ${target.name}`, px + 12, yy + 17, 14.5, '#ffe9a8', 'left', 900);
    text(ctx, `${f.dmg} dmg`, px + 12, yy + 42, 24, '#fff', 'left', 900);
    text(ctx, `${f.hit}% hit`, px + 118, yy + 42, 24, f.hit >= 75 ? '#7ee787' : f.hit >= 55 ? '#facc15' : '#f87171', 'left', 900);
    text(ctx, `crit ${f.crit}% ×${f.critDmg}`, px + 232, yy + 42, 14, PALETTE.dim, 'left', 700);
    if (f.lethal) text(ctx, '☠ LETHAL', px + pw - 12, yy + 18, 14, '#f87171', 'right', 900);
    wrap(ctx, f.reasons.length ? f.reasons.join(' · ') : 'clean shot — no terrain modifiers', px + 12, yy + 66, pw - 24, 12.5, '#c7e3dc', 15);
  } else if (state.hover) {
    const t = terrainAt(state, state.hover.col, state.hover.row);
    text(ctx, `⛰ ${t.name}`, px + 12, yy + 18, 15, '#ffe9a8', 'left', 900);
    wrap(ctx, t.blurb, px + 12, yy + 42, pw - 24, 13, '#c7e3dc', 17);
    if (sel && state.phase === 'player') {
      const hint = state.mode === 'move' ? 'Cyan = move range. Click a tile, then strike.'
        : state.mode === 'attack' ? 'Red corners = strike range. Hover a foe, click to strike.'
        : 'Ability targeting — hover to preview, click to unleash.';
      wrap(ctx, hint, px + 12, yy + 72, pw - 24, 12, PALETTE.dim, 15);
    }
  }
  yy += 94;

  if (sel && sel.side === 'warden') {
    const ab = classOf(sel).ability;
    text(ctx, `✦ ${ab.name}${sel.cooldown ? ` (cooldown ${sel.cooldown})` : ''}`, px, yy + 2, 14, '#a5f3fc', 'left', 900);
    const short = { knight: '6–8 dmg + shove 1 tile. Into water or a vent, ideally.',
      archer: 'Normal damage + roots the foe (no move next turn).',
      pyro: '3×3 blast at range 3: 7 dmg to every foe inside + Burning.',
      tide: 'Heal an ally in range 3 for 12 HP, wash away Burn/venom.' }[sel.cls] || ab.blurb;
    wrap(ctx, short, px, yy + 20, pw, 12.5, PALETTE.dim, 15);
  }

  for (const b of panelButtons(state)) {
    const activeBtn = (b.action === state.mode) || (b.action === 'endturn' && state.phase === 'player');
    const disabled = b.action === 'ability' && sel && sel.cooldown > 0;
    ctx.fillStyle = b.action === 'endturn' ? (state.phase === 'player' ? '#b45309' : '#374151')
      : activeBtn ? 'rgba(55,200,217,0.35)' : 'rgba(24,56,70,0.95)';
    rr(ctx, b.x, b.y, b.w, b.h, 10); ctx.fill();
    ctx.strokeStyle = activeBtn ? '#a5f3fc' : 'rgba(120,220,205,0.4)'; ctx.lineWidth = 1.6;
    rr(ctx, b.x, b.y, b.w, b.h, 10); ctx.stroke();
    text(ctx, b.label, b.x + b.w / 2, b.y + b.h / 2, b.action === 'endturn' ? 19 : 15,
      disabled ? '#6b7f88' : '#fff', 'center', 900);
    text(ctx, b.hint, b.x + b.w - 10, b.y + 11, 10, 'rgba(255,255,255,0.55)', 'right', 700);
  }

  // combat log
  const logY = 504;
  text(ctx, 'BATTLE LOG', px, logY, 11, PALETTE.dim, 'left', 800);
  state.log.slice(-5).forEach((line, i, arr) => {
    ctx.font = '600 12.5px "Segoe UI", system-ui, sans-serif';
    let shown = line;
    while (ctx.measureText(shown).width > pw && shown.length > 8) shown = shown.slice(0, -2);
    if (shown !== line) shown = shown.trimEnd() + '…';
    text(ctx, shown, px, logY + 22 + i * 20, 12.5, i === arr.length - 1 ? PALETTE.ink : '#8fb5ad', 'left', 600);
  });
  text(ctx, 'Click select/move/strike · Tab next warden · WASD cursor', px, 622, 11.5, PALETTE.dim, 'left', 600);
}

function drawFx(ctx, state) {
  for (const p of state.particles) {
    ctx.globalAlpha = Math.max(0, 1 - p.t / p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const pr of state.projectiles) {
    const x = pr.x + (pr.tx - pr.x) * pr.t, y = pr.y + (pr.ty - pr.y) * pr.t - Math.sin(pr.t * Math.PI) * 46;
    ctx.fillStyle = pr.color; ctx.beginPath(); ctx.arc(x, y, pr.r, 0, 7); ctx.fill();
    ctx.strokeStyle = pr.color; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(x, y);
    ctx.lineTo(x - (pr.tx - pr.x) * 0.09, y - (pr.ty - pr.y) * 0.09 + 8); ctx.stroke();
  }
  for (const f of state.floaters) {
    ctx.globalAlpha = Math.max(0, 1 - f.t / f.life);
    text(ctx, f.text, f.x, f.y - f.t * 44, f.size, f.color, 'center', 900);
  }
  ctx.globalAlpha = 1;
}

function drawBanner(ctx, state) {
  if (!state.banner) return;
  const a = Math.min(1, state.banner.t * 3, Math.max(0, (state.banner.life - state.banner.t) * 2));
  ctx.globalAlpha = a;
  ctx.fillStyle = 'rgba(4,16,22,0.72)'; ctx.fillRect(0, 268, BOARD.x + BOARD.cols * BOARD.tile + 24, 128);
  ctx.fillStyle = PALETTE.gold; ctx.fillRect(0, 268, BOARD.x + BOARD.cols * BOARD.tile + 24, 3);
  ctx.fillRect(0, 393, BOARD.x + BOARD.cols * BOARD.tile + 24, 3);
  text(ctx, state.banner.title, 432, 318, 42, '#ffe9a8', 'center', 900);
  text(ctx, state.banner.sub, 432, 358, 17, PALETTE.ink, 'center', 600);
  ctx.globalAlpha = 1;
}

function drawScreenOverlay(ctx, state) {
  if (state.screen === 'play') return;
  ctx.fillStyle = 'rgba(3,12,18,0.78)'; ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const cx = VIEW.width / 2;
  if (state.screen === 'title') {
    text(ctx, '🔥 EMBERGRID 🔥', cx, 170, 76, '#ffe9a8', 'center', 900);
    text(ctx, 'WARDENS OF THE DROWNED COAST', cx, 228, 26, PALETTE.tide, 'center', 900);
    wrap(ctx, 'The tide drowned the harbour and something wearing its crown now rules the coast. Command four wardens — Ember Knight, Gull Archer, Cinder Pyromancer and Tidecaller — across three hand-built maps. High rock extends your bow, reeds hide you, tidewater exposes you, ember vents burn whoever ends a turn on them, and a good shove is worth a sword-stroke.',
      cx - 430, 286, 860, 17, PALETTE.ink, 24);
    const lines = [
      '🖱 Click a warden → cyan tiles are its move range → red corners are its strike range',
      '⚔ Hover any foe for a damage forecast: damage, hit %, and why terrain changed them',
      '✦ Every warden has an ability that combines: pin, shove, burn, mend (keys 1 / 2 / 3)',
      '⌨ Tab next warden · WASD + Enter keyboard cursor · Space end turn · U undo move · M mute',
      '☠ Clear each map to advance. Slay the Tide Tyrant on map III to win the coast.',
    ];
    lines.forEach((l, i) => text(ctx, l, cx, 420 + i * 32, 17, '#c7e3dc', 'center', 600));
    ctx.fillStyle = '#b45309'; rr(ctx, cx - 190, 592, 380, 58, 14); ctx.fill();
    ctx.strokeStyle = '#ffc857'; ctx.lineWidth = 2.5; rr(ctx, cx - 190, 592, 380, 58, 14); ctx.stroke();
    text(ctx, '▶  BEGIN THE CAMPAIGN  (Enter)', cx, 621, 21, '#fff', 'center', 900);
  } else if (state.screen === 'mapclear') {
    text(ctx, '🏆 MAP CLEARED!', cx, 250, 58, '#ffe9a8', 'center', 900);
    text(ctx, state.banner?.sub || '', cx, 318, 20, PALETTE.ink, 'center', 700);
    text(ctx, `Score ${state.score} · Kills ${state.kills} · Wardens mend half their wounds`, cx, 362, 18, PALETTE.dim, 'center', 600);
    ctx.fillStyle = '#b45309'; rr(ctx, cx - 210, 420, 420, 58, 14); ctx.fill();
    text(ctx, '▶  NEXT MAP  (Enter)', cx, 449, 22, '#fff', 'center', 900);
  } else if (state.screen === 'victory') {
    text(ctx, '👑 THE COAST IS OURS!', cx, 220, 64, '#ffe9a8', 'center', 900);
    text(ctx, 'The Tide Tyrant sinks beneath its own harbour bell. The braziers burn on.', cx, 286, 20, PALETTE.ink, 'center', 700);
    const wardens = state.units.filter((u) => u.side === 'warden');
    wardens.forEach((u, i) => {
      const x = cx - 270 + i * 180;
      drawUnitFigure(ctx, { ...u, flash: 0 }, x, 400, 1.5, state.time);
      text(ctx, `${u.name}`, x, 462, 18, '#ffe9a8', 'center', 900);
      text(ctx, alive(u) ? `${u.hp} HP standing` : 'fell, but remembered', x, 488, 14, PALETTE.dim, 'center', 600);
    });
    text(ctx, `Final score ${state.score} · ${state.kills} foes defeated · ${state.totalRounds} rounds`, cx, 540, 21, '#7ee787', 'center', 900);
    ctx.fillStyle = '#b45309'; rr(ctx, cx - 190, 584, 380, 56, 14); ctx.fill();
    text(ctx, '↻  PLAY AGAIN  (Enter)', cx, 612, 21, '#fff', 'center', 900);
  } else if (state.screen === 'defeat') {
    text(ctx, '🌊 THE TIDE TAKES ALL', cx, 250, 58, '#ff8fa3', 'center', 900);
    text(ctx, 'Every warden has fallen. The braziers gutter… and wait for the next tide.', cx, 318, 19, PALETTE.ink, 'center', 700);
    text(ctx, `Score ${state.score} · Kills ${state.kills} · Reached map ${state.mapIndex + 1} of 3`, cx, 364, 18, PALETTE.dim, 'center', 600);
    ctx.fillStyle = '#b45309'; rr(ctx, cx - 190, 420, 380, 58, 14); ctx.fill();
    text(ctx, '↻  TRY AGAIN  (Enter)', cx, 449, 22, '#fff', 'center', 900);
  }
}

export function drawGame(ctx, state) {
  const time = state.time;
  ctx.save();
  if (state.shake > 0) {
    ctx.translate((Math.random() - 0.5) * state.shake * 14, (Math.random() - 0.5) * state.shake * 14);
  }
  // sea backdrop with drifting ember motes
  const bg = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  bg.addColorStop(0, '#0a2536'); bg.addColorStop(0.6, '#071a26'); bg.addColorStop(1, '#05121c');
  ctx.fillStyle = bg; ctx.fillRect(-20, -20, VIEW.width + 40, VIEW.height + 40);
  for (let i = 0; i < 42; i++) {
    const mx = (hash2(i, 7) * VIEW.width + time * (6 + hash2(i, 3) * 12)) % VIEW.width;
    const my = (hash2(i, 11) * VIEW.height + Math.sin(time + i) * 8 + VIEW.height) % VIEW.height;
    ctx.fillStyle = i % 3 ? 'rgba(255,170,90,0.35)' : 'rgba(140,230,240,0.3)';
    ctx.beginPath(); ctx.arc(mx, my, 1.6, 0, 7); ctx.fill();
  }
  // board frame
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  rr(ctx, BOARD.x - 8, BOARD.y - 8, BOARD.cols * BOARD.tile + 16, BOARD.rows * BOARD.tile + 16, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(255,200,87,0.5)'; ctx.lineWidth = 2;
  rr(ctx, BOARD.x - 8, BOARD.y - 8, BOARD.cols * BOARD.tile + 16, BOARD.rows * BOARD.tile + 16, 14); ctx.stroke();
  for (let row = 0; row < BOARD.rows; row++) for (let col = 0; col < BOARD.cols; col++) drawTile(ctx, state, col, row, time);
  drawOverlays(ctx, state, time);
  drawUnits(ctx, state, time);
  drawFx(ctx, state);
  drawTopBar(ctx, state, time);
  drawPanel(ctx, state);
  drawBanner(ctx, state);
  ctx.restore();
  drawScreenOverlay(ctx, state);
  // vignette
  const vg = ctx.createRadialGradient(VIEW.width / 2, VIEW.height / 2, 420, VIEW.width / 2, VIEW.height / 2, 860);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.38)');
  ctx.fillStyle = vg; ctx.fillRect(0, 0, VIEW.width, VIEW.height);
}
export { CLASSES, manhattan, key, TERRAIN };
