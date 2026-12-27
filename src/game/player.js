// ---------- the ship (paddle) and the balls ----------
const P = { x: W / 2, y: H - 40, w: 28, vx: 0, vy: 0, hp: 100, max: 100, wpn: null, cd: 0, inv: 0, wide: 0, magnet: 0, shield: 0, slow: 0, x2: 0, jam: 0, shrink: 0, fast: 0, squash: 0, muz: 0, dead: false, beam: null, serving: false, barrels: 1, bmul: 1, bmulT: 0, rmul: 1, rmulT: 0, smul: 1, wk: 1, droneT: 0, pow: 0, ghost: 0, reload: 0, heavy: 0, emp: 0 };
let godMode = false, windX = 0;

// what boss capsules have given this run: multipliers and switches that outlive rounds
const newPerks = () => ({ rate: 1, wide: 1, drones: 0, score: 1, balls: 0, guard: 0, bdmg: 0, fire: 0, wl: 0, dmg: 1, revive: 0, dodge: 0, pull: 0, caps: 0, plong: 1, regen: 0, horizon: 0 });
const dmgK = () => P.st.dmg * P.perk.dmg * (P.pow > 0 ? 2 : 1);      // everything the ship throws is scaled by this
P.perk = newPerks();
P.st = { rate: 1, dmg: 1, rad: 1, luck: 1, wide: 1, hull: 100, brl: 1 };      // from the ship and its artifacts, see hangar.js
P.ship = 0;
function resetPlayer() {
  P.perk = newPerks();
  Object.assign(P, { x: W / 2, y: H - 40, w: 28, vx: 0, vy: 0, hp: 100, max: 100, wpn: null, cd: 0, inv: 0, wide: 0, magnet: 0, shield: 0, slow: 0, x2: 0, jam: 0, shrink: 0, fast: 0, squash: 0, muz: 0, dead: false, beam: null, serving: false, barrels: 1, bmul: 1, bmulT: 0, rmul: 1, rmulT: 0, smul: 1, wk: 1, droneT: 0, pow: 0, ghost: 0, reload: 0, heavy: 0, emp: 0 });
  P.saves = 0;                                // rescue puzzles solved this run: each one makes the next harder
  P.perk.revive = START_LIVES - 1;            // spare lives: losing the hull costs one and brings the ship back whole
  const st = P.st = loadoutStats();
  P.ship = meta.ship;
  P.max = P.hp = st.hull;
  P.barrels = min(MAX_PERM_BARRELS, st.brl);
}
const START_LIVES = 3;
const wideK = () => W / 180;                 // how much wider than the narrowest field we are
const ballSpeed = () => (150 + min(80, (roundN - 1) * 5)) * D.ball * (P.fast > 0 ? 1.35 : 1) * pow(wideK(), .25);

function paddleFrame(dt) {
  if (P.dead) return;
  const ox = P.x, oy = P.y;
  if (inp.mx != null) { P.x += (inp.mx - P.x) * min(1, dt * 28); if (inp.my != null) P.y += (inp.my - P.y) * min(1, dt * 28); }
  P.x += inp.dx + inp.kx * 240 * wideK() * dt;
  P.y += inp.dy + inp.ky * 190 * dt;
  const hw = P.w / 2 + 1;
  P.x = clamp(P.x, hw, W - hw);
  P.y = clamp(P.y, padHigh(), padLow());
  P.vx = lerp(P.vx, (P.x - ox) / max(dt, .004), .4);
  P.vy = lerp(P.vy, (P.y - oy) / max(dt, .004), .4);
}
// collected power-ups run down three times slower than the clock; mishaps do not
const PWR_SLOW = 3;
function paddleStep(dt) {
  for (const k of ['inv', 'jam', 'shrink', 'fast', 'squash', 'muz']) if (P[k] > 0) P[k] = max(0, P[k] - dt);
  for (const k of ['wide', 'magnet', 'slow', 'x2', 'bmulT', 'rmulT', 'droneT', 'pow', 'ghost', 'reload', 'heavy', 'emp']) if (P[k] > 0) P[k] = max(0, P[k] - dt / (PWR_SLOW * P.perk.plong));
  if (P.perk.regen && !P.dead) P.hp = min(P.max, P.hp + P.perk.regen * dt);
  const tw = 28 * pow(wideK(), .5) * D.pad * P.st.wide * P.perk.wide * (P.wide > 0 ? P.wk : 1) * (P.shrink > 0 ? .62 : 1);
  P.w += (tw - P.w) * min(1, dt * 8);
}

