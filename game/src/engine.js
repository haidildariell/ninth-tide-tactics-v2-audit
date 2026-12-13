// The Ninth Tide — battle engine: turns, movement, combat forecast, tide, AI.
// Deterministic: one seeded RNG drives every roll, so a seed replays a battle.
import { COLS, ROWS, TERRAIN, HEROES, ENEMIES, MISSIONS, TIDE_PERIOD, FLOOD_DAMAGE, HIT_BASE } from './data.js';

export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

export const key = (x, y) => x + ',' + y;
export const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
export const inBoard = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;

let nextId = 1;
function spawnUnit(base, side, x, y) {
  return {
    id: nextId++, side, x, y, name: base.name, cls: base.cls || base.name,
    icon: base.icon, shape: base.shape, color: base.color, dark: base.dark,
    hp: base.hp, maxHp: base.hp, atk: base.atk, def: base.def, move: base.move,
    range: base.range, speed: base.speed, shield: 0, alive: true,
    abilities: (base.abilities || []).map(a => ({ ...a, left: 0 })),
    stunned: 0, rooted: 0, moved: false, acted: false, flash: 0, blurb: base.blurb || '',
  };
}

export function startBattle(missionIndex, seed) {
  const m = MISSIONS[missionIndex];
  nextId = 1;
  const units = [];
  HEROES.forEach((h, i) => units.push(spawnUnit(h, 'hero', m.heroes[i][0], m.heroes[i][1])));
  m.enemies.forEach(([kind, x, y]) => units.push(spawnUnit(ENEMIES[kind], 'enemy', x, y)));
  const st = {
    missionIndex, mission: m, map: m.map, units, round: 1, phase: 'play',
    rng: makeRng(seed), seed, log: [], floaters: [], particles: [], shake: 0,
    queue: [], activeId: null, selectedAbility: null, hover: null, cursor: { x: 1, y: 6 },
    tideIn: TIDE_PERIOD, banner: null, bossEnraged: false, winner: null,
  };
  beginRound(st);
  return st;
}

export const terrainAt = (st, x, y) => TERRAIN[st.map[y][x]];
export const unitAt = (st, x, y) => st.units.find(u => u.alive && u.x === x && u.y === y) || null;
export const activeUnit = st => st.units.find(u => u.id === st.activeId) || null;
export const heroesAlive = st => st.units.filter(u => u.alive && u.side === 'hero');
export const enemiesAlive = st => st.units.filter(u => u.alive && u.side === 'enemy');

// Turn order: fastest first, heroes win ties so the player opens most rounds.
export function turnOrder(st) {
  return st.units.filter(u => u.alive)
    .slice().sort((a, b) => b.speed - a.speed || (a.side === b.side ? a.id - b.id : a.side === 'hero' ? -1 : 1));
}

function beginRound(st) {
  st.queue = turnOrder(st).map(u => u.id);
  for (const u of st.units) { u.moved = false; u.acted = false; }
  advance(st);
}

// Iterative, never recursive: draining the queue rolls into the next round
// (and its tide) inside the same loop, so an all-stunned board cannot
// blow the stack.
export function advance(st) {
  for (let guard = 0; guard < 8; guard++) {
    checkEnd(st);
    if (st.phase !== 'play') return;
    while (st.queue.length) {
      const id = st.queue.shift();
      const u = st.units.find(v => v.id === id);
      if (!u || !u.alive) continue;
      if (u.stunned > 0) { u.stunned--; log(st, u.name + ' is stunned and loses the turn.'); continue; }
      st.activeId = u.id;
      st.selectedAbility = null;
      st.cursor = { x: u.x, y: u.y };
      for (const a of u.abilities) if (a.left > 0) a.left--;
      if (u.rooted > 0) u.rooted--;
      return;
    }
    rollRound(st);
  }
}

