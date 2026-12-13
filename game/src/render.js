// The Ninth Tide — renderer. Built for screenshot legibility first: huge
// high-contrast unit tokens with class icons and HP bars, thick move/attack
// highlights, a big tide gauge, a forecast panel, and a board that fills
// the frame. Everything is drawn with canvas paths; no image assets.
import { COLS, ROWS, TERRAIN, MISSIONS, TIDE_PERIOD } from './data.js';
import { terrainAt, unitAt, activeUnit, reachableTiles, rangeTiles, forecast, turnOrder, dist } from './engine.js';

export const TILE = 72;
export const BX = 16, BY = 78;                 // board origin
export const PX = 896, PW = 368;               // side panel
export const tileCenter = (x, y) => [BX + x * TILE + TILE / 2, BY + y * TILE + TILE / 2];

function hash(x, y, n) { let h = (x * 374761393 + y * 668265263 + n * 2246822519) >>> 0; h = (h ^ (h >> 13)) >>> 0; return (h % 1000) / 1000; }

function rr(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}

function text(c, s, x, y, size, color, align = 'left', weight = 'bold') {
  c.font = weight + ' ' + size + 'px "Trebuchet MS", Verdana, sans-serif';
  c.textAlign = align; c.textBaseline = 'middle';
  c.fillStyle = color; c.fillText(s, x, y);
}

export function drawGame(c, st, ui, time) {
  c.save();
  if (st.shake > 0) { c.translate((Math.sin(time * 90) * st.shake) / 2, (Math.cos(time * 110) * st.shake) / 2); }
  drawBackdrop(c, time);
  drawTopBar(c, st, time);
  drawBoard(c, st, ui, time);
  drawPanel(c, st, ui, time);
  drawLegendBar(c, st);
  drawFloaters(c, st);
  if (st.banner) drawBanner(c, st);
  if (ui.screen === 'title') drawTitle(c, st, ui, time);
  if (st.phase === 'won' || st.phase === 'lost') drawEndScreen(c, st, ui, time);
  c.restore();
}

function drawBackdrop(c, time) {
  const g = c.createLinearGradient(0, 0, 0, 720);
  g.addColorStop(0, '#07304a'); g.addColorStop(0.6, '#052338'); g.addColorStop(1, '#031826');
  c.fillStyle = g; c.fillRect(0, 0, 1280, 720);
  c.strokeStyle = 'rgba(80,200,255,0.10)'; c.lineWidth = 2;
  for (let i = 0; i < 7; i++) {
    c.beginPath();
    for (let x = 0; x <= 1280; x += 32) {
      const y = 30 + i * 105 + Math.sin(x / 140 + time * 0.7 + i) * 9;
      x === 0 ? c.moveTo(x, y) : c.lineTo(x, y);
    }
    c.stroke();
  }
}

function drawTopBar(c, st, time) {
  c.fillStyle = 'rgba(3,24,38,0.92)'; rr(c, 8, 6, 1264, 64, 12); c.fill();
  c.strokeStyle = '#1d7ea8'; c.lineWidth = 2; rr(c, 8, 6, 1264, 64, 12); c.stroke();
  text(c, '🌊 THE NINTH TIDE', 24, 30, 27, '#aef3ff');
  text(c, st.mission.name + '  •  Round ' + st.round, 24, 55, 15, '#ffd166');
  // Turn order chips: active first, then the queue.
  const order = turnOrder(st);
  const active = activeUnit(st);
  const seq = active ? [active, ...order.filter(u => u.id !== active.id)] : order;
  text(c, 'TURN ORDER ▸', 330, 24, 13, '#8fd8f2');
  seq.slice(0, 12).forEach((u, i) => {
    const x = 332 + i * 44, y = 50;
    c.beginPath(); c.arc(x, y, i === 0 ? 18 : 15, 0, Math.PI * 2);
    c.fillStyle = u.color; c.fill();
    c.lineWidth = i === 0 ? 4 : 2.5;
    c.strokeStyle = u.side === 'hero' ? '#ffffff' : '#ff5964'; c.stroke();
    text(c, u.icon, x, y + 1, i === 0 ? 19 : 16, '#06222e', 'center');
    if (i === 0) text(c, '▼', x, y - 24, 13, '#ffe66d', 'center');
  });
  drawTideGauge(c, st, time);
}