function newBall(x, y, vx, vy) {
  const b = { x, y, vx, vy, r: 2.2, stuck: false, off: 0, auto: 0, fire: 0, idle: 0, flat: 0, nog: 0, noorb: 0, boost: 0, orb: null, trail: [], dead: false };
  balls.push(b);
  return b;
}
function serveBall() {
  P.serving = false;
  if (P.dead) return;
  const b = newBall(P.x, P.y - 6, 0, 0);
  b.stuck = true; b.off = 0;
  launchBall(b);                              // no waiting on the ship: the ball only sticks with the magnet power-up
  for (let i = 0; i < P.perk.balls && balls.length < 10; i++) { const a2 = (i % 2 ? 1 : -1) * (.35 + .2 * (i >> 1)), sp = ballSpeed(); newBall(b.x, b.y, sin(a2) * sp, -cos(a2) * sp); }
  ringFx(b.x, b.y, 2, 60, .25, K.b); glowFx(b.x, b.y, 10, K.a, .3);
}
function launchBall(b) {
  const a = clamp(b.off / (P.w / 2), -1, 1) * .5 + rnd(-.18, .18), s = ballSpeed();
  b.stuck = false;
  b.vx = sin(a) * s; b.vy = -cos(a) * s;
  sfx('launch');
}
function launchAll() { let n = 0; for (const b of balls) if (b.stuck) { launchBall(b); n++; } return n; }
function igniteBall(b) {
  if (b.fire <= 0) { sfx('ignite'); popup(b.x, b.y - 6, T('ignite'), K.m); ringFx(b.x, b.y, 2, 50, .25, K.n); }
  b.fire = max(b.fire, 7);
}
function splitBalls() {
  for (const b of balls.slice()) {
    if (balls.length >= 10) break;
    const s = ballSpeed();
    let vx = b.vx, vy = b.vy;
    if (b.stuck) { vx = 0; vy = -s; }
    for (const da of [-.45, .45]) {
      if (balls.length >= 10) break;
      const cs = cos(da), sn = sin(da);
      const n = newBall(b.x, b.y, vx * cs - vy * sn, vx * sn + vy * cs);
      n.fire = b.fire;
    }
    if (b.stuck) launchBall(b);
  }
}

// a corner hit on a station module that has a neighbour is really a flat wall: fix the normal
function seamFix(s) {
  const sx = CNX < 0 ? -1 : 1, sy = CNY < 0 ? -1 : 1;
  const cx = s.x + sx * s.hw, cy = s.y + sy * s.hh;
  const hN = s.st.partAt(cx + sx * 5, cy - sy * 5), vN = s.st.partAt(cx - sx * 5, cy + sy * 5);
  if (hN && !vN) { CNX = 0; CNY = sy; } else if (vN && !hN) { CNX = sx; CNY = 0; }
}

