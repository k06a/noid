// ---------- world state, collision, gravity, damage, score ----------
let balls = [], shots = [], eshots = [], foes = [], solids = [], bodies = [], drops = [], stations = [], orbits = [], looseParts = [];
let boss = null;
let score = 0, combo = 0, comboT = 0, maxCombo = 0, kills = 0, roundN = 1, waveN = 0, runT = 0;
let D = null, sector = null;       // active difficulty modifiers / chosen sector card
const TOPY = 13;                   // playfield ceiling (HUD above)
const lossY = () => H - 27;        // the force barrier: no ball gets below this line (player.js)
const padY = () => P.y;                      // the ship flies inside a band above the bottom console
const padLow = () => H - 40, padHigh = () => H - 138;

function clearWorld() {
  balls = []; shots = []; eshots = []; foes = []; solids = []; bodies = []; drops = []; stations = []; orbits = []; looseParts = [];
  boss = null; mshots = [];
  ptc.length = pops.length = ringsFx.length = bolts.length = glows.length = timers.length = 0;
}

// ---- gravity field: sum over celestial bodies (and anything else that registers a well) ----
let GX = 0, GY = 0;
const HOLE_BOOST_R = 3, HOLE_BOOST_MAX = 7;
function grav(x, y) {
  GX = GY = 0;
  for (let i = 0; i < bodies.length; i++) {
    const o = bodies[i];
    if (!o.gm) continue;
    const dx = o.x - x, dy = o.y - y, d2 = dx * dx + dy * dy, R = o.range;
    if (d2 > R * R) continue;
    const d = sqrt(d2) + .01;
    let f = o.gm * (1 - d / R) / (d2 + o.soft) * o.gk;
    // a black hole is not a heavy planet: close to the horizon its pull climbs far steeper than 1/d²
    // (a Paczyński–Wiita style boost), so it barely changes the far field but grips hard up close
    if (o.kind == 'hole') f *= min(HOLE_BOOST_MAX, 1 + (HOLE_BOOST_R * o.r / d) ** 2);
    GX += dx / d * f; GY += dy / d * f;
  }
}

// Bullets that stray close to a black hole are caught: their radial speed bleeds away, they circle
// it faster and faster and slowly sink in. Returns true while the bullet is in the hole's grip.
function holeCapture(s, dt) {
  for (let i = 0; i < bodies.length; i++) {
    const h = bodies[i];
    if ((h.kind != 'hole' && h.kind != 'nova') || h.gk <= .2) continue;
    const dx = s.x - h.x, dy = s.y - h.y, d2 = dx * dx + dy * dy, rc = h.r * 6.2;
    if (d2 > rc * rc) continue;
    const d = sqrt(d2) || 1, rx = dx / d, ry = dy / d, sp = min(hypot(s.vx, s.vy), s.v0 * 1.3) || 1;
    let vr = s.vx * rx + s.vy * ry, vt = -s.vx * ry + s.vy * rx;
    if (abs(vt) < sp * .1 && vr < 0) return false;                 // aimed at the centre: falls straight in
    vr += (-9 - vr) * min(1, dt * 26 * (1 - d / rc));
    vr = clamp(vr, -sp, sp);
    vt = (vt < 0 ? -1 : 1) * sqrt(max(0, sp * sp - vr * vr));
    s.vx = vr * rx - vt * ry; s.vy = vr * ry + vt * rx;
    return true;
  }
  return false;
}
// the field got wider / narrower (rotation, window resize): keep everything centred
function worldShift(dx) {
  for (const a of [balls, shots, eshots, foes, drops, looseParts, ptc, pops, ringsFx, glows]) for (const o of a) o.x += dx;
  const seen = new Set();
  for (const b of bodies) {
    b.x += dx;
    if (b.bx !== undefined) b.bx += dx;
    if (b.wander) b.wander.x += dx;
    if (b.orb && b.orb.c.kind === undefined && !seen.has(b.orb.c)) { seen.add(b.orb.c); b.orb.c.bx += dx; }
  }
  for (const st of stations) st.bx += dx;
  for (const f of formations) f.x += dx;
  P.x += dx;
}