// The tide gauge: three big pips + a wave bar that fills as the flood nears.
function drawTideGauge(c, st, time) {
  const x = 902, y = 12, w = 362;
  const danger = st.tideIn <= 1;
  c.fillStyle = danger ? '#5c1030' : '#06384f'; rr(c, x, y, w, 52, 10); c.fill();
  c.strokeStyle = danger ? '#ff5964' : '#19c2e6'; c.lineWidth = danger ? 3.5 : 2; rr(c, x, y, w, 52, 10); c.stroke();
  const label = danger ? '⚠ TIDE FLOODS THIS ROUND END!' : '🌊 TIDE FLOOD IN ' + st.tideIn + ' ROUNDS';
  text(c, label, x + 14, y + 17, 18, danger ? '#ffd6da' : '#aef3ff');
  const filled = TIDE_PERIOD - st.tideIn + 1;
  for (let i = 0; i < TIDE_PERIOD; i++) {
    const px = x + 16 + i * 42, py = y + 38;
    c.beginPath(); c.arc(px, py, 9, 0, Math.PI * 2);
    c.fillStyle = i < filled ? (danger ? '#ff5964' : '#19c2e6') : 'rgba(255,255,255,0.18)'; c.fill();
    c.strokeStyle = '#dff7ff'; c.lineWidth = 1.5; c.stroke();
  }
  // Wave bar
  const bx = x + 150, bw = w - 166;
  c.fillStyle = 'rgba(255,255,255,0.15)'; rr(c, bx, y + 30, bw, 16, 8); c.fill();
  const frac = filled / TIDE_PERIOD;
  c.save(); rr(c, bx, y + 30, bw * frac, 16, 8); c.clip();
  c.fillStyle = danger ? '#ff5964' : '#19c2e6'; c.fillRect(bx, y + 30, bw * frac, 16);
  c.strokeStyle = 'rgba(255,255,255,0.75)'; c.lineWidth = 2; c.beginPath();
  for (let wx = bx; wx <= bx + bw * frac; wx += 8) {
    const wy = y + 38 + Math.sin(wx / 14 + time * 6) * 3.5;
    wx === bx ? c.moveTo(wx, wy) : c.lineTo(wx, wy);
  }
  c.stroke(); c.restore();
}

function drawBoard(c, st, ui, time) {
  const active = activeUnit(st);
  const heroTurn = active && active.side === 'hero' && st.phase === 'play' && ui.screen === 'play';
  const reach = heroTurn && !active.acted ? reachableTiles(st, active) : new Map();
  const ability = heroTurn && st.selectedAbility !== null ? active.abilities[st.selectedAbility] : null;
  const atkRange = heroTurn && !active.acted
    ? rangeTiles(st, active, ability ? ability.range : active.range) : [];
  const atkSet = new Set(atkRange.map(([x, y]) => x + ',' + y));

  // Board frame + water moat
  c.fillStyle = '#0a4d6e'; rr(c, BX - 8, BY - 8, COLS * TILE + 16, ROWS * TILE + 16, 14); c.fill();
  c.strokeStyle = '#19c2e6'; c.lineWidth = 3; rr(c, BX - 8, BY - 8, COLS * TILE + 16, ROWS * TILE + 16, 14); c.stroke();

  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    drawTile(c, st, x, y, time);
  }
  // Flood forecast: striped warning on every low tile, always visible.
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    if (!terrainAt(st, x, y).low) continue;
    const px = BX + x * TILE, py = BY + y * TILE;
    c.save(); c.beginPath(); c.rect(px + 2, py + 2, TILE - 4, TILE - 4); c.clip();
    c.strokeStyle = st.tideIn <= 1 ? 'rgba(255,60,80,0.85)' : 'rgba(20,140,200,0.55)';
    c.lineWidth = 5;
    for (let i = -2; i < 6; i++) {
      c.beginPath();
      c.moveTo(px + i * 22, py + TILE); c.lineTo(px + i * 22 + TILE * 0.55, py); c.stroke();
    }
    c.restore();
    text(c, '≈', px + 13, py + 14, 22, st.tideIn <= 1 ? '#ff2038' : '#0a6d8a', 'center');
  }
  // Move highlights: thick blue frame + translucent fill + cost dot.
  for (const k of reach.keys()) {
    const [x, y] = k.split(',').map(Number);
    const px = BX + x * TILE, py = BY + y * TILE;
    c.fillStyle = 'rgba(30,160,255,0.38)'; rr(c, px + 3, py + 3, TILE - 6, TILE - 6, 9); c.fill();
    c.strokeStyle = '#57c8ff'; c.lineWidth = 4; rr(c, px + 3, py + 3, TILE - 6, TILE - 6, 9); c.stroke();
    c.beginPath(); c.arc(px + TILE / 2, py + TILE / 2, 5, 0, Math.PI * 2);
    c.fillStyle = 'rgba(255,255,255,0.85)'; c.fill();
  }
  // Attack / ability range: thick red (or violet) frames, strongest on foes.
  for (const [x, y] of atkRange) {
    const px = BX + x * TILE, py = BY + y * TILE;
    const foe = unitAt(st, x, y);
    const isTarget = foe && foe.side !== active.side;
    const col = ability ? '#c77dff' : '#ff5964';
    if (isTarget || ability) {
      c.fillStyle = ability ? 'rgba(160,80,255,0.30)' : 'rgba(255,50,70,0.32)';
      rr(c, px + 3, py + 3, TILE - 6, TILE - 6, 9); c.fill();
      c.strokeStyle = col; c.lineWidth = isTarget ? 5 : 3.5;
      rr(c, px + 3, py + 3, TILE - 6, TILE - 6, 9); c.stroke();
      if (isTarget) drawCrosshair(c, px + TILE / 2, py + TILE / 2, 30, col);
    } else if (!reach.has(x + ',' + y)) {
      c.strokeStyle = 'rgba(255,89,100,0.55)'; c.lineWidth = 2.5;
      c.setLineDash([7, 6]); rr(c, px + 5, py + 5, TILE - 10, TILE - 10, 8); c.stroke(); c.setLineDash([]);
    }
  }
  // Hover / keyboard cursor
  const cur = ui.hoverTile || st.cursor;
  if (cur && ui.screen === 'play') {
    const px = BX + cur.x * TILE, py = BY + cur.y * TILE;
    c.strokeStyle = '#ffe66d'; c.lineWidth = 4; rr(c, px + 1.5, py + 1.5, TILE - 3, TILE - 3, 10); c.stroke();
  }
  // Forecast arrow from active hero to hovered foe.
  if (heroTurn && ui.hoverTile) {
    const foe = unitAt(st, ui.hoverTile.x, ui.hoverTile.y);
    if (foe && foe.side !== active.side && atkSet.has(foe.x + ',' + foe.y)) {
      const [ax, ay] = tileCenter(active.x, active.y);
      const [fx, fy] = tileCenter(foe.x, foe.y);
      c.strokeStyle = '#ffe66d'; c.lineWidth = 5; c.setLineDash([12, 8]);
      c.beginPath(); c.moveTo(ax, ay); c.lineTo(fx, fy); c.stroke(); c.setLineDash([]);
      const ang = Math.atan2(fy - ay, fx - ax);
      c.fillStyle = '#ffe66d'; c.beginPath();
      c.moveTo(fx, fy);
      c.lineTo(fx - Math.cos(ang - 0.45) * 22, fy - Math.sin(ang - 0.45) * 22);
      c.lineTo(fx - Math.cos(ang + 0.45) * 22, fy - Math.sin(ang + 0.45) * 22);
      c.closePath(); c.fill();
    }
  }
  // Units, back row first.
  const units = st.units.filter(u => u.alive).slice().sort((a, b) => a.y - b.y);
  for (const u of units) drawUnit(c, st, u, time, active && u.id === active.id);
  // Particles
  for (const p of st.particles) {
    const [px, py] = [BX + p.x * TILE, BY + p.y * TILE];
    c.globalAlpha = Math.max(0, 1 - p.life / p.max);
    c.beginPath(); c.arc(px, py, p.r, 0, Math.PI * 2); c.fillStyle = p.color; c.fill();
  }
  c.globalAlpha = 1;
}