function ballStep(b, dt) {
  if (b.stuck) {
    b.x = clamp(P.x + b.off, 3, W - 3); b.y = padY() - 3 - b.r;
    if ((b.auto -= dt) <= 0 || P.dead || P.magnet <= 0) launchBall(b);
    return;
  }
  b.idle += dt;
  if (P.perk.fire) b.fire = max(b.fire, .5);
  if (b.fire > 0) b.fire -= dt / PWR_SLOW;
  if (b.noorb > 0) b.noorb -= dt;
  if (b.boost > 0) b.boost -= dt;
  const o = b.orb;
  if (o && (o.h.dead || o.h.gk <= .2)) b.orb = null;
  if (b.orb) {
    // captured by a black hole: spiral in to the periapsis, swing round, then peel away
    const h = o.h, u = (o.t += dt) / o.T, sp = ballSpeed() * 1.3;
    const k = u < .3 ? 1 - smooth(u / .3) : u > .72 ? smooth((u - .72) / .28) : 0;
    const R = o.Rp + ((u < .3 ? o.R0 : o.R1) - o.Rp) * k;
    o.a += o.dir * sp / R * dt;
    const nx = h.x + cos(o.a) * R, ny = h.y + sin(o.a) * R;
    b.vx = (nx - b.x) / dt; b.vy = (ny - b.y) / dt;
    b.x = nx; b.y = ny; b.idle = 0;
    if (u >= 1) releaseBall(b, 1.15);
  } else {
    if (b.nog > 0) b.nog -= dt;
    else { grav(b.x, b.y); b.vx += GX * dt; b.vy += GY * dt; }
    b.vx += windX * dt;
    // keep the speed near its target: gravity may bend and briefly boost, never stall
    const sp = hypot(b.vx, b.vy) || 1, tg = ballSpeed() * (b.fire > 0 ? 1.12 : 1) * (1 + .75 * clamp(b.boost / 1.2, 0, 1));
    const ns = clamp(sp + (tg - sp) * min(1, dt * 2.5), tg * .6, tg * 1.9);
    b.vx *= ns / sp; b.vy *= ns / sp;
    if (abs(b.vy) < ns * .14) { if ((b.flat += dt) > .6) { b.vy += (b.vy < 0 ? -1 : 1) * ns * .3; b.flat = 0; } } else b.flat = 0;
    if (b.idle > 11) {                          // going nowhere: cut it loose towards the ship
      b.idle = 5; b.nog = 2.5;
      const a = rnd(-.6, .6);
      b.vx = sin(a) * ns; b.vy = cos(a) * ns;
      ringFx(b.x, b.y, 3, 40, .3, K.b);
    }
    b.x += b.vx * dt; b.y += b.vy * dt;
  }

  if (b.x < b.r + 1) { b.x = b.r + 1; if (b.vx < 0) { b.vx = -b.vx; sfx('wall'); if (b.orb) releaseBall(b, 1); } }
  else if (b.x > W - b.r - 1) { b.x = W - b.r - 1; if (b.vx > 0) { b.vx = -b.vx; sfx('wall'); if (b.orb) releaseBall(b, 1); } }
  if (b.y < TOPY + b.r) { b.y = TOPY + b.r; if (b.vy < 0) { b.vy = -b.vy; sfx('wall'); if (b.orb) releaseBall(b, 1); } }

  const py = padY();
  if (b.vy > 0 && !P.dead && b.y + b.r >= py - 3 && b.y - b.r <= py + 2 && abs(b.x - P.x) <= P.w / 2 + b.r) {
    b.idle = 0; P.squash = .1;
    b.y = py - 3 - b.r;
    if (P.magnet > 0) { b.stuck = true; b.off = b.x - P.x; b.auto = 5; sfx('click'); }
    else {
      const a = clamp((b.x - P.x) / (P.w / 2), -1, 1) * 1.05, s = hypot(b.vx, b.vy);
      b.vx = sin(a) * s + P.vx * .1; b.vy = -cos(a) * s;
      if (P.vy < -45) { b.boost = max(b.boost, min(1.3, -P.vy / 220)); ringFx(b.x, py - 3, 2, 80, .2, K.f); }      // smash: hit it on the way up
      sfx('pad', 1 + abs(a) * .2);
    }
    sparks(b.x, py - 3, 4, 'fbea9', 45, .25);
    return;
  }
  if (b.y + b.r > lossY()) barrierBounce(b);
  if (!b.orb) for (let i = 0; i < bodies.length; i++) {
    const h = bodies[i];
    if (h.kind != 'hole' || h.gk <= .2) continue;
    const dx = b.x - h.x, dy = b.y - h.y, d2 = dx * dx + dy * dy, rc = h.r * 4.6;
    if (d2 < (h.r + 1.5) * (h.r + 1.5)) { punchThrough(b, h); return; }       // dead centre: straight through
    if (d2 > rc * rc || b.noorb > 0) continue;
    const sp = hypot(b.vx, b.vy) || 1, ux = b.vx / sp, uy = b.vy / sp;
    const imp = abs(dx * uy - dy * ux);                                         // how far off-centre the ball is aimed
    if (dx * ux + dy * uy >= 0 || imp < h.r * 1.2) continue;                    // leaving, or on course for the centre
    const R0 = sqrt(d2), Rp = clamp(imp * .8, h.r * 2, rc * .72), R1 = rc * 1.2, turns = rnd(1.1, 1.7);
    b.orb = { h, t: 0, a: atan2(dy, dx), dir: dx * b.vy - dy * b.vx < 0 ? -1 : 1, R0, Rp, R1, T: turns * TAU * ((R0 + Rp) * .15 + Rp * .42 + (Rp + R1) * .14) / (ballSpeed() * 1.3) };
    sfx('suck', 1.4, .5);
    break;
  }
  for (let i = 0; i < solids.length; i++) {
    const s = solids[i];
    if (s.dead || s.ghost || !hitTest(b.x, b.y, b.r, s)) continue;
    if (CORNER && s.cw && !s.loose) seamFix(s);
    const nx = CNX, ny = CNY, pen = CPEN;
    if (s.kind == 'star') igniteBall(b);
    if (b.fire > 0 && !s.inv && !s.shd && !(s.sh > 0)) {      // fireball burns straight through what it kills
      damage(s, 3, b); b.idle = 0;
      if (s.dead) continue;
    } else if (damage(s, (b.boost > 0 ? 2 : 1) + P.perk.bdmg + (P.heavy > 0 ? 1 : 0), b)) b.idle = 0;
    b.x += nx * pen; b.y += ny * pen;
    const dn = b.vx * nx + b.vy * ny;
    if (dn < 0) { b.vx -= 2 * dn * nx; b.vy -= 2 * dn * ny; }
    if (b.orb) releaseBall(b, 1);
    if (s.body) {                              // planets and stars: a clean, springy bounce
      b.nog = .45; b.idle = min(b.idle, 4);
      sfx('wall', .7); ringFx(b.x - nx * b.r, b.y - ny * b.r, 1, 45, .2, K.f);
      sparks(b.x - nx * b.r, b.y - ny * b.r, 5, s.kind == 'star' ? '7onml' : 'vfuts', 55, .3);
    } else if (s.inv) sfx('wall', .7);
    break;
  }
}