function rollRound(st) {
  st.tideIn--;
  if (st.tideIn <= 0) { flood(st); st.tideIn = TIDE_PERIOD; }
  st.round++;
  log(st, '— Round ' + st.round + ' — tide in ' + st.tideIn + (st.tideIn === 1 ? ' round!' : ' rounds.'));
  st.queue = turnOrder(st).map(u => u.id);
  for (const u of st.units) { u.moved = false; u.acted = false; }
}

// The tide: every low tile floods; anyone standing there is battered.
export function flood(st) {
  st.banner = { text: '🌊 THE TIDE FLOODS THE LOW SAND! 🌊', t: 0 };
  st.shake = 14;
  for (const u of st.units) {
    if (!u.alive) continue;
    if (terrainAt(st, u.x, u.y).low) hurt(st, u, FLOOD_DAMAGE, 'flood');
  }
  log(st, 'The tide floods all low sand for ' + FLOOD_DAMAGE + ' damage!');
  checkEnd(st);
}

export function log(st, text) { st.log.push(text); if (st.log.length > 40) st.log.shift(); }

export function hurt(st, u, amount, why) {
  let left = amount;
  if (u.shield > 0) { const soaked = Math.min(u.shield, left); u.shield -= soaked; left -= soaked; }
  u.hp -= left; u.flash = 1;
  st.floaters.push({ x: u.x, y: u.y, text: '-' + amount, color: why === 'flood' ? '#4dd8ff' : '#ff5964', t: 0 });
  burst(st, u.x, u.y, why === 'flood' ? '#4dd8ff' : '#ffd166', 14);
  if (u.hp <= 0 && u.alive) {
    u.alive = false; u.hp = 0;
    log(st, u.name + ' is washed away!');
    burst(st, u.x, u.y, u.color, 30);
  }
  if (u.shape === 'boss' && u.alive && !st.bossEnraged && u.hp <= u.maxHp / 2) {
    st.bossEnraged = true; st.tideIn = Math.min(st.tideIn, 1);
    st.banner = { text: '♛ THE LEVIATHAN CALLS THE TIDE EARLY! ♛', t: 0 };
    log(st, 'The Leviathan roars — the tide comes next round!');
  }
}

export function healUnit(st, u, amount) {
  const done = Math.min(amount, u.maxHp - u.hp);
  u.hp += done;
  st.floaters.push({ x: u.x, y: u.y, text: '+' + done, color: '#7bf1a8', t: 0 });
  burst(st, u.x, u.y, '#7bf1a8', 12);
  return done;
}

export function burst(st, tx, ty, color, n) {
  for (let i = 0; i < n; i++) {
    const a = st.rng() * Math.PI * 2, sp = 0.6 + st.rng() * 2.2;
    st.particles.push({ x: tx + 0.5, y: ty + 0.5, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 1,
      life: 0, max: 0.5 + st.rng() * 0.6, color, r: 2 + st.rng() * 4 });
  }
}

// Tiles a unit can walk to this turn (Dijkstra over terrain costs).
export function reachableTiles(st, u) {
  const out = new Map();
  if (u.moved || u.rooted > 0) return out;
  const cost = new Map([[key(u.x, u.y), 0]]);
  const frontier = [[u.x, u.y, 0]];
  const flies = u.shape === 'gull';
  while (frontier.length) {
    frontier.sort((a, b) => a[2] - b[2]);
    const [x, y, c] = frontier.shift();
    if (c > cost.get(key(x, y))) continue;
    if (!(x === u.x && y === u.y)) out.set(key(x, y), c);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (!inBoard(nx, ny)) continue;
      const t = terrainAt(st, nx, ny);
      if (t.wall && !flies) continue;
      const occ = unitAt(st, nx, ny);
      if (occ && occ.side !== u.side) continue;
      const nc = c + (flies ? 1 : t.move);
      if (nc > u.move) continue;
      if (nc < (cost.get(key(nx, ny)) ?? 99)) { cost.set(key(nx, ny), nc); frontier.push([nx, ny, nc]); }
    }
  }
  for (const k of [...out.keys()]) { const [x, y] = k.split(',').map(Number); if (unitAt(st, x, y)) out.delete(k); }
  return out;
}

