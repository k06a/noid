// ---------- the ship (paddle) and the balls ----------
const P = { x: W / 2, w: 28, vx: 0, hp: 100, max: 100, wpn: null, cd: 0, inv: 0, wide: 0, magnet: 0, shield: 0, slow: 0, x2: 0, jam: 0, shrink: 0, fast: 0, squash: 0, muz: 0, dead: false, beam: null, serving: false };
let godMode = false, windX = 0;

function resetPlayer() {
  Object.assign(P, { x: W / 2, w: 28, vx: 0, hp: 100, max: 100, wpn: null, cd: 0, inv: 0, wide: 0, magnet: 0, shield: 0, slow: 0, x2: 0, jam: 0, shrink: 0, fast: 0, squash: 0, muz: 0, dead: false, beam: null, serving: false });
}
const ballSpeed = () => (150 + min(80, (roundN - 1) * 5)) * D.ball * (P.fast > 0 ? 1.35 : 1);

function paddleFrame(dt) {
  if (P.dead) return;
  const ox = P.x;
  if (inp.mx != null) P.x += (inp.mx - P.x) * min(1, dt * 28);
  P.x += inp.dx + inp.kx * 240 * dt;
  const hw = P.w / 2 + 1;
  P.x = clamp(P.x, hw, W - hw);
  P.vx = lerp(P.vx, (P.x - ox) / max(dt, .004), .4);
}
function paddleStep(dt) {
  for (const k of ['inv', 'wide', 'magnet', 'slow', 'x2', 'jam', 'shrink', 'fast', 'squash', 'muz']) if (P[k] > 0) P[k] = max(0, P[k] - dt);
  const tw = 28 * D.pad * (P.wide > 0 ? 1.5 : 1) * (P.shrink > 0 ? .62 : 1);
  P.w += (tw - P.w) * min(1, dt * 8);
}

function newBall(x, y, vx, vy) {
  const b = { x, y, vx, vy, r: 2.2, stuck: false, off: 0, auto: 0, fire: 0, idle: 0, flat: 0, nog: 0, hole: null, ht: 0, trail: [], dead: false };
  balls.push(b);
  return b;
}
function serveBall() {
  P.serving = false;
  if (P.dead) return;
  const b = newBall(P.x, padY() - 6, 0, 0);
  b.stuck = true; b.auto = 6;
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
    if (b.hole) continue;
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
    if ((b.auto -= dt) <= 0 || P.dead) launchBall(b);
    return;
  }
  if (b.hole) {                               // inside a black hole: wait, then get spat out
    const h = b.hole;
    b.x = h.x; b.y = h.y;
    if ((b.ht -= dt) <= 0 || h.dead) {
      const a = chance(.75) ? rnd(-PI, 0) : rnd(TAU), s = ballSpeed() * 1.5;
      b.hole = null; b.nog = .7; b.idle = 0;
      b.x = h.x + cos(a) * (h.r + 4); b.y = h.y + sin(a) * (h.r + 4);
      b.vx = cos(a) * s; b.vy = sin(a) * s;
      shock(h.x, h.y, .5, 170); sfx('spit'); sparks(b.x, b.y, 12, '7onml', 90, .5);
    }
    return;
  }
  b.idle += dt;
  if (b.fire > 0) b.fire -= dt;
  if (b.nog > 0) b.nog -= dt;
  else { grav(b.x, b.y); b.vx += GX * dt; b.vy += GY * dt; }
  b.vx += windX * dt;
  // keep the speed near its target: gravity may bend and briefly boost, never stall
  const sp = hypot(b.vx, b.vy) || 1, tg = ballSpeed() * (b.fire > 0 ? 1.12 : 1);
  const ns = clamp(sp + (tg - sp) * min(1, dt * 2.5), tg * .6, tg * 1.9);
  b.vx *= ns / sp; b.vy *= ns / sp;
  if (abs(b.vy) < ns * .14) { if ((b.flat += dt) > .6) { b.vy += (b.vy < 0 ? -1 : 1) * ns * .3; b.flat = 0; } } else b.flat = 0;
  if (b.idle > 11) {                          // stuck in an orbit: cut it loose towards the ship
    b.idle = 5; b.nog = 2.5;
    const a = rnd(-.6, .6);
    b.vx = sin(a) * ns; b.vy = cos(a) * ns;
    ringFx(b.x, b.y, 3, 40, .3, K.b);
  }
  b.x += b.vx * dt; b.y += b.vy * dt;

  if (b.x < b.r + 1) { b.x = b.r + 1; if (b.vx < 0) { b.vx = -b.vx; sfx('wall'); } }
  else if (b.x > W - b.r - 1) { b.x = W - b.r - 1; if (b.vx > 0) { b.vx = -b.vx; sfx('wall'); } }
  if (b.y < TOPY + b.r) { b.y = TOPY + b.r; if (b.vy < 0) { b.vy = -b.vy; sfx('wall'); } }

  const py = padY();
  if (b.vy > 0 && !P.dead && b.y + b.r >= py - 3 && b.y - b.r <= py + 2 && abs(b.x - P.x) <= P.w / 2 + b.r) {
    b.idle = 0; P.squash = .1;
    b.y = py - 3 - b.r;
    if (P.magnet > 0) { b.stuck = true; b.off = b.x - P.x; b.auto = 5; sfx('click'); }
    else {
      const a = clamp((b.x - P.x) / (P.w / 2), -1, 1) * 1.05, s = hypot(b.vx, b.vy);
      b.vx = sin(a) * s + P.vx * .1; b.vy = -cos(a) * s;
      sfx('pad', 1 + abs(a) * .2);
    }
    sparks(b.x, py - 3, 4, 'fbea9', 45, .25);
    return;
  }
  if (b.y > lossY()) {
    if (P.shield > 0) {
      P.shield--; b.y = lossY(); b.vy = -abs(b.vy); b.idle = 0;
      sfx('shield'); ringFx(b.x, b.y, 2, 70, .3, K.b); glowFx(b.x, b.y, 14, K.b, .3);
    } else {
      b.dead = true;
      sparks(b.x, H - 26, 10, b.fire > 0 ? 'onmlk' : 'fbea98', 60, .5);
      return;
    }
  }
  for (let i = 0; i < bodies.length; i++) {
    const h = bodies[i];
    if (h.kind != 'hole' || h.gk <= .2) continue;
    const dx = b.x - h.x, dy = b.y - h.y;
    if (dx * dx + dy * dy < (h.r + 1) * (h.r + 1)) {
      b.hole = h; b.ht = .55; b.trail.length = 0;
      sfx('suck'); ringFx(h.x, h.y, h.r + 9, -30, .28, K.n);
      return;
    }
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
    } else if (damage(s, 1, b)) b.idle = 0;
    b.x += nx * pen; b.y += ny * pen;
    const dn = b.vx * nx + b.vy * ny;
    if (dn < 0) { b.vx -= 2 * dn * nx; b.vy -= 2 * dn * ny; }
    if (s.inv) sfx('wall', .7);
    break;
  }
}