// ---- the force barrier: a field right across the bottom of the screen. No ball ever gets past it, so keeping the
// ball in play is not a job any more: the ship is free to aim, to dodge and to do the sums, and a catch is a choice
// (it still steers the ball, and a smash still boosts it). A charge (the BARRIER power-up) makes the field kick: the
// next ball that touches it leaves boosted, faster and hitting harder.
const barFx = [];      // ripples where a ball struck: [x, when, charged]
function barrierBounce(b) {
  const ly = lossY();
  b.y = ly - b.r;
  if (b.vy > 0) b.vy = -b.vy;
  if (b.orb) releaseBall(b, 1);
  const ch = P.shield > 0;
  if (ch) {
    P.shield--; b.boost = max(b.boost, 1.6); b.idle = 0;
    sfx('shield'); ringFx(b.x, ly, 2, 70, .3, K.b); glowFx(b.x, ly, 14, K.b, .3);
  } else { sfx('wall', .8); glowFx(b.x, ly, 8, K.a, .2); }
  sparks(b.x, ly, ch ? 8 : 4, b.fire > 0 ? 'onmlk' : 'fbea9', 45, .25);
  if (barFx.length < 12) barFx.push([b.x, timeNow, ch]);
}
function drawBarrier() {
  const ly = lossY(), ch = P.shield > 0, ph = floor(timeNow * (ch ? 10 : 3));      // the last row above the console
  // a quiet dashed line with a pulse running along it; charged, it burns bright
  for (let i = 0; i < W; i += 4) { g.fillStyle = K[(i / 4 + ph) % (ch ? 3 : 8) ? (ch ? 'b' : 'a') : (ch ? '7' : 'b')]; g.fillRect(i, ly, 3, 1); }
  if (P.shield > 1) { g.fillStyle = K['9']; for (let i = 2; i < W; i += 4) g.fillRect(i, ly - 2, 2, 1); }
  glowRect(0, ly, W, 1, K.a, ch ? .7 : .35);
  // a hit runs out both ways along the field
  for (let i = barFx.length; i--;) {
    const f = barFx[i], u = (timeNow - f[1]) / .35;
    if (u >= 1 || u < 0) { barFx.splice(i, 1); continue; }
    const d = round(u * 26), w = max(1, round(5 * (1 - u)));
    g.fillStyle = K[u < .4 ? '7' : f[2] ? 'f' : 'b'];
    g.fillRect(round(f[0]) - d - w, ly, w, 1); g.fillRect(round(f[0]) + d, ly, w, 1);
    if (u < .3) g.fillRect(round(f[0]) - 2, ly - 1, 5, 1);
    glowRect(round(f[0]) - d - w, ly - 1, 2 * (d + w), 3, f[2] ? K.f : K.b, .5 * (1 - u));
  }
}