// Tiles inside weapon/ability range from a position (Manhattan, walls block nothing here).
export function rangeTiles(st, u, range, fromX = u.x, fromY = u.y) {
  const out = [];
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const d = Math.abs(x - fromX) + Math.abs(y - fromY);
    if (d >= 1 && d <= range) out.push([x, y]);
  }
  return out;
}

export function hitChance(st, attacker, defender) {
  let hit = HIT_BASE;
  const t = terrainAt(st, defender.x, defender.y);
  if (t.name === 'Seagrass') hit -= 15;
  if (terrainAt(st, attacker.x, attacker.y).high) hit += 10;
  return Math.max(50, Math.min(100, hit));
}

// The forecast panel numbers: damage, hit chance, counter-attack.
export function forecast(st, attacker, defender, power = null, ignoreDef = false) {
  const raw = power ?? attacker.atk;
  const guard = ignoreDef ? 0 : defender.def + terrainAt(st, defender.x, defender.y).def;
  const dmg = Math.max(1, raw - guard);
  const canCounter = defender.alive && dist(attacker, defender) <= defender.range && defender.stunned === 0;
  const counter = canCounter
    ? Math.max(1, Math.floor(defender.atk / 2) - attacker.def - terrainAt(st, attacker.x, attacker.y).def)
    : 0;
  return { dmg, hit: hitChance(st, attacker, defender), counter,
           kills: dmg >= defender.hp + defender.shield };
}

export function moveUnit(st, u, x, y) {
  burst(st, u.x, u.y, '#ffffff', 6);
  u.x = x; u.y = y; u.moved = true;
  log(st, u.name + ' moves to ' + terrainAt(st, x, y).name + '.');
}

function strike(st, attacker, defender, power = null, ignoreDef = false, label = 'attacks') {
  const f = forecast(st, attacker, defender, power, ignoreDef);
  if (st.rng() * 100 < f.hit) {
    hurt(st, defender, f.dmg, 'hit');
    log(st, attacker.name + ' ' + label + ' ' + defender.name + ' for ' + f.dmg + '.');
    if (defender.shape === 'urchin' && defender.alive && dist(attacker, defender) <= 1) {
      hurt(st, attacker, 4, 'spikes'); log(st, 'Urchin spikes bite back for 4.');
    }
  } else {
    st.floaters.push({ x: defender.x, y: defender.y, text: 'MISS', color: '#ffffff', t: 0 });
    log(st, attacker.name + ' misses ' + defender.name + '!');
  }
  if (defender.alive && f.counter > 0 && attacker.alive) {
    hurt(st, attacker, f.counter, 'counter');
    log(st, defender.name + ' counters for ' + f.counter + '.');
  }
  checkEnd(st);
}

export function basicAttack(st, attacker, defender) {
  attacker.acted = true;
  strike(st, attacker, defender);
}

// Hero abilities: index 0 or 1, target tile already validated by the caller.
export function useAbility(st, u, index, tx, ty) {
  const a = u.abilities[index];
  a.left = a.cd; u.acted = true;
  const target = unitAt(st, tx, ty);
  log(st, u.name + ' uses ' + a.name + '!');
  if (a.heal && target) { healUnit(st, target, a.heal); return; }
  if (a.shield) {
    u.shield += a.shield;
    st.floaters.push({ x: u.x, y: u.y, text: '🛡+' + a.shield, color: '#ffe66d', t: 0 });
    return;
  }
  if (a.name === 'Slipstream') { u.moved = false; u.move += 4; setTimeoutRestore(u); return; }
  if (!target) return;
  if (a.name === 'Sun Flare') {
    for (const v of st.units) {
      if (v.alive && v.side === 'enemy' && v.x >= tx && v.x <= tx + 1 && v.y >= ty && v.y <= ty + 1) {
        hurt(st, v, Math.max(1, a.power - v.def), 'hit');
      }
    }
    burst(st, tx + 0.5, ty + 0.5, '#ffd60a', 34); checkEnd(st); return;
  }
  strike(st, u, target, a.power, a.name === 'Piercing Shot', 'hits with ' + a.name + ' on');
  if (!target.alive) return;
  if (a.name === 'Riptide') pushUnit(st, target, u, 2);
  if (a.name === 'Shell Slam') { target.stunned = 1; st.floaters.push({ x: target.x, y: target.y, text: 'STUNNED', color: '#ffe66d', t: 0 }); }
  if (a.name === 'Net Throw') { target.rooted = 2; st.floaters.push({ x: target.x, y: target.y, text: 'ROOTED', color: '#7bf1a8', t: 0 }); }
  if (a.name === 'Chain Spark') {
    const near = st.units.find(v => v.alive && v.side === 'enemy' && v.id !== target.id && dist(v, target) <= 1);
    if (near) { hurt(st, near, 7, 'hit'); log(st, 'Spark arcs to ' + near.name + ' for 7.'); }
  }
  checkEnd(st);
}