function drawCrosshair(c, x, y, r, col) {
  c.strokeStyle = col; c.lineWidth = 3.5;
  for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    c.beginPath();
    c.moveTo(x + dx * r, y + dy * (r - 13)); c.lineTo(x + dx * r, y + dy * r); c.lineTo(x + dx * (r - 13), y + dy * r);
    c.stroke();
  }
}

function drawTile(c, st, x, y, time) {
  const t = terrainAt(st, x, y);
  const px = BX + x * TILE, py = BY + y * TILE;
  c.fillStyle = t.color; c.fillRect(px, py, TILE, TILE);
  // Checker shading + speckles keep every tile textured, never flat.
  if ((x + y) % 2 === 0) { c.fillStyle = 'rgba(255,255,255,0.10)'; c.fillRect(px, py, TILE, TILE); }
  else { c.fillStyle = 'rgba(0,0,0,0.07)'; c.fillRect(px, py, TILE, TILE); }
  for (let i = 0; i < 5; i++) {
    const sx = px + 8 + hash(x, y, i) * (TILE - 16);
    const sy = py + 8 + hash(y, x, i + 9) * (TILE - 16);
    c.fillStyle = 'rgba(0,0,0,0.13)';
    c.beginPath(); c.arc(sx, sy, 2.2, 0, Math.PI * 2); c.fill();
  }
  const code = st.map[y][x];
  if (code === '~') {
    c.strokeStyle = 'rgba(255,255,255,0.65)'; c.lineWidth = 3;
    for (let i = 0; i < 2; i++) {
      c.beginPath();
      const wy = py + 22 + i * 28;
      for (let wx = 6; wx <= TILE - 6; wx += 8) {
        const yy = wy + Math.sin(wx / 11 + time * 3 + x + y) * 3;
        wx === 6 ? c.moveTo(px + wx, yy) : c.lineTo(px + wx, yy);
      }
      c.stroke();
    }
  } else if (code === 'g') {
    c.strokeStyle = '#2f7a3e'; c.lineWidth = 4; c.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      const gx = px + 10 + hash(x, y, i + 20) * (TILE - 20);
      const gy = py + TILE - 8 - hash(y, x, i + 30) * 14;
      c.beginPath(); c.moveTo(gx, gy);
      c.quadraticCurveTo(gx + 4, gy - 16, gx + (hash(x, i, y) - 0.5) * 14, gy - 26 - hash(i, x, y) * 12);
      c.stroke();
    }
    c.lineCap = 'butt';
  } else if (code === 'r' || code === 'h' || code === '#') {
    const spikes = code === '#' ? 5 : 4;
    for (let i = 0; i < spikes; i++) {
      const cx = px + 14 + hash(x, y, i + 40) * (TILE - 28);
      const base = py + TILE - 8, hgt = 22 + hash(y, x, i + 50) * 30;
      c.fillStyle = t.edge;
      c.beginPath(); c.moveTo(cx - 11, base); c.lineTo(cx, base - hgt); c.lineTo(cx + 11, base); c.closePath(); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.35)';
      c.beginPath(); c.arc(cx, base - hgt, 4, 0, Math.PI * 2); c.fill();
    }
    if (code === 'h') text(c, '▲', px + TILE - 13, py + 14, 17, '#7a4a12', 'center');
  }
  c.strokeStyle = 'rgba(4,40,60,0.35)'; c.lineWidth = 1.5;
  c.strokeRect(px + 0.75, py + 0.75, TILE - 1.5, TILE - 1.5);
}