// leave an orbit along the current heading
function releaseBall(b, k) {
  const sp = hypot(b.vx, b.vy) || 1, s = ballSpeed() * k;
  b.vx *= s / sp; b.vy *= s / sp;
  b.orb = null; b.noorb = 1.3; b.nog = .5;
}
// a ball that hits a black hole dead centre tunnels through and comes out the far side, faster
function punchThrough(b, h) {
  const sp = hypot(b.vx, b.vy) || 1, ux = b.vx / sp, uy = b.vy / sp, ex = b.x, ey = b.y, s = ballSpeed() * 1.75;
  b.x = h.x + ux * (h.r + 4); b.y = h.y + uy * (h.r + 4);
  b.vx = ux * s; b.vy = uy * s;
  b.boost = 1.6; b.nog = .7; b.noorb = 1.2; b.idle = 0; b.trail.length = 0;
  hitStop = max(hitStop, .07);
  zoomPunch(h.x, h.y, .16); shock(h.x, h.y, 1.1, 240); aberr(2.4); flash(.16, [.8, .9, 1]); shake(3);
  const pts = [];
  for (let i = 0; i <= 12; i++) pts.push(lerp(ex - ux * 12, b.x + ux * 16, i / 12), lerp(ey - uy * 12, b.y + uy * 16, i / 12));
  railTrails.push({ pts, l: .3, m: .3 });
  for (let i = 0; i < 18; i++) { const a = atan2(uy, ux) + rnd(-.5, .5), v = rnd(60, 220); part(b.x, b.y, cos(a) * v, sin(a) * v, rnd(.2, .55), '7feda9', 1, 0, 1.5); }
  ringFx(h.x, h.y, h.r + 2, 170, .35, K['7'], 1); ringFx(h.x, h.y, h.r + 2, 90, .5, K.e);
  sfx('spit'); sfx('rail', 1.5, .45);
  if (h.onPunch) h.onPunch(b);
}

function ballsFrame() {
  for (const b of balls) {
    if (b.stuck) continue;
    b.trail.push(b.x, b.y);
    if (b.trail.length > 16) b.trail.splice(0, 2);
    if (b.fire > 0 && chance(.6)) part(b.x + rnd(-1, 1), b.y + rnd(-1, 1), rnd(-8, 8), rnd(-8, 8), rnd(.2, .45), 'onmlk', 1, 0, 1);
  }
}
function drawBalls() {
  for (const b of balls) {
    const f = b.fire > 0, tr = b.trail, ramp = f ? 'kllmmnno' : b.boost > 0 ? 'deefff77' : '89aabbff';
    for (let i = 0; i < tr.length; i += 2) { g.fillStyle = K[ramp[i >> 1]]; g.fillRect(round(tr[i]) - (i > 9 ? 1 : 0), round(tr[i + 1]) - (i > 9 ? 1 : 0), i > 9 ? 2 : 1, i > 9 ? 2 : 1); }
    spr(f ? 'ballF' : 'ball', b.x, b.y);
    glow(b.x, b.y, f || b.boost > 0 ? 5 : 3, f ? K.m : b.boost > 0 ? K.e : K.a, .7);
    if (P.heavy > 0) circ(b.x, b.y, 4, K[floor(timeNow * 8) % 2 ? 'n' : 'o']);      // heavy ball: a ring of weight round it
  }
}

