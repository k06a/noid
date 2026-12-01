// ---------- celestial bodies: planets, stars, black holes — all of them pull ----------
const LIGHT = (() => { const l = [-.55, -.62, .56], n = hypot(l[0], l[1], l[2]); return l.map(v => v / n); })();
const PLANET_TYPES = [
  { a: '1ccde', b: 'pqqro', th: .5 },            // terran
  { gas: 'kkllmno' },                            // amber giant
  { gas: '2344566' },                            // violet giant
  { gas: '8899abf' },                            // teal giant
  { a: '13ss', b: 'lmno', th: .9, ridge: 1, em: 1 }, // lava world
  { a: 'ccdef', b: 'euv7', th: .5 },             // ice world
  { a: 'gkklm', b: 'kllmo', th: .52 },           // desert
  { a: '13stu', b: '3stuv', th: .56 },           // dead rock
];
const STAR_TYPES = ['klmmnno7', 'cddeeff7', 'ghhiimno', 'sttuuvv7'];   // yellow, blue, red, white
const STAR_GLOW = ['m', 'e', 'i', 'u'];

function renderPlanet(r, seed, ti) {
  const t = PLANET_TYPES[ti], S = 2 * r + 1, NF = r > 16 ? 30 : 24;
  const c = mkCanvas(S * NF, S), x2 = c.getContext('2d'), img = x2.createImageData(S * NF, S), d = img.data;
  const R = r + .4;
  for (let f = 0; f < NF; f++) {
    const th = f / NF * TAU, cs = cos(th), sn = sin(th);
    for (let py = 0; py < S; py++) {
      const ny = (py - r) / R;
      for (let px0 = 0; px0 < S; px0++) {
        const nx = (px0 - r) / R, q = 1 - nx * nx - ny * ny;
        if (q < 0) continue;
        const nz = sqrt(q), xr = nx * cs + nz * sn, zr = -nx * sn + nz * cs;
        const lt = max(0, nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]), dz = bayer(px0, py) - .5;
        let ch;
        if (t.gas) {
          const tu = fbm3(xr * 2 + 3, ny * 2, zr * 2, seed, 2);
          const v = (sin(ny * 8 + tu * 6 + seed) * .5 + .5) * .5 + lt * .62 + dz * .16 - .1;
          ch = t.gas[clamp(floor(v * t.gas.length), 0, t.gas.length - 1)];
        } else {
          const low = fbm3(xr * 1.5 + 9, ny * 1.5, zr * 1.5, seed, 3), det = fbm3(xr * 4.2, ny * 4.2, zr * 4.2, seed + 50, 2);
          const B = (t.ridge ? 1 - abs(2 * low - 1) : low) > t.th, ramp = B ? t.b : t.a;
          const v = B && t.em ? .45 + det * .6 : lt * .9 + det * .3 + dz * .2 - .1;
          ch = ramp[clamp(floor(v * ramp.length), 0, ramp.length - 1)];
        }
        const o = (py * S * NF + f * S + px0) * 4, col = PRGB[PCH.indexOf(ch)];
        d[o] = col[0]; d[o + 1] = col[1]; d[o + 2] = col[2]; d[o + 3] = 255;
      }
    }
  }
  x2.putImageData(img, 0, 0);
  return { c, S, NF };
}
function renderStar(r, seed, ramp) {
  const pad = 4, S = 2 * r + 1 + pad * 2, NF = 16, cc = r + pad, R = r + .4;
  const c = mkCanvas(S * NF, S), x2 = c.getContext('2d'), img = x2.createImageData(S * NF, S), d = img.data;
  for (let f = 0; f < NF; f++) {
    const th = f / NF * TAU, cs = cos(th), sn = sin(th);
    for (let py = 0; py < S; py++) for (let px0 = 0; px0 < S; px0++) {
      const dx = px0 - cc, dy = py - cc, ds = hypot(dx, dy);
      let ch = null;
      if (ds <= R) {
        const nx = dx / R, ny = dy / R, nz = sqrt(max(0, 1 - nx * nx - ny * ny));
        const xr = nx * cs + nz * sn, zr = -nx * sn + nz * cs;
        const v = nz * .5 + fbm3(xr * 2.6, ny * 2.6 + cs, zr * 2.6, seed, 3) * .75 + (bayer(px0, py) - .5) * .14 - .08;
        ch = ramp[clamp(floor(v * ramp.length), 1, ramp.length - 1)];
      } else if (ds < r + pad) {
        const a = atan2(dy, dx), k = (ds - r) / pad;
        if (noise3(cos(a) * 2.6 + cs * 1.2, sin(a) * 2.6 + sn * 1.2, 0, seed) > .34 + k * .5) ch = ramp[k < .45 ? 3 : 1];
      }
      if (!ch) continue;
      const o = (py * S * NF + f * S + px0) * 4, col = PRGB[PCH.indexOf(ch)];
      d[o] = col[0]; d[o + 1] = col[1]; d[o + 2] = col[2]; d[o + 3] = 255;
    }
  }
  x2.putImageData(img, 0, 0);
  return { c, S, NF };
}

