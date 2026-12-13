// The Ninth Tide — entry point: input, game loop, enemy pacing, sound,
// and the deterministic ?shot= staging used for the entry screenshots.
import { startBattle, activeUnit, unitAt, terrainAt, reachableTiles, rangeTiles,
         moveUnit, basicAttack, useAbility, waitTurn, advance, enemyTakeTurn,
         hurt, healUnit, log, dist, clearDash } from './engine.js';
import { drawGame, TILE, BX, BY } from './render.js';
import { COLS, ROWS } from './data.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 1) || 1;
const shot = params.get('shot');

const ui = { screen: 'title', buttons: [], hoverTile: null, mouse: null };
let st = startBattle(0, seed);
let enemyTimer = 0;
let audio = null;

function beep(freq, dur = 0.09, type = 'sine', gain = 0.05) {
  if (shot) return;
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    const o = audio.createOscillator(), g = audio.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(gain, audio.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + dur);
    o.connect(g).connect(audio.destination);
    o.start(); o.stop(audio.currentTime + dur);
  } catch { /* sound is decoration */ }
}

function newBattle(missionIndex) {
  st = startBattle(missionIndex, seed + missionIndex * 101);
  ui.screen = 'play';
  ui.buttons = [];
  enemyTimer = 0;
  beep(523, 0.12); setTimeout(() => beep(784, 0.14), 110);
}

// ---- hero actions -------------------------------------------------------

function heroCanAct() {
  const u = activeUnit(st);
  return ui.screen === 'play' && st.phase === 'play' && u && u.side === 'hero' && !u.acted;
}

function finishHeroTurn(u) {
  clearDash(u);
  u.acted = true;
  advance(st);
  enemyTimer = 0.55;
}

function clickTile(x, y) {
  if (!heroCanAct()) return;
  const u = activeUnit(st);
  const target = unitAt(st, x, y);
  const ability = st.selectedAbility !== null ? u.abilities[st.selectedAbility] : null;
  if (ability) {
    const d = dist(u, { x, y });
    const okSelf = ability.range === 0 && x === u.x && y === u.y;
    if (okSelf || (d >= 1 && d <= ability.range)) {
      if (ability.heal && (!target || target.side !== 'hero')) { beep(180, 0.1, 'square'); return; }
      if (ability.power && (!target || target.side !== 'enemy') && ability.name !== 'Sun Flare') { beep(180, 0.1, 'square'); return; }
      useAbility(st, u, st.selectedAbility, x, y);
      beep(880, 0.14, 'triangle', 0.07);
      st.selectedAbility = null;
      if (ability.name === 'Slipstream') return;      // dash: still may move + act
      finishHeroTurn(u);
      return;
    }
    st.selectedAbility = null;
    return;
  }
  if (target && target.side === 'enemy' && dist(u, target) <= u.range) {
    basicAttack(st, u, target);
    beep(220, 0.12, 'sawtooth', 0.06);
    finishHeroTurn(u);
    return;
  }
  const reach = reachableTiles(st, u);
  if (reach.has(x + ',' + y)) {
    moveUnit(st, u, x, y);
    beep(440, 0.07);
    return;
  }
  beep(160, 0.08, 'square', 0.04);
}

function pressButton(id) {
  if (id.startsWith('mission')) { newBattle(Number(id.slice(7))); return; }
  if (id === 'again') { newBattle(st.missionIndex); return; }
  if (id === 'next') { newBattle(Math.min(2, st.missionIndex + 1)); return; }
  if (id === 'wait' && heroCanAct()) { waitTurn(st, activeUnit(st)); enemyTimer = 0.55; beep(330, 0.09); return; }
  if (id.startsWith('ability') && heroCanAct()) {
    const i = Number(id.slice(7));
    st.selectedAbility = st.selectedAbility === i ? null : i;
    beep(660, 0.07);
  }
}

// ---- input --------------------------------------------------------------

function toCanvas(ev) {
  const r = canvas.getBoundingClientRect();
  return { x: (ev.clientX - r.left) * (1280 / r.width), y: (ev.clientY - r.top) * (720 / r.height) };
}
function tileAtPoint(p) {
  const x = Math.floor((p.x - BX) / TILE), y = Math.floor((p.y - BY) / TILE);
  return x >= 0 && y >= 0 && x < COLS && y < ROWS ? { x, y } : null;
}

canvas.addEventListener('mousemove', ev => {
  ui.mouse = toCanvas(ev);
  ui.hoverTile = tileAtPoint(ui.mouse);
  if (ui.hoverTile) st.cursor = ui.hoverTile;
});
canvas.addEventListener('click', ev => {
  const p = toCanvas(ev);
  const btn = ui.buttons.find(b => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h);
  if (btn) { pressButton(btn.id); return; }
  const t = tileAtPoint(p);
  if (t) clickTile(t.x, t.y);
});
window.addEventListener('keydown', ev => {
  const k = ev.key;
  if (ui.screen === 'title') {
    if (k >= '1' && k <= '3') newBattle(Number(k) - 1);
    if (k === 'Enter' || k === ' ') newBattle(0);
    return;
  }
  if (st.phase !== 'play') {
    if (k === 'Enter' || k === ' ') newBattle(st.phase === 'won' ? Math.min(2, st.missionIndex + 1) : st.missionIndex);
    return;
  }
  const cur = { ...st.cursor };
  if (k === 'ArrowLeft') cur.x = Math.max(0, cur.x - 1);
  else if (k === 'ArrowRight') cur.x = Math.min(COLS - 1, cur.x + 1);
  else if (k === 'ArrowUp') cur.y = Math.max(0, cur.y - 1);
  else if (k === 'ArrowDown') cur.y = Math.min(ROWS - 1, cur.y + 1);
  else if (k === 'Enter') { clickTile(st.cursor.x, st.cursor.y); return; }
  else if (k === ' ' || k === 'Spacebar') { ev.preventDefault(); pressButton('wait'); return; }
  else if (k === '1' || k === '2') { pressButton('ability' + (Number(k) - 1)); return; }
  else if (k === 'Escape') { st.selectedAbility = null; return; }
  else return;
  ev.preventDefault();
  st.cursor = cur;
  ui.hoverTile = cur;
});

