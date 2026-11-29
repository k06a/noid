// ---------- bonuses: fall out of enemies and structures, and yes, gravity bends them too ----------
// c: w weapon, u utility, c cursed (only with the "glitch" modifier). w: weight.
const DROPS = {
  twin: { c: 'w', w: 10 }, spread: { c: 'w', w: 10 }, laser: { c: 'w', w: 7 }, missile: { c: 'w', w: 7 },
  plasma: { c: 'w', w: 6 }, arc: { c: 'w', w: 6 }, rail: { c: 'w', w: 5 }, nova: { c: 'w', w: 3 },
  multi: { c: 'u', w: 11 }, wide: { c: 'u', w: 8 }, magnet: { c: 'u', w: 4 }, fire: { c: 'u', w: 6 },
  shield: { c: 'u', w: 7 }, repair: { c: 'u', w: 6 }, slow: { c: 'u', w: 4 }, x2: { c: 'u', w: 5 },
  shrink: { c: 'c', w: 1 }, fast: { c: 'c', w: 1 }, drain: { c: 'c', w: 1 }, jam: { c: 'c', w: 1 },
};
const DROP_IDS = Object.keys(DROPS);
let dropMeter = 0, dropNeed = .6;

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
    if (drops.some(o => o.id == id)) w *= .15;
    pool.push([id, w]); tot += w;
  }
  let r = random() * tot;
  for (const [id, w] of pool) if ((r -= w) <= 0) return id;
  return 'multi';
}
// every kill feeds a meter; a drop appears when it fills — steady, never streaky
function maybeDrop(x, y, p) {
  dropMeter += p * D.drop;
  if (dropMeter < dropNeed) return;
  dropMeter = 0; dropNeed = rnd(.75, 1.3);
  spawnDrop(x, y, pickDrop());
}
function spawnDrop(x, y, id) {
  drops.push({ x: clamp(x, 8, W - 8), y, vx: rnd(-14, 14), vy: -30, id, t: 0, dead: false });
  sfx('spawn');
}
function dropsStep(dt) {
  const py = padY();
  for (const d of drops) {
    d.t += dt;
    grav(d.x, d.y);
    d.vx += GX * dt * .5; d.vy += (GY * .5 + 70) * dt;
    const k = 1 - min(1, dt * 1.6); d.vx *= k;
    if (d.vy > 46) d.vy = 46;
    d.x += d.vx * dt; d.y += d.vy * dt;
    if (d.x < 6) { d.x = 6; d.vx = abs(d.vx); } else if (d.x > W - 6) { d.x = W - 6; d.vx = -abs(d.vx); }
    if (holeAt(d.x, d.y)) { d.dead = true; sparks(d.x, d.y, 6, '7n', 40, .3); continue; }
    if (!P.dead && abs(d.x - P.x) < P.w / 2 + 5 && abs(d.y - py) < 7) { d.dead = true; collect(d); continue; }
    if (d.y > H - 20 || d.t > 25) d.dead = true;
  }
}
function collect(d) {
  const id = d.id, cat = DROPS[id].c, y = padY() - 14;
  ringFx(P.x, padY(), 4, 80, .25, K[cat == 'w' ? 'n' : cat == 'u' ? 'b' : '6']);
  glowFx(P.x, padY(), 16, K[cat == 'w' ? 'm' : cat == 'u' ? 'a' : '5'], .3);
  score += 25;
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
  popup(P.x, y, T('b_' + id), K.b); sfx('pick');
  if (id == 'multi') splitBalls();
  else if (id == 'wide') P.wide = 20;
  else if (id == 'magnet') P.magnet = 16;
  else if (id == 'fire') for (const b of balls) igniteBall(b);
  else if (id == 'shield') P.shield = min(3, P.shield + 2);
  else if (id == 'repair') P.hp = min(P.max, P.hp + 30);
  else if (id == 'slow') P.slow = 7;
  else if (id == 'x2') P.x2 = 20;
}
function drawDrops() {
  for (const d of drops) {
    const cat = DROPS[d.id].c, x = d.x, y = d.y + sin(d.t * 6) * 1;
    spr(cat == 'w' ? 'chipW' : cat == 'u' ? 'chipU' : 'chipC', x, y, floor(d.t * 5) % 2);
    spr(cat == 'c' ? 'i_skull' : 'i_' + d.id, x, y);
    glow(x, y, 6, K[cat == 'w' ? 'l' : cat == 'u' ? '9' : '4'], .6);
  }
}