// One big token: silhouette body, class icon, HP bar + numbers, status chips.
function drawUnit(c, st, u, time, isActive) {
  const [cx, cy0] = tileCenter(u.x, u.y);
  const bob = Math.sin(time * 3.2 + u.id * 1.7) * 2.5;
  const cy = cy0 - 4 + bob;
  const R = u.shape === 'boss' ? 34 : 29;
  // Shadow + side ring
  c.fillStyle = 'rgba(0,0,0,0.35)';
  c.beginPath(); c.ellipse(cx, cy0 + 26, 27, 9, 0, 0, Math.PI * 2); c.fill();
  c.beginPath(); c.arc(cx, cy, R + 4, 0, Math.PI * 2);
  c.fillStyle = u.side === 'hero' ? '#eafcff' : '#3d0a12'; c.fill();
  // Body silhouette per class shape
  c.fillStyle = u.flash > 0 ? '#ffffff' : u.color;
  c.strokeStyle = u.dark; c.lineWidth = 3.5;
  c.beginPath();
  if (u.shape === 'shield' || u.shape === 'urchin' || u.shape === 'boss') {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const rr2 = u.shape === 'urchin' ? (i % 2 ? R * 0.72 : R) : R;
      const px = cx + Math.cos(a) * rr2, py = cy + Math.sin(a) * rr2;
      i === 0 ? c.moveTo(px, py) : c.lineTo(px, py);
    }
    c.closePath();
  } else if (u.shape === 'spear' || u.shape === 'bolt' || u.shape === 'gull') {
    c.moveTo(cx, cy - R); c.lineTo(cx + R * 0.85, cy + R * 0.75);
    c.lineTo(cx, cy + R * 0.42); c.lineTo(cx - R * 0.85, cy + R * 0.75); c.closePath();
  } else if (u.shape === 'crab') {
    c.ellipse(cx, cy, R, R * 0.78, 0, 0, Math.PI * 2);
  } else {
    c.arc(cx, cy, R, 0, Math.PI * 2);
  }
  c.fill(); c.stroke();
  // Gloss + class icon
  c.fillStyle = 'rgba(255,255,255,0.38)';
  c.beginPath(); c.ellipse(cx - R * 0.34, cy - R * 0.42, R * 0.34, R * 0.2, -0.6, 0, Math.PI * 2); c.fill();
  text(c, u.icon, cx, cy + 2, R + 6, '#06222e', 'center');
  // Eyes give every token a face
  for (const dx of [-9, 9]) {
    c.beginPath(); c.arc(cx + dx, cy - 13, 4.6, 0, Math.PI * 2); c.fillStyle = '#fff'; c.fill();
    c.beginPath(); c.arc(cx + dx, cy - 12, 2.4, 0, Math.PI * 2); c.fillStyle = '#06222e'; c.fill();
  }
  if (u.side === 'enemy') {  // angry brows
    c.strokeStyle = '#06222e'; c.lineWidth = 3;
    c.beginPath(); c.moveTo(cx - 15, cy - 21); c.lineTo(cx - 4, cy - 16);
    c.moveTo(cx + 15, cy - 21); c.lineTo(cx + 4, cy - 16); c.stroke();
  }
  // Active marker: pulsing gold ring + bouncing arrow
  if (isActive && st.phase === 'play') {
    c.strokeStyle = '#ffe66d'; c.lineWidth = 5;
    c.beginPath(); c.arc(cx, cy, R + 9 + Math.sin(time * 6) * 2.5, 0, Math.PI * 2); c.stroke();
    text(c, '▼', cx, cy - R - 20 + Math.sin(time * 6) * 3, 24, '#ffe66d', 'center');
  }
  // HP bar with numbers, thick enough to read at thumbnail size
  const bw = 62, bx = cx - bw / 2, by = cy0 + 24;
  c.fillStyle = 'rgba(0,0,0,0.72)'; rr(c, bx - 2, by - 2, bw + 4, 15, 5); c.fill();
  const frac = Math.max(0, u.hp / u.maxHp);
  c.fillStyle = frac > 0.5 ? '#2ee66b' : frac > 0.25 ? '#ffb703' : '#ff5964';
  if (frac > 0) { rr(c, bx, by, bw * frac, 11, 4); c.fill(); }
  if (u.shield > 0) { c.fillStyle = '#57c8ff'; rr(c, bx, by, Math.min(bw, u.shield * 2.2), 5, 3); c.fill(); }
  text(c, u.hp + '/' + u.maxHp, cx, by + 6, 11.5, '#ffffff', 'center');
  // Name plate
  const label = u.name.split(' ').pop();
  c.font = 'bold 12px "Trebuchet MS", Verdana, sans-serif';
  const tw = c.measureText(label).width + 14;
  c.fillStyle = u.side === 'hero' ? 'rgba(4,60,84,0.92)' : 'rgba(84,10,22,0.92)';
  rr(c, cx - tw / 2, cy0 - 40, tw, 17, 6); c.fill();
  c.strokeStyle = u.side === 'hero' ? '#57c8ff' : '#ff8fa3'; c.lineWidth = 1.5;
  rr(c, cx - tw / 2, cy0 - 40, tw, 17, 6); c.stroke();
  text(c, label, cx, cy0 - 31, 12, '#ffffff', 'center');
  // Status chips
  let chip = '';
  if (u.stunned > 0) chip = '💫STUN';
  else if (u.rooted > 0) chip = '🕸ROOT';
  else if (u.shield > 0) chip = '🛡' + u.shield;
  if (chip) text(c, chip, cx + R - 2, cy - R + 4, 13, '#ffe66d', 'center');
  if (u.side === 'hero' && u.acted && st.phase === 'play') {
    c.fillStyle = 'rgba(0,20,30,0.45)'; c.beginPath(); c.arc(cx, cy, R + 4, 0, Math.PI * 2); c.fill();
    text(c, '✓', cx, cy, 30, '#7bf1a8', 'center');
  }
}

