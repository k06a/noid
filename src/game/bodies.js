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
// kind: 'planet' | 'star' | 'hole' | 'nova' (temporary singularity from the weapon)
function mkBody(kind, x, y, r, o = {}) {
  const b = {
    kind, x, y: y - 300, bx: x, by: y, r, inv: true, T: BODY_T, body: true,
    ey: o.ey === undefined ? 300 : o.ey, lv: 0, t: rnd(20), gk: 0, gm: 0, range: 0, soft: 0,
    seed: o.seed || rndi(1, 1e6), sub: o.sub || 0, ring: !!o.ring, rt: rnd(-.5, .5),
    orb: o.orb || null, wander: o.wander || null, fl: rnd(4, 8), leaving: false, dead: false, noG: !!o.noG,
  };
  if (kind == 'planet') {
    b.gm = 1500 * r * r + 1e5; b.range = 52 + r * 2.4; b.soft = r * r * .6;
    b.img = renderPlanet(r, b.seed, b.sub);
  } else if (kind == 'star') {
    b.gm = 2200 * r * r + 15e4; b.range = 62 + r * 2.6; b.soft = r * r * .6;
    b.img = renderStar(r, b.seed, STAR_TYPES[b.sub]);
  } else if (kind == 'hole') {
    b.gm = 11e4 * r + 2e5; b.range = 70 + r * 6; b.soft = r * r * 2.4;
    b.disk = [];
    for (let i = 0; i < 46; i++) { const R = r * rnd(1.7, 3.4); b.disk.push({ a: rnd(TAU), R, w: 9 / pow(R / r, 1.5) * (.8 + rnd(.4)), c: R < r * 2.1 ? 'o' : R < r * 2.6 ? 'n' : R < r * 3 ? 'm' : 'h' }); }
  } else {
    b.gm = 6e5; b.range = 78; b.soft = 60; b.ey = 0; b.y = y;
  }
  if (o.gm) b.gm *= o.gm;
  if (b.noG) b.gm = 0;
  bodies.push(b);
  if (kind == 'planet' || kind == 'star') solids.push(b);
  return b;
}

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
  b.x = b.bx; b.y = b.by - b.ey + b.lv;
  b.gk = D.grav * clamp(1 - b.ey / 50, 0, 1) * (b.leaving ? max(0, 1 - b.lv / 40) : 1);
  if (b.off) b.gk = 0;
  if (b.y - b.r > H + 40) b.dead = true;
  if (b.kind == 'hole') for (const p of b.disk) p.a += p.w * dt;
  if (b.kind == 'nova') novaStep(b, dt);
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
      dots(b.x, b.y, rr, K[k < .3 ? '3' : k < .75 ? '4' : '5'], floor(rr * 1.3), b.t * .15 + i);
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
  if (b.kind == 'planet') {
    const im = b.img, f = floor(b.t * 3.2) % im.NF;
    if (b.ring) drawRingArc(b, false);
    g.drawImage(im.c, f * im.S, 0, im.S, im.S, x - r, y - r, im.S, im.S);
    if (b.ring) drawRingArc(b, true);
    if (b.sub == 4) glow(x, y, r, K.l, .25);
  } else if (b.kind == 'star') {
    const im = b.img, f = floor(b.t * 7) % im.NF, hs = (im.S - 1) / 2;
    g.drawImage(im.c, f * im.S, 0, im.S, im.S, x - hs, y - hs, im.S, im.S);
    const gc = K[STAR_GLOW[b.sub]];
    glow(x, y, r + 6 + sin(b.t * 6), gc, .3);
    if (b.warn) { glow(x, y, r + 12, K.n, .6); circ(x, y, r + 5 + (b.t * 30) % 5, K.n); }
  } else {
    // black hole / singularity: accretion disk here, the hole itself is bent space in the shader
    const tilt = b.kind == 'hole' ? .34 : .5;
    if (b.disk) for (const p of b.disk) {
      const X = cos(p.a) * p.R, Y = sin(p.a) * p.R * tilt;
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
function leaveBodies() { for (const b of bodies) if (b.kind != 'nova' && b.kind != 'well') b.leaving = b.ghost = true; }