const BODY_T = { kill() { }, draw: drawBody };
const GBODY = .04;                    // body-to-body gravity
const HOLE_CORE = 5, HOLE_PULL = 1.6, HOLES_MAX = 3;      // hole-to-hole: repulsive core, stronger mutual pull, most free holes at once
let PDT = 0;

// radius is the one source of truth: pull, reach and softening follow from it
function bodyMass(b) {
  const r = b.r;
  if (b.kind == 'planet') { b.gm = 1500 * r * r + 1e5; b.range = 52 + r * 2.4; b.soft = r * r * .6; }
  else if (b.kind == 'star') { b.gm = 2200 * r * r + 15e4; b.range = 62 + r * 2.6; b.soft = r * r * .6; }
  else if (b.kind == 'hole') { b.gm = 11e4 * r + 2e5; b.range = 70 + r * 6; b.soft = r * r * 2.4; }
  b.gm *= b.gmK;
  if (b.noG) b.gm = 0;
}
// kind: 'planet' | 'star' | 'hole' | 'nova' (temporary singularity from the weapon)
// Free bodies (the default) drift, pull on each other, collide, chip into fragments and get eaten by holes.
function mkBody(kind, x, y, r, o = {}) {
  const b = {
    kind, x, y: y - 300, bx: x, by: y, r, r0: r, inv: true, T: BODY_T, body: true,
    ey: o.ey === undefined ? 300 : o.ey, lv: 0, t: rnd(20), gk: 0, gm: 0, range: 0, soft: 0, gmK: o.gm || 1,
    seed: o.seed || rndi(1, 1e6), sub: o.sub || 0, ring: !!o.ring, rt: rnd(-.5, .5),
    orb: o.orb || null, wander: o.wander || null, fl: rnd(4, 8), leaving: false, dead: false, noG: !!o.noG,
    free: o.free !== false && !o.orb && !o.wander && kind != 'nova',
    vx: 0, vy: 0, ext: r, spin: rnd(2.2, 5.5) * rsign(), cool: 0, cr: rnd(.2), acT: 0, scars: [],
  };
  const v = rnd(4, 9) * (1 + D.drift * .5), va = rnd(TAU);
  b.vx = cos(va) * v; b.vy = sin(va) * v * .6;
  if (kind == 'planet') b.img = renderPlanet(r, b.seed, b.sub);
  else if (kind == 'star') b.img = renderStar(r, b.seed, STAR_TYPES[b.sub]);
  else if (kind == 'hole') {
    b.disk = [];
    for (let i = 0; i < 46; i++) { const R = r * rnd(1.7, 3.4); b.disk.push({ a: rnd(TAU), R, w: 9 / pow(R / r, 1.5) * (.8 + rnd(.4)) * sign(b.spin), c: R < r * 2.1 ? 'o' : R < r * 2.6 ? 'n' : R < r * 3 ? 'm' : 'h' }); }
  } else { b.gm = 6e5; b.range = 78; b.soft = 60; b.ey = 0; b.y = y; }
  if (kind != 'nova') bodyMass(b);
  bodies.push(b);
  if (kind == 'planet' || kind == 'star') solids.push(b);
  return b;
}
// put two bodies on a circular orbit around their common centre
function pairOrbit(a, c, dir = rsign()) {
  const dx = c.bx - a.bx, dy = c.by - a.by, d = hypot(dx, dy) || 1, s = a.r + c.r, f = GBODY / (d * d + s * s), M = a.gm + c.gm;
  const va = sqrt(f * c.gm * d * c.gm / M), vc = sqrt(f * a.gm * d * a.gm / M), tx = -dy / d * dir, ty = dx / d * dir;
  const ux = rnd(-3, 3), uy = rnd(-2, 2);
  a.vx = tx * va + ux; a.vy = ty * va + uy; c.vx = -tx * vc + ux; c.vy = -ty * vc + uy;
}