function setTimeoutRestore(u) { u._dashBonus = 4; }
export function clearDash(u) { if (u._dashBonus) { u.move -= u._dashBonus; u._dashBonus = 0; } }

function pushUnit(st, target, from, tiles) {
  const dx = Math.sign(target.x - from.x), dy = Math.sign(target.y - from.y);
  for (let i = 0; i < tiles; i++) {
    const nx = target.x + dx, ny = target.y + dy;
    if (!inBoard(nx, ny) || terrainAt(st, nx, ny).wall || unitAt(st, nx, ny)) {
      hurt(st, target, 4, 'hit'); log(st, target.name + ' slams into the reef for 4.'); return;
    }
    target.x = nx; target.y = ny;
  }
}

export function waitTurn(st, u) {
  log(st, u.name + ' waits.');
  u.acted = true; u.moved = true;
  clearDash(u);
  advance(st);
}

export function checkEnd(st) {
  if (st.phase !== 'play') return;
  if (enemiesAlive(st).length === 0) { st.phase = 'won'; st.winner = 'hero'; }
  else if (heroesAlive(st).length === 0) { st.phase = 'lost'; st.winner = 'enemy'; }
}

// Enemy AI: pick the hero it can hurt most, walk into range, strike.
// Low ground is avoided when the flood is due next round.
export function enemyTakeTurn(st, u) {
  const targets = heroesAlive(st);
  if (!targets.length) return;
  const reach = reachableTiles(st, u);
  const spots = [[u.x, u.y], ...[...reach.keys()].map(k => k.split(',').map(Number))];
  let best = null;
  for (const [x, y] of spots) {
    const floodRisk = terrainAt(st, x, y).low && st.tideIn <= 1 ? 25 : 0;
    for (const t of targets) {
      const d = Math.abs(x - t.x) + Math.abs(y - t.y);
      if (d > u.range) continue;
      const dmg = Math.max(1, u.atk - t.def - terrainAt(st, t.x, t.y).def);
      const score = dmg * 3 + (dmg >= t.hp ? 60 : 0) + terrainAt(st, x, y).def * 2 - floodRisk;
      if (!best || score > best.score) best = { x, y, target: t, score };
    }
  }
  if (best) {
    if (best.x !== u.x || best.y !== u.y) moveUnit(st, u, best.x, best.y);
    basicAttack(st, u, best.target);
  } else {
    const nearest = targets.slice().sort((a, b) => dist(u, a) - dist(u, b))[0];
    let spot = [u.x, u.y], bestD = dist(u, nearest);
    for (const [x, y] of spots) {
      const d = Math.abs(x - nearest.x) + Math.abs(y - nearest.y);
      const floodRisk = terrainAt(st, x, y).low && st.tideIn <= 1 ? 3 : 0;
      if (d + floodRisk < bestD) { bestD = d + floodRisk; spot = [x, y]; }
    }
    if (spot[0] !== u.x || spot[1] !== u.y) moveUnit(st, u, spot[0], spot[1]);
    log(st, u.name + ' advances.');
  }
  u.acted = true;
  checkEnd(st);
}