function chip(c, x, y, label, bg, fg) {
  c.font = 'bold 14px "Trebuchet MS", Verdana, sans-serif';
  const w = c.measureText(label).width + 20;
  c.fillStyle = bg; rr(c, x, y, w, 26, 13); c.fill();
  text(c, label, x + w / 2, y + 14, 14, fg, 'center');
  return w;
}

function drawPanel(c, st, ui, time) {
  const x = PX, w = PW;
  c.fillStyle = 'rgba(4,32,48,0.95)'; rr(c, x, BY - 8, w, ROWS * TILE + 16, 14); c.fill();
  c.strokeStyle = '#1d7ea8'; c.lineWidth = 2.5; rr(c, x, BY - 8, w, ROWS * TILE + 16, 14); c.stroke();
  const active = activeUnit(st);
  let y = BY + 8;
  // Objective strip
  c.fillStyle = '#083a54'; rr(c, x + 12, y, w - 24, 52, 10); c.fill();
  text(c, '🎯 ' + st.mission.name, x + 24, y + 16, 17, '#ffe66d');
  wrapText(c, st.mission.objective, x + 24, y + 36, w - 48, 13.5, '#cdeffb', 2);
  y += 62;
  // Enemy force tracker
  const foes = st.units.filter(u => u.side === 'enemy');
  text(c, 'ENEMY FORCE', x + 14, y + 8, 13, '#ff8fa3');
  foes.forEach((u, i) => {
    const cx = x + 128 + i * 34;
    c.beginPath(); c.arc(cx, y + 8, 13, 0, Math.PI * 2);
    c.fillStyle = u.alive ? u.color : 'rgba(255,255,255,0.15)'; c.fill();
    c.strokeStyle = u.alive ? '#ff5964' : '#557'; c.lineWidth = 2; c.stroke();
    text(c, u.alive ? u.icon : '✕', cx, y + 9, 14, u.alive ? '#06222e' : '#99a', 'center');
  });
  y += 30;
  if (active) y = drawUnitCard(c, st, active, x, y, 'NOW ACTING');
  const hover = ui.hoverTile ? unitAt(st, ui.hoverTile.x, ui.hoverTile.y) : null;
  if (hover && active && hover.id !== active.id) {
    y = drawForecast(c, st, active, hover, x, y);
  } else if (active && active.side === 'hero') {
    y = drawAbilityButtons(c, st, ui, active, x, y);
  }
  // Battle log
  const logY = Math.max(y + 4, BY + ROWS * TILE - 170);
  c.fillStyle = 'rgba(0,0,0,0.4)'; rr(c, x + 12, logY, w - 24, BY + ROWS * TILE - 60 - logY, 10); c.fill();
  text(c, '📜 BATTLE LOG', x + 24, logY + 15, 13, '#8fd8f2');
  st.log.slice(-5).forEach((line, i) => {
    text(c, line, x + 24, logY + 36 + i * 16, 13.5, i === 4 ? '#ffffff' : '#a9c9d8', 'left', 'normal');
  });
  // End-turn button
  const btn = { x: x + 12, y: BY + ROWS * TILE - 52, w: w - 24, h: 42, id: 'wait' };
  ui.buttons = ui.buttons.filter(b => b.id !== 'wait');
  const heroTurn = active && active.side === 'hero' && st.phase === 'play';
  c.fillStyle = heroTurn ? '#0e7c4a' : '#23404f'; rr(c, btn.x, btn.y, btn.w, btn.h, 11); c.fill();
  c.strokeStyle = heroTurn ? '#2ee66b' : '#3d5a6a'; c.lineWidth = 2.5; rr(c, btn.x, btn.y, btn.w, btn.h, 11); c.stroke();
  text(c, heroTurn ? '⏭  END TURN  (Space)' : '⏳  ENEMY TURN…', btn.x + btn.w / 2, btn.y + btn.h / 2 + 1, 19,
       heroTurn ? '#eafff2' : '#8aa5b5', 'center');
  if (heroTurn) ui.buttons.push(btn);
}