// ---- n-body step for the free bodies ----
function bodiesPhysics(dt) {
  PDT = dt;
  const n = bodies.length, vmax = 40 + D.drift * 8;
  const crowd = freeHoles().length > 1;          // holes in company roam the whole upper field, squadron or not
  for (let i = 0; i < n; i++) {
    const a = bodies[i];
    if (a.cool > 0) a.cool -= dt;
    if (!a.free || a.ey > 0 || a.leaving || a.dead) continue;
    let ax = 0, ay = 0;
    for (let j = 0; j < n; j++) {
      const c = bodies[j];
      if (j == i || c.dead || !(c.gm > 0) || c.kind == 'nova' || c.ey > 0 || c.leaving || c.off) continue;
      const dx = c.bx - a.bx, dy = c.by - a.by, d2 = dx * dx + dy * dy, s = a.r + c.r, d = sqrt(d2) + .01;
      let f = GBODY * c.gm / (d2 + s * s);
      // two holes never merge: inside HOLE_CORE radii the pull fades and turns into a push, so a close pass
      // ends in a slingshot and a group of holes keeps trading partners like a three-body system
      if (a.kind == 'hole' && c.kind == 'hole') f *= HOLE_PULL * clamp(2 * d / (s * HOLE_CORE) - 1, -3, 1);
      ax += dx / d * f; ay += dy / d * f;
      if (j > i || !c.free) bodyPair(a, c, dx / d, dy / d, d);
      if (a.dead) break;
    }
    if (a.dead) continue;
    // soft walls keep the system over the upper field, away from the ship
    const e = (a.kind == 'hole' && crowd ? min(a.ext, a.r * 2 + 10) : a.ext) + 3, x1 = W - e, y0 = TOPY + e, y1 = max(y0 + 8, H - 152 - a.r);
    if (a.bx < e) ax += (e - a.bx) * 4; else if (a.bx > x1) ax -= (a.bx - x1) * 4;
    if (a.by < y0) ay += (y0 - a.by) * 4; else if (a.by > y1) ay -= (a.by - y1) * 4;
    a.vx += ax * dt; a.vy += ay * dt;
    const sp = hypot(a.vx, a.vy);
    if (sp > vmax) { a.vx *= vmax / sp; a.vy *= vmax / sp; }
    a.bx += a.vx * dt; a.by += a.vy * dt;
  }
}
// contact between a and c; (nx,ny) points from a to c
function bodyPair(a, c, nx, ny, d) {
  const ha = a.kind == 'hole', hc = c.kind == 'hole';
  if (ha && hc) return;                                                        // holes are forever: they neither merge nor break
  if (ha || hc) { accrete(ha ? a : c, ha ? c : a, d); return; }
  const pen = a.r + c.r - d;
  if (pen <= 0) return;
  const M = a.gm + c.gm, ia = c.free ? c.gm / M : 1, ic = 1 - ia;
  const vn = ((c.free ? c.vx : 0) - a.vx) * nx + ((c.free ? c.vy : 0) - a.vy) * ny;
  a.bx -= nx * pen * ia; a.by -= ny * pen * ia; c.bx += nx * pen * ic; c.by += ny * pen * ic;
  if (vn >= 0) return;
  const j = -1.7 * vn;
  a.vx -= nx * j * ia; a.vy -= ny * j * ia;
  if (c.free) { c.vx += nx * j * ic; c.vy += ny * j * ic; }
  if (-vn > 5 && a.cool <= 0 && c.cool <= 0) {
    const x = a.bx + nx * a.r, y = a.by + ny * a.r, k = clamp(-vn / 12, .5, 2.5);
    a.cool = c.cool = 1;
    boom(x, y, 2.5 + k, '7onmlk'); debris(x, y, 16, 'vutss3', 90);
    shock(x, y, .4 + k * .3, 170); shake(2 + k * 1.5); flash(.08 + k * .04, [1, .85, .6]);
    chip(a, k * 1.5 * c.gm / M, x, y); chip(c, k * 1.5 * a.gm / M, x, y);
  }
}
function fragment(x, y, vx, vy, big) {
  if (foes.length >= 70) return;
  const m = mkFoe('meteor', x, y);
  m.vx = vx; m.vy = vy;
  if (big) { m.spr = 'rockM'; m.r = 5; m.hp = m.max = 4; }
}
// a body loses dr of radius at (x,y): rock flies off planets, plasma off stars
function chip(b, dr, x, y) {
  if (b.dead || !b.free) return;
  const an = atan2(y - b.by, x - b.bx);
  b.r -= dr;
  if (b.kind == 'star') {
    for (let i = min(8, 2 + round(dr * 2)); i--;) { const a = an + rnd(-1.1, 1.1), sp = rnd(40, 70); eshot(x, y, cos(a) * sp, sin(a) * sp, 2); }
    glowFx(x, y, 16, K.n, .4);
  } else {
    for (let i = min(6, 1 + round(dr * 1.6)); i--;) { const a = an + rnd(-1.2, 1.2), sp = rnd(22, 60); fragment(x + cos(a) * 3, y + sin(a) * 3, cos(a) * sp + b.vx, sin(a) * sp + b.vy, chance(.3)); }
    b.scars.push({ a: an, d: rnd(.45, .85), s: rndi(1, 2) });
    if (b.scars.length > 7) b.scars.shift();
  }
  if (b.r < (b.kind == 'star' ? 5.5 : 6)) destroyBody(b); else bodyMass(b);
}
function destroyBody(b, quiet) {
  if (b.dead) return;
  b.dead = b.ghost = true;
  const x = b.bx, y = b.by;
  for (const ob of orbits) if (ob.c == b) for (const p of ob.items) {        // whatever circled it is flung off
    if (p.dead) continue;
    if (ob.rock) { p.dead = true; const a = atan2(p.y - y, p.x - x) + PI / 2 * sign(ob.w); fragment(p.x, p.y, cos(a) * 30 + b.vx, sin(a) * 30 + b.vy, p.r > 4); }
    else later(rnd(.05, .6), () => damage(p, 99, null));
  }
  if (quiet) return;
  if (b.kind == 'star') {                                                     // supernova
    boom(x, y, 5, '77onmlk'); flash(.55, [1, .95, .8]); shock(x, y, 1.8, 230); shock(x, y, 1, 130); shake(7); aberr(4); zoomPunch(x, y, .12);
    ringFx(x, y, 4, 190, .6, K['7'], 1); ringFx(x, y, 4, 120, .8, K.n, 1);
    for (let i = 0; i < 14; i++) { const a = i / 14 * TAU; eshot(x + cos(a) * 6, y + sin(a) * 6, cos(a) * 60, sin(a) * 60, 2); }
    blast(x, y, 55, 6, null);
    popup(x, y - 14, T('snova'), K.n, 1);
    if (chance(.5)) { const h = mkBody('hole', x, y, 4.5, { ey: 0 }); h.vx = b.vx; h.vy = b.vy; }
  } else {
    boom(x, y, 4, 'vonmlk'); debris(x, y, 36, 'vutss3', 110); shock(x, y, 1.1, 190); shake(5); flash(.18, [1, .8, .6]);
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + rnd(.5), sp = rnd(25, 60); fragment(x + cos(a) * 4, y + sin(a) * 4, cos(a) * sp, sin(a) * sp, i % 3 == 0); }
    popup(x, y - 14, T('shatter'), K.m, 1);
  }
}
// tidal stripping: a body that strays close to a hole is pulled apart, the stream feeds the hole
function accrete(h, b, d) {
  if (!b.free) return;
  const reach = h.r * 3 + b.r + 5;
  if (d > reach) return;
  if (d < h.r + b.r * .35) {                                                  // swallowed whole
    destroyBody(b, true);
    h.r = min(13, hypot(h.r, b.r * .45));
    if (h.free) { const M = h.gm + b.gm; h.vx = (h.vx * h.gm + b.vx * b.gm) / M; h.vy = (h.vy * h.gm + b.vy * b.gm) / M; }
    bodyMass(h);
    flash(.5, [1, .8, .5]); shock(h.bx, h.by, 1.5, 210); zoomPunch(h.bx, h.by, .1); shake(5); aberr(3);
    ringFx(h.bx, h.by, b.r + 10, -70, .4, K.n, 1); sfx('boom2', .7); sfx('suck', .5);
    popup(h.bx, h.by - 18, T('devoured'), K.n, 1);
    return;
  }
  const rate = (1 - d / reach) * 2.6 * PDT, nx = (h.bx - b.bx) / d, ny = (h.by - b.by) / d;
  b.r -= rate; h.r = min(13, h.r + rate * .1);
  // caught: instead of dropping straight in, the body winds round the hole in a slowly tightening spiral
  const hvx = h.free ? h.vx : 0, hvy = h.free ? h.vy : 0, rvx = b.vx - hvx, rvy = b.vy - hvy;
  let vr = -(rvx * nx + rvy * ny), vt = -rvx * ny + rvy * nx;                 // vr > 0 = moving away from the hole
  if (abs(vt) < 2) vt = sign(b.spin) * 2;
  const vt0 = d < h.r + b.r * .9 ? .6 : -2.5;                                // graze the horizon, then get eaten from the edge inwards
  vr = max(vt0 - 1, vr + (vt0 - vr) * min(1, PDT * 14));                    // held hard: left alone it would just fall in
  vt += (sign(vt) * 24 - vt) * min(1, PDT * 3);
  b.vx = hvx - nx * vr - ny * vt; b.vy = hvy - ny * vr + nx * vt;
  if (chance(PDT * 90)) {                                                     // the stream: glowing matter peeled off the near limb, swirling in
    const t = sign(vt), a = atan2(ny, nx) + rnd(-.9, .9), sx = b.bx + cos(a) * b.r, sy = b.by + sin(a) * b.r;
    part(sx, sy, nx * 12 - ny * 58 * t + h.vx, ny * 12 + nx * 58 * t + h.vy, rnd(.5, 1.1), b.kind == 'star' ? '77onmlk' : '7fonmlk', chance(.35) ? 2 : 1, 1.2, 0);
  }
  if ((b.acT -= PDT) <= 0) { b.acT = .8; sfx('suck', .5, .35); if (b.kind == 'planet') fragment(b.bx + nx * b.r, b.by + ny * b.r, nx * 20 - ny * 30, ny * 20 + nx * 30, false); }
  if (b.r < 5.5) { destroyBody(b, true); boom(b.bx, b.by, 2.5, '7onmlk'); h.r = min(13, h.r + .6); shock(h.bx, h.by, .7, 150); } else bodyMass(b);
  bodyMass(h);
}
const freeHoles = () => bodies.filter(b => b.kind == 'hole' && b.free && !b.dead && !b.leaving);