// ---- circle vs solid (box: hw/hh, circle: r). On hit: normal in CNX/CNY, depth in CPEN ----
let CNX = 0, CNY = 0, CPEN = 0, CORNER = false;
function hitTest(x, y, r, s) {
  const dx = x - s.x, dy = y - s.y;
  CORNER = false;
  if (s.r) {
    const rr = r + s.r, d2 = dx * dx + dy * dy;
    if (d2 >= rr * rr) return false;
    const d = sqrt(d2) || .001;
    CNX = dx / d; CNY = dy / d; CPEN = rr - d;
    return true;
  }
  const ax = abs(dx) - s.hw, ay = abs(dy) - s.hh;
  if (ax >= r || ay >= r) return false;
  const sx = dx < 0 ? -1 : 1, sy = dy < 0 ? -1 : 1;
  if (ax <= 0 && ay <= 0) {
    if (ax > ay) { CNX = sx; CNY = 0; CPEN = r - ax; } else { CNX = 0; CNY = sy; CPEN = r - ay; }
    return true;
  }
  if (ax <= 0) { CNX = 0; CNY = sy; CPEN = r - ay; return true; }
  if (ay <= 0) { CNX = sx; CNY = 0; CPEN = r - ax; return true; }
  const d2 = ax * ax + ay * ay;
  if (d2 >= r * r) return false;
  const d = sqrt(d2);
  CNX = sx * ax / d; CNY = sy * ay / d; CPEN = r - d; CORNER = true;
  return true;
}

// every damageable thing has: hp, T (type object with kill/hurt/draw), optional sh (bubble), shd (generator cover)
function damage(s, dmg, src) {
  if (s.dead || s.inv) return 0;
  if (s.num && src && !s.open) { s.flash = .04; if (chance(.4)) part(s.x + rnd(-s.hw, s.hw), s.y + s.hh, rnd(-20, 20), rnd(10, 40), .2, '7ut', 1); return 0; }      // numbers only yield to arithmetic (an inequality with its shield open is the exception)
  if (s.shd) { s.flash = .07; sfx('zap'); return 0; }
  if (s.sh > 0) {
    s.sh -= dmg; s.flash = .08; sfx('zap');
    if (s.sh <= 0) { ringFx(s.x, s.y, 6, 60, .25, K.b); sparks(s.x, s.y, 8, 'fbea9', 60, .4); }
    return 0;
  }
  s.hp -= dmg; s.flash = .09;
  if (s.hp <= 0) { s.dead = true; s.T.kill(s, src); }
  else if (s.T.hurt) s.T.hurt(s, src);
  return 1;
}
// area damage
function blast(x, y, R, dmg, src) {
  if (src == P) { R *= P.st.rad; dmg *= dmgK(); }
  for (let i = solids.length; i--;) {
    const s = solids[i];
    if (s.dead || s.inv || s.ghost) continue;
    const dx = s.x - x, dy = s.y - y, ext = s.r || max(s.hw, s.hh);
    if (dx * dx + dy * dy < (R + ext) * (R + ext)) damage(s, dmg, src);
  }
}

function award(pts, x, y, kill = true) {
  if (kill) {
    combo = min(99, combo + 1); comboT = 2.8; kills++;
    if (combo > maxCombo) maxCombo = combo;
    if (combo % 10 == 0) { popup(x, y - 8, 'COMBO ×' + combo, K.i); sfx('combo', 1 + combo / 60); }
  }
  const m = (1 + min(combo, 60) * .08) * (D ? D.score : 1) * (P.x2 > 0 ? P.smul : 1) * P.perk.score;
  const v = round(pts * m / 5) * 5;
  score += v;
  if (pts >= 150) popup(x, y, '+' + v, K.n);
}
// alive things that must go before the wave counts as cleared
function reqLeft() {
  let n = 0;
  for (let i = 0; i < foes.length; i++) if (!foes[i].dead && !foes[i].noreq) n++;
  for (let i = 0; i < solids.length; i++) { const s = solids[i]; if (s.req && !s.dead) n++; }
  return n;
}
function nearestTarget(x, y, maxD, skip) {
  let best = null, bd = maxD * maxD;
  for (let i = 0; i < solids.length; i++) {
    const s = solids[i];
    if (s.dead || s.inv || s.ghost || s.shd || (skip && skip.has(s))) continue;
    const dx = s.x - x, dy = s.y - y, d = dx * dx + dy * dy;
    if (d < bd) { bd = d; best = s; }
  }
  return best;
}