function drawUnitCard(c, st, u, x, y, heading) {
  const w = PW;
  c.fillStyle = u.side === 'hero' ? '#073d5c' : '#4a0f1e'; rr(c, x + 12, y, w - 24, 108, 12); c.fill();
  c.strokeStyle = u.color; c.lineWidth = 3; rr(c, x + 12, y, w - 24, 108, 12); c.stroke();
  text(c, heading, x + 26, y + 16, 12.5, '#8fd8f2');
  // Big portrait token
  c.beginPath(); c.arc(x + 58, y + 62, 34, 0, Math.PI * 2);
  c.fillStyle = u.color; c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 3.5; c.stroke();
  text(c, u.icon, x + 58, y + 64, 40, '#06222e', 'center');
  text(c, u.name, x + 106, y + 40, 24, '#ffffff');
  text(c, u.cls + (u.blurb ? ' — ' + u.blurb : ''), x + 106, y + 62, 13.5, '#ffd166', 'left', 'normal');
  // Stat chips row
  let cx = x + 106;
  const stats = [['❤ ' + u.hp, '#7a1226'], ['⚔ ' + u.atk, '#6b3410'],
                 ['🛡 ' + u.def, '#274156'], ['👢 ' + u.move, '#14532d'], ['◎ ' + u.range, '#4a2a6b']];
  for (const [label, bg] of stats) cx += chip(c, cx, y + 74, label, bg, '#ffffff') + 6;
  return y + 118;
}

// Forecast: the numbers a tactics player decides with, huge and colour-coded.
function drawForecast(c, st, attacker, defender, x, y) {
  const w = PW;
  const ability = st.selectedAbility !== null && attacker.side === 'hero'
    ? attacker.abilities[st.selectedAbility] : null;
  const power = ability && ability.power ? ability.power : null;
  const f = forecast(st, attacker, defender, power, ability && ability.name === 'Piercing Shot');
  const inRange = dist(attacker, defender) <= (ability ? ability.range : attacker.range);
  c.fillStyle = '#3d0a12'; rr(c, x + 12, y, w - 24, 168, 12); c.fill();
  c.strokeStyle = '#ff5964'; c.lineWidth = 3; rr(c, x + 12, y, w - 24, 168, 12); c.stroke();
  text(c, '⚔ FORECAST' + (ability ? ' — ' + ability.name : ''), x + 26, y + 19, 17, '#ffd6da');
  // Attacker vs defender portraits
  for (const [u, cx] of [[attacker, x + 62], [defender, x + w - 62]]) {
    c.beginPath(); c.arc(cx, y + 62, 30, 0, Math.PI * 2);
    c.fillStyle = u.color; c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 3; c.stroke();
    text(c, u.icon, cx, y + 64, 34, '#06222e', 'center');
    text(c, u.name.split(' ').pop() + '  ❤' + u.hp, cx, y + 104, 14.5, '#ffffff', 'center');
  }
  text(c, 'VS', x + w / 2, y + 62, 24, '#ffe66d', 'center');
  if (inRange && attacker.side !== defender.side) {
    text(c, 'DMG ' + f.dmg, x + 82, y + 130, 26, '#ff5964', 'center');
    text(c, 'HIT ' + f.hit + '%', x + w / 2 - 22, y + 130, 26, '#ffd166', 'center');
    text(c, f.counter > 0 ? 'COUNTER ' + f.counter : 'NO COUNTER', x + w - 82, y + 130, 16,
         f.counter > 0 ? '#ff8fa3' : '#7bf1a8', 'center');
    if (f.kills) text(c, '☠ LETHAL!', x + w / 2, y + 156, 19, '#ffe66d', 'center');
    else text(c, 'Click the foe to strike!', x + w / 2, y + 156, 15, '#cdeffb', 'center', 'normal');
  } else {
    text(c, attacker.side === defender.side ? 'Ally — heal abilities target friends.' : 'Out of range — move closer (blue tiles).',
         x + w / 2, y + 138, 15.5, '#cdeffb', 'center', 'normal');
  }
  return y + 178;
}