function bodyStep(b, dt) {
  b.t += dt;
  if (b.kind == 'well') {                 // repulsor carried by a Graviton
    const e = b.own;
    if (e.dead) { b.dead = true; return; }
    b.x = e.x; b.y = e.y; b.gk = e.ghost || e.y < TOPY ? 0 : 1;
    return;
  }
  if (b.ey > 0) b.ey = max(0, b.ey - dt * (50 + b.ey * 2.4));
  if (b.orb) {
    const o = b.orb;
    o.a += o.w * dt * (D.drift ? 1 + D.drift * .35 : 1);
    b.bx = o.c.bx + cos(o.a) * o.R; b.by = o.c.by + sin(o.a) * o.R * (o.fl || 1);
  } else if (b.wander) {
    const w = b.wander;
    b.bx = w.x + sin(b.t * w.fx + w.p) * w.ax; b.by = w.y + sin(b.t * w.fy) * w.ay;
  }
  if (b.leaving) b.lv += dt * (40 + b.lv * 2);
  b.x = b.bx; b.y = b.by - b.ey + (b.kind == 'hole' ? -b.lv : b.lv);          // holes lift away, the rest sinks past the ship
  b.gk = D.grav * clamp(1 - b.ey / 50, 0, 1) * (b.leaving ? max(0, 1 - b.lv / 40) : 1);
  if (b.off) b.gk = 0;
  if (b.y - b.r > H + 40 || (b.leaving && b.y + b.r < -40)) b.dead = true;
  if (b.kind == 'hole') for (const p of b.disk) p.a += p.w * dt;
  if (b.kind == 'nova') novaStep(b, dt);
  // a moving world grinds down whatever it runs into; a hole simply eats it
  if (b.free && b.ey <= 0 && !b.leaving && (b.cr -= dt) <= 0) {
    b.cr = .22;
    const hole = b.kind == 'hole';
    for (let i = 0; i < solids.length; i++) {
      const s = solids[i];
      if (s.body || s.dead || s.ghost || s.inv || s.ob == b || (s.orb && s.orb.c == b)) continue;
      if (hole && ((s.ob && s.ob.kind == 'hole') || (s.orb && s.orb.c.kind == 'hole'))) continue;      // escorts of a neighbouring hole know how to skirt this one
      const dx = s.x - b.x, dy = s.y - b.y, rr = b.r + (s.r || min(s.hw, s.hh)) * .8 + (hole ? slingable(s) ? 5 + b.r * .8 : 2 : 0);
      if (dx * dx + dy * dy > rr * rr) continue;
      if (hole) {
        if (slingCatch(b, s, dx, dy)) continue;                                  // a ship is not eaten at once: it is whirled round first
        for (let k = 0; k < 5; k++) part(s.x + rnd(-3, 3), s.y + rnd(-3, 3), -dx * 2 + rnd(-20, 20), -dy * 2 + rnd(-20, 20), rnd(.3, .6), '7onm', 1, 1.5, 0);
        damage(s, s.hp > 50 ? 3 : 99, null); sfx('suck', 1.5, .3);
      } else if (!s.num) { damage(s, 2, null); sparks(s.x, s.y, 4, 'vuts', 50, .3); }      // a number only yields to arithmetic
    }
  }
  // solar storm: stars spit rings of plasma
  const fl = b.pul ? D.pulsar + 1 : D.flare;
  if (b.kind == 'star' && fl && !b.leaving && b.ey <= 0) {
    b.fl -= dt;
    if (b.fl < .8 && !b.warn) { b.warn = true; sfx('charge', 1.6, .5); }
    if (b.fl <= 0) {
      b.warn = false; b.fl = rnd(7.5, 10) - fl * .9;
      const n = 6 + fl * 2, a0 = rnd(TAU);
      for (let i = 0; i < n; i++) { const a = a0 + i * TAU / n; eshot(b.x + cos(a) * (b.r + 2), b.y + sin(a) * (b.r + 2), cos(a) * 55, sin(a) * 55, 2); }
      ringFx(b.x, b.y, b.r, 90, .4, K.n, 1); sfx('ignite');
    }
  }
}