function ballsFrame() {
  for (const b of balls) {
    if (b.hole || b.stuck) continue;
    b.trail.push(b.x, b.y);
    if (b.trail.length > 16) b.trail.splice(0, 2);
    if (b.fire > 0 && chance(.6)) part(b.x + rnd(-1, 1), b.y + rnd(-1, 1), rnd(-8, 8), rnd(-8, 8), rnd(.2, .45), 'onmlk', 1, 0, 1);
  }
}
function drawBalls() {
  for (const b of balls) {
    if (b.hole) continue;
    const f = b.fire > 0, tr = b.trail, ramp = f ? 'kllmmnno' : '89aabbff';
    for (let i = 0; i < tr.length; i += 2) { g.fillStyle = K[ramp[i >> 1]]; g.fillRect(round(tr[i]) - (i > 9 ? 1 : 0), round(tr[i + 1]) - (i > 9 ? 1 : 0), i > 9 ? 2 : 1, i > 9 ? 2 : 1); }
    spr(f ? 'ballF' : 'ball', b.x, b.y);
    glow(b.x, b.y, f ? 5 : 3, f ? K.m : K.a, .7);
  }
}

function drawPaddle() {
  const y = padY(), x = round(P.x);
  // energy barrier under the ship
  if (P.shield > 0) {
    const ly = lossY() + 1;
    for (let i = 0; i < W; i += 4) { g.fillStyle = K[(i / 4 + floor(timeNow * 10)) % 3 ? 'a' : 'f']; g.fillRect(i, ly, 3, 1); }
    if (P.shield > 1) { g.fillStyle = K['9']; for (let i = 2; i < W; i += 4) g.fillRect(i, ly + 2, 2, 1); }
    glowRect(0, ly, W, 1, K.a, .6);
  }
  if (P.dead) return;
  if (P.inv > 0 && floor(timeNow * 30) % 2) return;
  const hw = max(7, round(P.w / 2)), sq = P.squash > 0 ? 1 : 0, c = SP.padCap, m = SP.padM, ty = y - 3 + sq;
  g.drawImage(ATLAS, m.x, m.y, 1, 7, x - hw + 6, ty, 2 * hw - 12, 7);
  g.drawImage(ATLAS, c.x, c.y, 6, 7, x - hw, ty, 6, 7);
  g.drawImage(ATLAS, c.x + 6, c.y, 6, 7, x + hw - 6, ty, 6, 7);
  const pc = SP.padC;
  g.drawImage(ATLAS, pc.x, pc.y, pc.w, pc.h, x - 4, ty - 2 - (P.muz > 0 ? 1 : 0), pc.w, pc.h);
  if (P.magnet > 0) { g.fillStyle = K[floor(timeNow * 8) % 2 ? 'r' : 'q']; g.fillRect(x - hw + 3, ty, 2 * hw - 6, 1); }
  if (P.jam > 0 && floor(timeNow * 6) % 2) text('×', x - 2, ty - 10, K.i);
  // thrusters
  const fl = floor(timeNow * 20) % 2;
  g.fillStyle = K[fl ? 'm' : 'n'];
  g.fillRect(x - hw + 2, ty + 7, 2, 1 + fl); g.fillRect(x + hw - 4, ty + 7, 2, 1 + fl);
  glowRect(x - hw + 2, ty, 2 * hw - 4, 1, P.magnet > 0 ? K.r : K.b, .7);
  glow(x - hw + 3, ty + 8, 2, K.m, .5); glow(x + hw - 3, ty + 8, 2, K.m, .5);
}

function hurtPlayer(d, x) {
  if (P.dead || P.inv > 0 || godMode) return;
  P.hp -= d; P.inv = .5; combo = 0;
  shake(2 + d * .06); flash(.2, [1, .12, .3]); aberr(2.5);
  sfx('hurt');
  sparks(x === undefined ? P.x : x, padY(), 12, 'jihg', 75, .5);
  if (P.hp <= 0) { P.hp = 0; killPlayer(); }
}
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
function allBallsLost() {
  P.serving = true;
  sfx('lost');
  hurtPlayer(25);
  P.inv = 1.4;
  if (!P.dead) later(.9, serveBall);
}
