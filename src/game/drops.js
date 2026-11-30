// ---------- bonuses: fall out of enemies and structures, and yes, gravity bends them too ----------
// c: w weapon, u utility, c cursed (only with the "glitch" modifier). w: weight.
const DROPS = {
  arrow: { c: 'w', w: 9 }, rocket: { c: 'w', w: 8 }, swarm: { c: 'w', w: 7 }, cluster: { c: 'w', w: 5 }, rico: { c: 'w', w: 7 },
  laser: { c: 'w', w: 6 }, plasma: { c: 'w', w: 5 }, arc: { c: 'w', w: 6 }, rail: { c: 'w', w: 5 }, nova: { c: 'w', w: 3 },
  // gun upgrades. bx: barrels xN for a while, bp: +N barrels for the rest of the run, rx: fire rate xN for a while
  bx2: { c: 'g', w: 7, k: 'bx', n: 2 }, bx3: { c: 'g', w: 4, k: 'bx', n: 3 }, bx5: { c: 'g', w: 1.5, k: 'bx', n: 5 },
  bp1: { c: 'g', w: 8, k: 'bp', n: 1 }, bp2: { c: 'g', w: 4, k: 'bp', n: 2 }, bp3: { c: 'g', w: 1.5, k: 'bp', n: 3 },
  rx2: { c: 'g', w: 7, k: 'rx', n: 2 }, rx3: { c: 'g', w: 4, k: 'rx', n: 3 }, rx5: { c: 'g', w: 1.5, k: 'rx', n: 5 },
  multi: { c: 'u', w: 11 }, wide: { c: 'u', w: 8 }, magnet: { c: 'u', w: 4 }, fire: { c: 'u', w: 6 },
  shield: { c: 'u', w: 7 }, repair: { c: 'u', w: 6 }, slow: { c: 'u', w: 4 }, x2: { c: 'u', w: 6 },
  smart: { c: 'u', w: 4 }, drone: { c: 'u', w: 5 },
  // life: a spare life. coin: a purse. power: damage x2. ghost: enemy fire passes through. reload: maths guns full and
  // reloading faster. heavy: the ball hits harder. star: the special weapon goes up a level. emp: enemy guns fall silent.
  life: { c: 'u', w: 1 }, coin: { c: 'u', w: 5 }, power: { c: 'u', w: 5 }, ghost: { c: 'u', w: 3 },
  reload: { c: 'u', w: 5 }, heavy: { c: 'u', w: 4 }, star: { c: 'u', w: 4 }, emp: { c: 'u', w: 4 },
  shrink: { c: 'c', w: 1 }, fast: { c: 'c', w: 1 }, drain: { c: 'c', w: 1 }, jam: { c: 'c', w: 1 },
};
const MAX_PERM_BARRELS = 10, MAX_BMUL = 10, MAX_RMUL = 8, MAX_SMUL = 8, GUN_COL = { bx: '6', bp: 'b', rx: 'j' };
// Loot never wears a maths sign: + - × ÷ belong to the math guns alone. A gun upgrade is a picture of what it does to
// the ordinary fire, dark on a filled plate (operations are outlined text, so the two cannot be mixed up at a glance).
// bp: more barrels, bullets side by side. bx: barrels multiplied, one shot forking. rx: fire rate, shots one after another.
const GUN_PIC = {
  bp: ['#.#.#', '#.#.#', '#.#.#', '.....', '#####', '#####'],
  bx: ['#..#..#', '#..#..#', '.#.#.#.', '..###..', '...#...', '...#...'],
  rx: ['...#...', '..#.#..', '.#...#.', '...#...', '..#.#..', '.#...#.'],
};
const gunPicW = k => GUN_PIC[k][0].length;
function gunPic(k, x, y, c) {                        // centred on x, y
  const p = GUN_PIC[k], w = p[0].length, x0 = round(x - w / 2), y0 = round(y - p.length / 2);
  g.fillStyle = c;
  for (let j = 0; j < p.length; j++) for (let i = 0; i < w; i++) if (p[j][i] == '#') g.fillRect(x0 + i, y0 + j, 1, 1);
}
// the plate itself: n is the number written next to the picture, or nothing (inside an equation the number is the answer)
function gunPlate(k, x, y, n, bl) {
  const c = K[GUN_COL[k]], w = n == null ? 13 : 17, pw = gunPicW(k);
  panel(x - (w >> 1), y - 6, w, 12, bl ? K['7'] : c, bl ? K['7'] : c);
  if (n == null) { gunPic(k, x + .5, y, K['1']); return; }
  const tw = textW(n), x0 = x + .5 - (pw + 1 + tw) / 2;
  gunPic(k, x0 + pw / 2, y, K['1']); text(n, x0 + pw + 1, y - 4, K['1']);
}
const DROP_IDS = Object.keys(DROPS);
let dropMeter = 0, dropNeed = .8, dropAt = 0;
const DROP_GAP = 10;            // seconds between two bonuses from kills: a long wave must not bury the ship in power-ups