// drawn under everything: pulsing rings that show how far the pull reaches
function bodiesUnder() {
  for (const b of bodies) {
    if (!b.gm || b.gk <= .05) continue;
    if (b.gm < 0) {                         // repulsor: rings run outwards
      for (let i = 0; i < 2; i++) { const k = (b.t * .5 + i / 2) % 1; dots(b.x, b.y, 8 + b.range * k * .8, K[k < .6 ? '5' : '4'], 14 + floor(k * 14), b.t); }
      continue;
    }
    for (let i = 0; i < 3; i++) {
      const k = (b.t * .2 + i / 3) % 1, rr = b.range * (1 - k * .82);
      if (rr < b.r + 3) continue;
      dots(b.x, b.y, rr, K[k < .3 ? '3' : k < .75 ? '4' : '5'], floor(rr * 1.3), b.t * .15 * sign(b.spin || 1) + i);
    }
  }
}
function drawRingArc(b, front) {
  const rx = b.r * 1.95, ry = b.r * .45, cs = cos(b.rt), sn = sin(b.rt);
  for (let k = 0; k < 2; k++) {
    const m = 1 - k * .16;
    g.fillStyle = K[k ? 't' : 'u'];
    for (let i = 0; i < 44; i++) {
      const a = (front ? 0 : PI) + (i + .5) / 44 * PI, X = cos(a) * rx * m, Y = sin(a) * ry * m;
      g.fillRect(round(b.x + X * cs - Y * sn), round(b.y + X * sn + Y * cs), 1, 1);
    }
  }
}
function drawBody(b) {
  if (b.kind == 'well') return;
  const x = round(b.x), y = round(b.y), r = b.r;
  if (b.kind == 'planet' || b.kind == 'star') {
    // every world turns at its own speed and in its own direction; a chipped one is drawn smaller
    const im = b.img, f = ((floor(b.t * b.spin * (b.kind == 'star' ? 1.8 : 1)) % im.NF) + im.NF) % im.NF;
    const hs = round((im.S - 1) / 2 * r / b.r0);
    if (b.ring) drawRingArc(b, false);
    g.drawImage(im.c, f * im.S, 0, im.S, im.S, x - hs, y - hs, hs * 2 + 1, hs * 2 + 1);
    if (b.ring) drawRingArc(b, true);
    for (const sc of b.scars) {             // molten wounds where rock was torn away
      const sx = round(x + cos(sc.a) * sc.d * r), sy = round(y + sin(sc.a) * sc.d * r);
      g.fillStyle = K.k; g.fillRect(sx - sc.s, sy - sc.s, sc.s * 2 + 1, sc.s * 2 + 1);
      g.fillStyle = K[floor(b.t * 3 + sc.a) % 2 ? 'm' : 'l']; g.fillRect(sx - sc.s + 1, sy - sc.s + 1, sc.s, sc.s);
    }
    if (b.kind == 'star') {
      glow(x, y, r + 6 + sin(b.t * 6), K[STAR_GLOW[b.sub]], .3);
      if (b.warn) { glow(x, y, r + 12, K.n, .6); circ(x, y, r + 5 + (b.t * 30) % 5, K.n); }
    } else if (b.sub == 4 || b.scars.length) glow(x, y, r, K.l, .25);
  } else {
    // black hole / singularity: accretion disk here, the hole itself is bent space in the shader
    const tilt = b.kind == 'hole' ? .34 : .5, ds = r / b.r0;
    if (b.disk) for (const p of b.disk) {
      const X = cos(p.a) * p.R * ds, Y = sin(p.a) * p.R * tilt * ds;
      g.fillStyle = K[p.c];
      g.fillRect(round(x + X * .94 - Y * .34), round(y + X * .34 + Y * .94), 1, 1);
    }
    const pulse = b.kind == 'nova' ? 1 + sin(b.t * 20) * .12 : 1;
    if (b.off) return;
    fxs.lens.push({ x: b.x, y: b.y, r: r * pulse, s: b.kind == 'hole' ? 2.2 : 1.6 });
    if (!PFX.ok) { disc(x, y, r, K.w); circ(x, y, r + 1, K.n); }
    glow(x, y, r + 5, K.l, .35);
  }
}
// end of a wave: planets and stars drift off; black holes stay for the whole round and leave only with holes = true
function leaveBodies(holes = true) {
  for (const b of bodies) {
    if (b.kind == 'nova' || b.kind == 'well' || (b.kind == 'hole' && !holes)) continue;
    b.leaving = b.ghost = true;
  }
}
