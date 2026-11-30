// ---------- particles, rings, popups, lightning, timers ----------
const ptc = [], pops = [], ringsFx = [], bolts = [], glows = [], timers = [];
function later(t, fn) { timers.push({ t, fn }); }
function runTimers(dt) {
  for (let i = timers.length; i--;) {
    const tm = timers[i];
    if ((tm.t -= dt) <= 0) { timers.splice(i, 1); tm.fn(); }
  }
}
// ramp: palette chars from "young" to "old", e.g. 'vonmlk' = white-hot -> ember
function part(x, y, vx, vy, life, ramp, size = 1, gv = 0, drag = 0) {
  if (ptc.length > 1500) ptc.splice(0, 150);
  ptc.push({ x, y, vx, vy, l: life, m: life, r: ramp, s: size, gv, dr: drag });
}
function sparks(x, y, n, ramp = 'vonmlk', spd = 70, life = .5) {
  for (let i = 0; i < n; i++) {
    const a = rnd(TAU), s = rnd(.15, 1) * spd;
    part(x, y, cos(a) * s, sin(a) * s, rnd(.35, 1) * life, ramp, 1, 1, 1.6);
  }
}
function debris(x, y, n, ramp = 'vutss3', spd = 55) {
  for (let i = 0; i < n; i++) {
    const a = rnd(TAU), s = rnd(.3, 1) * spd;
    part(x, y, cos(a) * s, sin(a) * s - 10, rnd(.5, 1.1), ramp, chance(.4) ? 2 : 1, 1.4, .6);
  }
}
function smoke(x, y, n, ramp = 'utss32') {
  for (let i = 0; i < n; i++) part(x + rnd(-3, 3), y + rnd(-3, 3), rnd(-12, 12), rnd(-16, 4), rnd(.5, 1.2), ramp, 2, 0, 1.2);
}
function ringFx(x, y, r0, vr, life, col = K.o, thick = 0) { ringsFx.push({ x, y, r: r0, vr, l: life, m: life, c: col, th: thick }); }
function glowFx(x, y, r, col, life) { glows.push({ x, y, r, c: col, l: life, m: life }); }
function popup(x, y, txt, col = K.n, big = 0) {
  if (pops.length > 14) pops.shift();
  for (const p of pops) if (abs(p.y - y) < 8 && abs(p.x - x) < 70) y = p.y - 9;      // never print two lines on top of each other
  const hw = max(22, textW(txt) * (big ? 1 : .5) + 3);
  pops.push({ x: W > 2 * hw ? clamp(x, hw, W - hw) : W / 2, y, txt, c: col, l: big ? 1.5 : .9, m: big ? 1.5 : .9, big });
}
function bolt(pts, col = K.f, life = .13) { bolts.push({ pts, c: col, l: life }); }

// the standard explosion; size 1 = small pop, 2 = part/enemy, 3+ = big
function boom(x, y, size = 1, ramp = 'vonmlk', quiet = false) {
  sparks(x, y, 5 + size * 6, ramp, 50 + size * 30, .35 + size * .15);
  if (size >= 1.5) smoke(x, y, size * 2 | 0);
  ringFx(x, y, 1, 50 + size * 30, .16 + size * .06, K[ramp[1]] || K.o);
  glowFx(x, y, 4 + size * 4, K[ramp[2]] || K.n, .18 + size * .05);
  if (size >= 2) { shock(x, y, .12 * size, 130); shake(size * .9); }
  if (size >= 3) { ringFx(x, y, 2, 120, .4, K['7'], 1); flash(.12 * size, [1, .8, .6]); hitStop = max(hitStop, .03 * size); }
  if (!quiet) sfx(size >= 3 ? 'boom2' : size >= 2 ? 'boom' : 'edie', rnd(.85, 1.15));
}

function fxStep(dt) {
  payStep(dt);
  for (const p of ptc) {
    if (p.gv && bodies.length) { grav(p.x, p.y); p.vx += GX * dt * p.gv; p.vy += GY * dt * p.gv; }
    if (p.dr) { const k = 1 - min(1, p.dr * dt); p.vx *= k; p.vy *= k; }
    p.x += p.vx * dt; p.y += p.vy * dt; p.l -= dt;
    if (p.l <= 0) p.dead = true;
  }
  prune(ptc);
  for (const r of ringsFx) { r.r += r.vr * dt; r.l -= dt; if (r.l <= 0) r.dead = true; }
  prune(ringsFx);
  for (const p of pops) { p.y -= dt * (p.big ? 9 : 16); p.l -= dt; if (p.l <= 0) p.dead = true; }
  prune(pops);
  for (const b of bolts) { b.l -= dt; if (b.l <= 0) b.dead = true; }
  prune(bolts);
  for (const o of glows) { o.l -= dt; if (o.l <= 0) o.dead = true; }
  prune(glows);
}
function fxDraw() {
  for (const p of ptc) {
    const r = p.r;
    g.fillStyle = K[r[min(r.length - 1, floor((1 - p.l / p.m) * r.length))]];
    g.fillRect(p.x | 0, p.y | 0, p.s, p.s);
  }
  for (const r of ringsFx) {
    circ(r.x, r.y, r.r, r.c);
    if (r.th) circ(r.x, r.y, r.r - 1, r.c);
  }
  for (const o of glows) glow(o.x, o.y, o.r * (.6 + .4 * o.l / o.m), o.c, o.l / o.m);
  for (const b of bolts) {
    const P0 = b.pts;
    for (let i = 1; i < P0.length; i++) zap(P0[i - 1][0], P0[i - 1][1], P0[i][0], P0[i][1], b.c);
  }
}
function popsDraw() {
  for (const p of pops) {
    if (p.l < .25 && floor(p.l * 30) % 2) continue;
    const hw = textW(p.txt) / 2 + 2;
    textS(p.txt, clamp(p.x, hw, W - hw), p.y, p.c, 1);
  }
}
// jagged lightning segment, re-randomised every frame it is drawn
function zap(x0, y0, x1, y1, col) {
  const d = hypot(x1 - x0, y1 - y0), n = max(2, d / 7 | 0);
  let px0 = x0, py0 = y0;
  const nx = -(y1 - y0) / (d || 1), ny = (x1 - x0) / (d || 1);
  for (let i = 1; i <= n; i++) {
    const t = i / n, j = i == n ? 0 : rnd(-4, 4);
    const X = lerp(x0, x1, t) + nx * j, Y = lerp(y0, y1, t) + ny * j;
    line(px0, py0, X, Y, col);
    line(px0, py0, X, Y, col, gg);
    px0 = X; py0 = Y;
  }
  g.fillStyle = K['7']; g.fillRect(round(x1) - 1, round(y1) - 1, 3, 3);
}