function pickDrop() {
  if (D.cursed && chance(D.cursed)) return pick(['shrink', 'fast', 'drain', 'jam']);
  let tot = 0;
  const pool = [];
  for (const id of DROP_IDS) {
    const d = DROPS[id];
    if (d.c == 'c') continue;
    let w = d.w;
    if (id == 'repair') w *= P.hp < 50 ? 3 : P.hp > 90 ? .3 : 1;
    if (id == 'multi' && balls.length > 5) w *= .2;
    if (id == 'life') w *= P.perk.revive < 2 ? 2 : P.perk.revive < 5 ? .7 : 0;      // rare, and rarer still while lives are plenty
    if (id == 'star' && !P.wpn) w *= .4;
    if (!w) continue;
    if (d.k == 'bp' && P.barrels >= MAX_PERM_BARRELS) continue;
    if (drops.some(o => o.id == id)) w *= .15;
    pool.push([id, w]); tot += w;
  }
  let r = random() * tot;
  for (const [id, w] of pool) if ((r -= w) <= 0) return id;
  return 'multi';
}
// every kill feeds a meter; a drop appears when it fills — steady, never streaky
function maybeDrop(x, y, p) {
  dropMeter += p * D.drop * P.st.luck;
  if (dropMeter < dropNeed) return;
  if (runT < dropAt) { dropMeter = dropNeed; return; }      // too soon after the last one: the next kill once the gap is over pays out
  dropMeter = 0; dropNeed = rnd(.8, 1.3); dropAt = runT + DROP_GAP;
  spawnDrop(x, y, pickDrop());
}
function spawnDrop(x, y, id) {
  drops.push({ x: clamp(x, 8, W - 8), y, vx: rnd(-14, 14), vy: -30, id, t: 0, dead: false });
  sfx('spawn');
}
function dropsStep(dt) {
  const py = padY(), haul = waveState == 4 && !P.dead;
  for (const d of drops) {
    d.t += dt;
    if (haul && DROPS[d.id].c != 'c') {              // the round is over: whatever is still out there flies to the ship by itself
      const dx = P.x - d.x, dy = py - d.y, q = hypot(dx, dy) || 1, v = d.hv = min(460, (d.hv || 140) + 900 * dt);
      if (q < 7 + v * dt) { d.dead = true; collect(d); continue; }
      d.x += dx / q * v * dt; d.y += dy / q * v * dt;
      if (chance(dt * 30)) part(d.x, d.y, rnd(-8, 8), rnd(-8, 8), .25, '7fb9', 1, 0, 0);
      continue;
    }
    grav(d.x, d.y);
    d.vx += GX * dt * .5; d.vy += (GY * .5 + 70) * dt;
    if (P.perk.pull && !P.dead) { const dx = P.x - d.x, dy = py - d.y, q = hypot(dx, dy) || 1; if (q < 130) { d.vx += dx / q * 260 * dt; d.vy += dy / q * 200 * dt; } }
    const k = 1 - min(1, dt * 1.6); d.vx *= k;
    if (d.vy > 46) d.vy = 46;
    d.x += d.vx * dt; d.y += d.vy * dt;
    if (d.x < 6) { d.x = 6; d.vx = abs(d.vx); } else if (d.x > W - 6) { d.x = W - 6; d.vx = -abs(d.vx); }
    if (holeAt(d.x, d.y)) { d.dead = true; sparks(d.x, d.y, 6, '7n', 40, .3); continue; }
    if (!P.dead && abs(d.x - P.x) < P.w / 2 + 5 && abs(d.y - py) < 7) { d.dead = true; collect(d); continue; }
    if (d.y > H - 20 || d.t > 25) d.dead = true;
  }
}
// nothing is left behind when the round ends: the stragglers are taken aboard as they are
function dropsHaul() { for (const d of drops) if (!d.dead && DROPS[d.id].c != 'c') { d.dead = true; collect(d); } }
function collect(d) {
  const id = d.id, cat = DROPS[id].c, y = padY() - 14;
  ringFx(P.x, padY(), 4, 80, .25, K[cat == 'w' || cat == 'g' ? 'n' : cat == 'u' ? 'b' : '6']);
  glowFx(P.x, padY(), 16, K[cat == 'w' || cat == 'g' ? 'm' : cat == 'u' ? 'a' : '5'], .3);
  score += 25;
  if (cat == 'g') {
    const u = DROPS[id];
    if (u.k == 'bp') P.barrels = min(MAX_PERM_BARRELS, P.barrels + u.n);
    else {                                           // timed boosts multiply: x2 on top of x3 is x6, and the clock is extended
      const m = u.k == 'bx' ? 'bmul' : 'rmul', t = m + 'T';
      P[m] = min(u.k == 'bx' ? MAX_BMUL : MAX_RMUL, (P[t] > 0 ? P[m] : 1) * u.n);
      P[t] = min(30, P[t] + (u.k == 'bx' ? 12 : 10));
    }
    popup(P.x, y, T('g_' + u.k) + (u.k == 'bp' ? u.n : P[u.k == 'bx' ? 'bmul' : 'rmul']), K[GUN_COL[u.k]]);
    sfx('wpn', u.k == 'rx' ? 1.3 : 1); ringFx(P.x, padY(), 6, 110, .3, K[GUN_COL[u.k]], 1);
    return;
  }
  if (cat == 'w') {
    giveWeapon(id);
    popup(P.x, y, T('w_' + id) + (P.wpn.lvl > 1 ? ' ' + '★'.repeat(P.wpn.lvl) : ''), K.n);
    sfx('wpn');
    return;
  }
  if (cat == 'c') {
    popup(P.x, y, T('c_' + id), K['6']); sfx('bad'); aberr(3);
    if (id == 'shrink') P.shrink = 12;
    else if (id == 'fast') P.fast = 10;
    else if (id == 'jam') P.jam = 5;
    else P.hp = max(1, P.hp - 12);
    return;
  }
  if (id == 'life') { P.perk.revive++; popup(P.x, y, '+1 ♥', K.i, 1); sfx('wpn', 1.4); ringFx(P.x, padY(), 4, 90, .3, K.i, 1); return; }
  if (id == 'coin') { const n = coinPurse(); meta.coins += n; saveMeta(); payBlink = .3; popup(P.x, y, '+' + n + ' ¤', K.o); sfx('pick', 1.6); return; }
  if (id == 'star') {                                // the special weapon one star up and full; with none aboard, a new one
    giveWeapon(P.wpn ? P.wpn.id : pick(DROP_IDS.filter(k => DROPS[k].c == 'w')));
    popup(P.x, y, T('w_' + P.wpn.id) + ' ' + '★'.repeat(P.wpn.lvl), K.n); sfx('wpn', 1.2);
    return;
  }
  popup(P.x, y, T('b_' + id), K.b); sfx('pick');
  if (id == 'multi') splitBalls();
  else if (id == 'wide') { P.wk = min(2.3, (P.wide > 0 ? P.wk : 1) * 1.4); P.wide = min(40, P.wide + 18); }
  else if (id == 'magnet') P.magnet = 16;
  else if (id == 'fire') for (const b of balls) igniteBall(b);
  else if (id == 'shield') P.shield = min(3, P.shield + 2);
  else if (id == 'repair') P.hp = min(P.max, P.hp + 30);
  else if (id == 'slow') P.slow = 7;
  else if (id == 'x2') { P.smul = min(MAX_SMUL, (P.x2 > 0 ? P.smul : 1) * 2); P.x2 = min(40, P.x2 + 16); popup(P.x, y - 9, '×' + P.smul, K.n); }
  else if (id == 'drone') P.droneT = min(45, P.droneT + 20);
  else if (id == 'smart') smartBomb();
  else if (id == 'power') P.pow = min(24, P.pow + 8);
  else if (id == 'ghost') P.ghost = min(15, P.ghost + 5);
  else if (id == 'heavy') P.heavy = min(30, P.heavy + 10);
  else if (id == 'reload') { for (const s of mguns) { s.ammo = s.cap; s.rt = 0; } P.reload = min(24, P.reload + 8); ringFx(P.x, padY(), 6, 110, .3, K.r, 1); }
  else if (id == 'emp') {
    for (const e of eshots) { e.dead = true; part(e.x, e.y, 0, -30, .3, '7fed', 1); }
    P.emp = min(12, P.emp + 4);
    ringFx(P.x, padY(), 6, 300, .6, K.e, 1); flash(.25, [.6, .85, 1]); sfx('zap', .6);
  }
}
const coinPurse = () => min(12, 3 + roundN);        // what a purse holds: a little more each round
// shockwave: one ring of force across the whole field
function smartBomb() {
  const x = P.x, y = padY();
  for (const e of eshots) { e.dead = true; part(e.x, e.y, 0, -30, .3, '7ji', 1); }
  for (let i = solids.length; i--;) { const s = solids[i]; if (!s.dead && !s.inv && !s.ghost) damage(s, s.hp > 50 ? 12 : 4, P); }
  for (let i = 0; i < 3; i++) later(i * .1, () => { shock(x, y, 1.3 - i * .3, 260); ringFx(x, y, 6, 330 - i * 70, .7, K[i ? 'b' : '7'], 1); });
  flash(.4, [.7, 1, .95]); zoomPunch(x, y, .08); shake(5); aberr(3); sfx('boom2', 1.2); sfx('rail', .8);
}
function drawDrops() {
  for (const d of drops) {
    const u = DROPS[d.id], cat = u.c, x = d.x, y = d.y + sin(d.t * 6) * 1, bl = floor(d.t * 5) % 2;
    if (cat == 'g') {                                // gun upgrade: a wide plate with what it does written on it
      gunPlate(u.k, x, y, u.n, bl);
      glow(x, y, 7, K[GUN_COL[u.k]], .6);
      continue;
    }
    spr(cat == 'w' ? 'chipW' : cat == 'u' ? 'chipU' : 'chipC', x, y, bl);
    spr(cat == 'c' ? 'i_skull' : 'i_' + d.id, x, y);
    glow(x, y, 6, K[cat == 'w' ? 'l' : cat == 'u' ? '9' : '4'], .6);
  }
}