function drawAbilityButtons(c, st, ui, u, x, y) {
  const w = PW;
  text(c, 'ABILITIES  (keys 1 / 2 — click, then click a target)', x + 14, y + 8, 13, '#c77dff');
  y += 20;
  ui.buttons = ui.buttons.filter(b => !String(b.id).startsWith('ability'));
  u.abilities.forEach((a, i) => {
    const ready = a.left === 0 && !u.acted;
    const selected = st.selectedAbility === i;
    const btn = { x: x + 12, y, w: w - 24, h: 56, id: 'ability' + i };
    c.fillStyle = selected ? '#5b2ea6' : ready ? '#2a1450' : '#1c2430';
    rr(c, btn.x, btn.y, btn.w, btn.h, 11); c.fill();
    c.strokeStyle = selected ? '#e0aaff' : ready ? '#9b5de5' : '#44586a';
    c.lineWidth = selected ? 4 : 2.5; rr(c, btn.x, btn.y, btn.w, btn.h, 11); c.stroke();
    text(c, (i + 1) + '  ' + a.name, btn.x + 16, btn.y + 19, 19, ready ? '#f3e8ff' : '#7d93a5');
    text(c, a.blurb, btn.x + 16, btn.y + 41, 13.5, ready ? '#cdb4f0' : '#63798c', 'left', 'normal');
    const cd = a.left > 0 ? 'CD ' + a.left : 'READY';
    chip(c, btn.x + btn.w - 86, btn.y + 15, cd, a.left > 0 ? '#5c1030' : '#0e7c4a', '#ffffff');
    if (ready) ui.buttons.push(btn);
    y += 64;
  });
  text(c, 'Blue tiles = move  •  Red frame = attack range', x + 14, y + 6, 13.5, '#a9c9d8', 'left', 'normal');
  return y + 20;
}

function drawLegendBar(c, st) {
  const y = 664;
  c.fillStyle = 'rgba(3,24,38,0.92)'; rr(c, 8, y, 1264, 48, 12); c.fill();
  c.strokeStyle = '#1d7ea8'; c.lineWidth = 2; rr(c, 8, y, 1264, 48, 12); c.stroke();
  const items = [
    ['#e8cf8f', 'Sand'], ['#dfc078', '≈ Low = floods'], ['#57b96a', 'Grass +2def'],
    ['#e07a5f', 'Coral +3 def'], ['#f2a65a', '▲ High +2 def'], ['#3fa7c4', 'Shallows'],
    ['#8d5a97', 'Reef wall'],
  ];
  let x = 22;
  for (const [col, label] of items) {
    c.fillStyle = col; rr(c, x, y + 12, 24, 24, 5); c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.6)'; c.lineWidth = 1.5; rr(c, x, y + 12, 24, 24, 5); c.stroke();
    text(c, label, x + 30, y + 25, 14.5, '#e6f6ff', 'left', 'normal');
    c.font = 'normal 14.5px "Trebuchet MS", Verdana, sans-serif';
    x += 30 + c.measureText(label).width + 26;
  }
  text(c, 'Arrows+Enter • 1/2 • Space', 1256, y + 25, 14.5, '#ffd166', 'right');
}

function drawFloaters(c, st) {
  for (const f of st.floaters) {
    const [cx, cy] = tileCenter(f.x, f.y);
    c.globalAlpha = Math.max(0, 1 - f.t / 1.15);
    c.font = 'bold 30px "Trebuchet MS", Verdana, sans-serif';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.lineWidth = 6; c.strokeStyle = 'rgba(0,0,0,0.8)';
    const yy = cy - 34 - f.t * 46;
    c.strokeText(f.text, cx, yy);
    c.fillStyle = f.color; c.fillText(f.text, cx, yy);
  }
  c.globalAlpha = 1;
}

function drawBanner(c, st) {
  const a = Math.min(1, st.banner.t * 3) * Math.max(0, 1 - Math.max(0, st.banner.t - 1.6));
  c.globalAlpha = a;
  c.fillStyle = 'rgba(90,10,40,0.92)'; rr(c, 190, 300, 700, 74, 16); c.fill();
  c.strokeStyle = '#ff5964'; c.lineWidth = 4; rr(c, 190, 300, 700, 74, 16); c.stroke();
  text(c, st.banner.text, 540, 338, 30, '#ffffff', 'center');
  c.globalAlpha = 1;
}

function wrapText(c, s, x, y, maxW, size, color, maxLines) {
  c.font = 'normal ' + size + 'px "Trebuchet MS", Verdana, sans-serif';
  const words = s.split(' ');
  let line = '', lines = 0;
  for (const word of words) {
    if (c.measureText(line + word).width > maxW && line) {
      text(c, line, x, y + lines * (size + 3), size, color, 'left', 'normal');
      line = ''; lines++;
      if (lines >= maxLines) return;
    }
    line += word + ' ';
  }
  if (line && lines < maxLines) text(c, line.trim(), x, y + lines * (size + 3), size, color, 'left', 'normal');
}