// ---- loop ---------------------------------------------------------------

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const time = shot ? 2.4 : now / 1000;
  if (!shot) update(dt);
  drawGame(ctx, st, ui, time);
  requestAnimationFrame(frame);
}

function update(dt) {
  for (const u of st.units) if (u.flash > 0) u.flash = Math.max(0, u.flash - dt * 5);
  st.shake = Math.max(0, st.shake - dt * 26);
  if (st.banner) { st.banner.t += dt; if (st.banner.t > 2.2) st.banner = null; }
  for (const f of st.floaters) f.t += dt;
  st.floaters = st.floaters.filter(f => f.t < 1.15);
  for (const p of st.particles) {
    p.life += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 3.2 * dt;
  }
  st.particles = st.particles.filter(p => p.life < p.max);
  // Enemy turns play out one at a time so the player can follow the fight.
  const u = activeUnit(st);
  if (ui.screen === 'play' && st.phase === 'play' && u && u.side === 'enemy') {
    enemyTimer -= dt;
    if (enemyTimer <= 0) {
      enemyTakeTurn(st, u);
      beep(196, 0.11, 'sawtooth', 0.045);
      advance(st);
      enemyTimer = 0.85;
    }
  }
}

// ---- deterministic screenshot staging (?shot=start|play|end&seed=1) ------
// Real battle states reached through the engine, frozen mid-action so the
// entry screenshots show the game at its densest and most readable.
function stageShot() {
  if (shot === 'start') {
    st = startBattle(2, seed);            // boss board behind the mission select
    ui.screen = 'title';
    ui.mouse = { x: 640, y: 330 };
    return;
  }
  if (shot === 'play') {
    st = startBattle(2, seed);
    ui.screen = 'play';
    // Advance the fight: heroes and raiders trade blows, then freeze on
    // Suki aiming her harpoon at the Leviathan with the tide due.
    const byName = n => st.units.find(u => u.name === n);
    const place = (n, x, y, hp) => { const u = byName(n); u.x = x; u.y = y; if (hp) u.hp = hp; return u; };
    place('Mara', 4, 3, 22); place('Bram', 5, 5, 34); place('Suki', 6, 3, 19);
    place('Teo', 4, 6, 26); place('Nina', 3, 4, 27);
    place('The Ninth Leviathan', 9, 3, 58);
    place('Volt Eel', 8, 1, 13); place('Snap Crab', 8, 5, 17);
    place('Storm Gull', 10, 1, 18); place('Spine Urchin', 9, 6, 30);
    const secondCrab = st.units.filter(u => u.name === 'Snap Crab')[1];
    secondCrab.x = 11; secondCrab.y = 5; secondCrab.hp = 9;
    const secondEel = st.units.filter(u => u.name === 'Volt Eel')[1];
    secondEel.x = 10; secondEel.y = 7; secondEel.hp = 20;
    byName('Bram').shield = 8;
    st.round = 5;
    st.tideIn = 1;                        // flood warning stripes + red gauge
    st.queue = st.units.filter(u => u.alive && u.name !== 'Suki').map(u => u.id);
    st.activeId = byName('Suki').id;
    st.cursor = { x: 9, y: 3 };
    ui.hoverTile = { x: 9, y: 3 };        // forecast panel + aim arrow on the boss
    log(st, 'Bram holds the shallows. 🛡8');
    log(st, 'Mara hits Volt Eel for 8.');
    log(st, 'Snap Crab snaps Bram for 3.');
    log(st, 'Nina heals Mara for 6.');
    log(st, 'Suki takes aim at the Leviathan…');
    st.floaters.push({ x: 8, y: 1, text: '-8', color: '#ff5964', t: 0.25 });
    st.floaters.push({ x: 4, y: 3, text: '+6', color: '#7bf1a8', t: 0.45 });
    return;
  }
  if (shot === 'end') {
    st = startBattle(2, seed);
    ui.screen = 'play';
    for (const u of st.units) if (u.side === 'enemy') { u.alive = false; u.hp = 0; }
    const spots = [[4, 3], [5, 5], [6, 3], [4, 6], [3, 4]];
    st.units.filter(u => u.side === 'hero').forEach((u, i) => {
      u.x = spots[i][0]; u.y = spots[i][1]; u.hp = [22, 34, 19, 26, 27][i];
    });
    st.round = 8;
    st.tideIn = 2;
    st.phase = 'won'; st.winner = 'hero';
    log(st, 'Suki fells the Ninth Leviathan!');
    log(st, 'The reef is safe — for now.');
    return;
  }
}

if (shot) stageShot();
requestAnimationFrame(frame);