function drawPaddle() {
  const y = padY(), x = round(P.x);
  if (P.dead) return;
  if (P.inv > 0 && floor(timeNow * 30) % 2) return;
  if (P.ghost > 0) { if (P.ghost < 1 && floor(timeNow * 8) % 2) return; g.globalAlpha = .45; }      // phased out: enemy fire goes straight through
  const sx = P.ship || '', hw = max(7, round(P.w / 2)), sq = P.squash > 0 ? 1 : 0, c = SP['padCap' + sx], m = SP['padM' + sx], ty = y - 3 + sq;
  g.drawImage(ATLAS, m.x, m.y, 1, 7, x - hw + 6, ty, 2 * hw - 12, 7);
  g.drawImage(ATLAS, c.x, c.y, 6, 7, x - hw, ty, 6, 7);
  g.drawImage(ATLAS, c.x + 6, c.y, 6, 7, x + hw - 6, ty, 6, 7);
  const pc = SP['padC' + sx];
  g.drawImage(ATLAS, pc.x, pc.y, pc.w, pc.h, x - 4, ty - 2 - (P.muz > 0 ? 1 : 0), pc.w, pc.h);
  if (P.magnet > 0) { g.fillStyle = K[floor(timeNow * 8) % 2 ? 'r' : 'q']; g.fillRect(x - hw + 3, ty, 2 * hw - 6, 1); }
  if (P.perk.horizon) dots(x, y, HORIZON_R, K[floor(timeNow * 6) % 2 ? '6' : '5'], 22, -timeNow * 2);
  const nb = gunBarrels();
  if (nb > 1) { g.fillStyle = K[P.bmulT > 0 ? 'n' : '7']; volley(nb, bx => g.fillRect(round(bx), ty - 1, 1, 1)); }
  if (P.jam > 0 && floor(timeNow * 6) % 2) text('×', x - 2, ty - 10, K.i);
  if (P.perk.drones || P.droneT > 0 && (P.droneT > 1 || floor(timeNow * 8) % 2)) for (const sd of [-1, 1]) { const dx = x + sd * (hw + 8), dy = ty + 2 + round(sin(timeNow * 5 + sd) * 1.5); spr('drone', dx, dy); glow(dx, dy + 2, 3, K.m, .5); }
  // thrusters
  const fl = floor(timeNow * 20) % 2;
  g.fillStyle = K[fl ? 'm' : 'n'];
  g.fillRect(x - hw + 2, ty + 7, 2, 1 + fl); g.fillRect(x + hw - 4, ty + 7, 2, 1 + fl);
  glowRect(x - hw + 2, ty, 2 * hw - 4, 1, P.magnet > 0 ? K.r : K.b, .7);
  glow(x - hw + 3, ty + 8, 2, K.m, .5); glow(x + hw - 3, ty + 8, 2, K.m, .5);
  g.globalAlpha = 1;
}

function hurtPlayer(d, x) {
  if (P.dead || P.inv > 0 || godMode) return;
  P.hp -= d; P.inv = .5; combo = 0;
  shake(2 + d * .06); flash(.2, [1, .12, .3]); aberr(2.5);
  sfx('hurt');
  sparks(x === undefined ? P.x : x, padY(), 12, 'jihg', 75, .5);
  if (P.hp <= 0) {
    P.hp = 0;
    if (P.perk.revive <= 0 && typeof pzOpen == 'function' && pzOpen()) return;      // the last life: a rescue puzzle decides (late/puzzles.js)
    hullLost();
  }
}
// the hull is gone: a spare life brings the ship back whole in a ring of fire, without one the run ends
function hullLost(txt = T('revive'), col = K.n) {
  if (P.perk.revive <= 0) { killPlayer(); return; }
  P.perk.revive--; P.hp = P.max; P.inv = 2.5;
  popup(P.x, P.y - 20, txt, col, 1);
  smartBomb(); boom(P.x, P.y, 3.5, '7onmlk'); flash(.6, [1, .7, .3]);
}
const pzUp = () => typeof pzOn == 'function' && pzOn();      // a rescue puzzle is on screen: the world waits
function killPlayer() {
  P.dead = true; P.beam = null;
  const y = padY();
  boom(P.x, y, 3.5, '7onmlk');
  debris(P.x, y, 26, 'vutss3', 90);
  for (let i = 1; i < 6; i++) later(i * .22, () => boom(P.x + rnd(-18, 18), y + rnd(-8, 6), 2, 'vonmlk'));
  shock(P.x, y, 1, 120);
  slowMo = .45;
  if (typeof musicMode == 'function') musicMode('over');
  later(1.1, () => { slowMo = 1; setScreen('over'); });
}
// The barrier keeps every ball in, so the field is never left without one; should that ever happen all the same
// (a ball removed by something else), a new one is simply served: no hit, nothing taken away.
function allBallsLost() {
  P.serving = true;
  later(.4, serveBall);
}