// Title / mission select, drawn over the live board so the cover shot is dense.
function drawTitle(c, st, ui, time) {
  c.fillStyle = 'rgba(2,18,30,0.55)'; c.fillRect(0, 0, 1280, 720);
  const x = 240, y = 96, w = 800, h = 520;
  c.fillStyle = 'rgba(4,38,58,0.96)'; rr(c, x, y, w, h, 22); c.fill();
  c.strokeStyle = '#19c2e6'; c.lineWidth = 4; rr(c, x, y, w, h, 22); c.stroke();
  text(c, '🌊 THE NINTH TIDE 🌊', x + w / 2, y + 58, 54, '#aef3ff', 'center');
  text(c, 'Turn-based reef tactics — five heroes, one rising sea.', x + w / 2, y + 102, 20, '#ffd166', 'center', 'normal');
  text(c, 'Every 3rd round the tide floods the low sand. Read the forecast, hold the high reef,', x + w / 2, y + 134, 16.5, '#cdeffb', 'center', 'normal');
  text(c, 'and finish the fight before the ninth tide takes the board.', x + w / 2, y + 158, 16.5, '#cdeffb', 'center', 'normal');
  ui.buttons = ui.buttons.filter(b => !String(b.id).startsWith('mission'));
  MISSIONS.forEach((m, i) => {
    const btn = { x: x + 70, y: y + 190 + i * 84, w: w - 140, h: 70, id: 'mission' + i };
    const hover = ui.mouse && ui.mouse.x >= btn.x && ui.mouse.x <= btn.x + btn.w && ui.mouse.y >= btn.y && ui.mouse.y <= btn.y + btn.h;
    c.fillStyle = hover ? '#0e5a7c' : '#073d5c'; rr(c, btn.x, btn.y, btn.w, btn.h, 14); c.fill();
    c.strokeStyle = hover ? '#ffe66d' : '#19c2e6'; c.lineWidth = hover ? 4 : 2.5; rr(c, btn.x, btn.y, btn.w, btn.h, 14); c.stroke();
    text(c, '▶  ' + m.name, btn.x + 26, btn.y + 24, 23, '#ffffff');
    text(c, m.objective, btn.x + 26, btn.y + 50, 14.5, '#a9e6f5', 'left', 'normal');
    chip(c, btn.x + btn.w - 128, btn.y + 22, m.enemies.length + ' FOES', '#7a1226', '#ffffff');
    ui.buttons.push(btn);
  });
  text(c, 'Click a mission  •  Mouse or Arrows + Enter  •  1/2 abilities  •  Space ends turn', x + w / 2, y + h - 30, 15.5, '#8fd8f2', 'center', 'normal');
}

function drawEndScreen(c, st, ui, time) {
  const won = st.phase === 'won';
  c.fillStyle = won ? 'rgba(3,40,26,0.45)' : 'rgba(50,4,16,0.5)'; c.fillRect(0, 0, 1280, 720);
  const x = 290, y = 170, w = 700, h = 360;
  c.fillStyle = 'rgba(4,38,58,0.97)'; rr(c, x, y, w, h, 22); c.fill();
  c.strokeStyle = won ? '#2ee66b' : '#ff5964'; c.lineWidth = 4; rr(c, x, y, w, h, 22); c.stroke();
  text(c, won ? '🏆 REEF SAVED!' : '🌊 THE TIDE WINS', x + w / 2, y + 66, 52, won ? '#7bf1a8' : '#ff8fa3', 'center');
  text(c, won ? st.mission.name + ' complete in ' + st.round + ' rounds.'
              : 'Your heroes were washed away in round ' + st.round + '.',
       x + w / 2, y + 116, 20, '#e6f6ff', 'center', 'normal');
  // Surviving heroes parade
  const heroes = st.units.filter(u => u.side === 'hero');
  heroes.forEach((u, i) => {
    const cx = x + w / 2 + (i - 2) * 96, cy = y + 196 + Math.sin(time * 4 + i) * 5;
    c.beginPath(); c.arc(cx, cy, 36, 0, Math.PI * 2);
    c.fillStyle = u.alive ? u.color : 'rgba(255,255,255,0.15)'; c.fill();
    c.strokeStyle = u.alive ? '#ffffff' : '#667'; c.lineWidth = 3.5; c.stroke();
    text(c, u.alive ? u.icon : '✕', cx, cy + 2, 42, u.alive ? '#06222e' : '#99a', 'center');
    text(c, u.name, cx, cy + 56, 15, '#ffffff', 'center');
    text(c, u.alive ? '❤ ' + u.hp + '/' + u.maxHp : 'washed away', cx, cy + 76, 13, '#a9e6f5', 'center', 'normal');
  });
  ui.buttons = ui.buttons.filter(b => b.id !== 'again' && b.id !== 'next');
  const again = { x: x + 70, y: y + h - 78, w: 260, h: 54, id: 'again' };
  c.fillStyle = '#0e7c4a'; rr(c, again.x, again.y, again.w, again.h, 13); c.fill();
  c.strokeStyle = '#2ee66b'; c.lineWidth = 3; rr(c, again.x, again.y, again.w, again.h, 13); c.stroke();
  text(c, '↻ PLAY AGAIN', again.x + again.w / 2, again.y + 28, 21, '#eafff2', 'center');
  ui.buttons.push(again);
  if (won && st.missionIndex < MISSIONS.length - 1) {
    const next = { x: x + w - 330, y: y + h - 78, w: 260, h: 54, id: 'next' };
    c.fillStyle = '#7a4a00'; rr(c, next.x, next.y, next.w, next.h, 13); c.fill();
    c.strokeStyle = '#ffb703'; c.lineWidth = 3; rr(c, next.x, next.y, next.w, next.h, 13); c.stroke();
    text(c, 'NEXT MISSION ▶', next.x + next.w / 2, next.y + 28, 21, '#fff7e0', 'center');
    ui.buttons.push(next);
  }
}
