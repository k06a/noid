// ---------- weapons: everything that leaves the ship is bent by gravity ----------
// ammo: shots (or beam "fuel"); picking the same weapon again raises its level (max 3)
const WPN = {
  pulse: { cd: .26, col: 'b' },
  twin: { ammo: 110, cd: .1, col: 'n' },
  spread: { ammo: 40, cd: .3, col: 'm' },
  laser: { ammo: 100, col: 'i' },
  missile: { ammo: 16, cd: .36, col: 'j' },
  plasma: { ammo: 14, cd: .48, col: 'b' },
  arc: { ammo: 34, cd: .25, col: 'f' },
  rail: { ammo: 8, cd: .75, col: 'e' },
  nova: { ammo: 3, cd: 1.3, col: '6' },
};
const railTrails = [];

function giveWeapon(id) {
  const w = P.wpn;
  if (w && w.id == id) w.lvl = min(3, w.lvl + 1);
  else P.wpn = { id, lvl: 1, ammo: 0 };
  P.wpn.ammo = WPN[id].ammo * (1 + .3 * (P.wpn.lvl - 1));
  P.wpn.max = P.wpn.ammo;
  P.cd = min(P.cd, .15);
}
function shot(k, x, y, vx, vy, dmg, r = 1.5, life = 4) {
  const s = { k, x, y, vx, vy, dmg, r, life, t: 0, pierce: false, hit: null, dead: false, tg: null, tt: 0, v0: hypot(vx, vy) };
  shots.push(s);
  return s;
}

function fireStep(dt) {
  P.cd -= dt;
  P.beam = null;
  if (P.dead) return;
  if (inp.fire && launchAll()) P.cd = max(P.cd, .12);
  if (!autoFire && !inp.fire) return;
  if (P.jam > 0) return;
  const w = P.wpn, id = w ? w.id : 'pulse', L = w ? w.lvl : 1, x = P.x, y = padY() - 6;
  if (id == 'laser') { P.beam = { lvl: L }; w.ammo -= dt * 15; P.muz = .05; if (w.ammo <= 0) P.wpn = null; return; }
  if (P.cd > 0) return;
  P.cd = WPN[id].cd; P.muz = .07;
  if (id == 'pulse') { shot('p', x, y, 0, -270, 1); sfx('shot'); }
  else if (id == 'twin') {
    shot('t', x - 5, y, 0, -330, 1); shot('t', x + 5, y, 0, -330, 1);
    if (L > 1) shot('t', x, y - 2, 0, -330, L - 1);
    sfx('twin');
  } else if (id == 'spread') {
    const n = 3 + L * 2;
    for (let i = 0; i < n; i++) { const a = (i - (n - 1) / 2) * .13; shot('s', x, y, sin(a) * 250, -cos(a) * 250, 1, 1.5, 1.6); }
    sfx('spread');
  } else if (id == 'missile') {
    for (let i = 0; i < L; i++) { const s = shot('m', x + (i - (L - 1) / 2) * 8, y, (i - (L - 1) / 2) * 40 + rnd(-10, 10), -90, 6, 2, 5); s.tt = i * .05; }
    sfx('missile');
  } else if (id == 'plasma') {
    const s = shot('o', x, y - 2, 0, -150, 3 + L * 2, 4, 5); s.pierce = true; s.hit = new Set();
    sfx('plasma');
  } else if (id == 'arc') { fireArc(x, y, L); sfx('arc'); }
  else if (id == 'rail') { fireRail(x, y, L); }
  else if (id == 'nova') { shot('n', x, y, 0, -130, 0, 3, 1.1); sfx('nova'); }
  if (w && --w.ammo <= 0) { P.wpn = null; popup(P.x, padY() - 14, T('w_pulse'), K.b); }
}

// march a "photon" up from the ship; gravity bends it. cb(x,y) returns true to stop.
function trace(x, y, v, maxLen, cb) {
  let dx = 0, dy = -1;
  const pts = [x, y], ds = 2.5;
  for (let l = 0; l < maxLen; l += ds) {
    grav(x, y);
    dx += GX * ds / (v * v); dy += GY * ds / (v * v);
    const n = hypot(dx, dy); dx /= n; dy /= n;
    x += dx * ds; y += dy * ds;
    pts.push(x, y);
    if (x < 0 || x > W || y < TOPY || y > H) break;
    if (cb(x, y)) break;
  }
  return pts;
}
function holeAt(x, y) {
  for (const h of bodies) if ((h.kind == 'hole' || h.kind == 'nova') && h.gk > .2 && (x - h.x) ** 2 + (y - h.y) ** 2 < h.r * h.r) return true;
  return false;
}
// laser: runs once per rendered frame while the button is held
function beamFrame(dt) {
  const B = P.beam;
  if (!B) return;
  const dps = 13 + B.lvl * 6;
  let left = B.lvl >= 3 ? 2 : 1, last = null;
  B.pts = trace(P.x, padY() - 6, 330, 430, (x, y) => {
    if (holeAt(x, y)) return true;
    for (let i = 0; i < solids.length; i++) {
      const s = solids[i];
      if (s.dead || s.ghost || s == last || !hitTest(x, y, 1, s)) continue;
      damage(s, dps * dt, P);
      if (chance(.5)) part(x, y, rnd(-50, 50), rnd(-50, 50), rnd(.15, .35), '7jihg', 1, 0, 2);
      last = s;
      if (s.inv || --left <= 0) return true;
    }
    return false;
  });
  sfx('laser');
}
function drawBeam() {
  const B = P.beam;
  if (!B || !B.pts) return;
  const p = B.pts, fl = floor(timeNow * 40) % 2;
  for (let i = 2; i < p.length; i += 2) {
    const x = round(p[i]), y = round(p[i + 1]);
    g.fillStyle = K[fl ? 'i' : 'j']; g.fillRect(x - 1, y - 1, 3, 3);
    gg.fillStyle = K.i; gg.fillRect(x - 2, y - 1, 5, 3);
  }
  g.fillStyle = K['7'];
  for (let i = 2; i < p.length; i += 2) g.fillRect(round(p[i]), round(p[i + 1]) - 1, 1, 3);
  const n = p.length;
  glow(p[n - 2], p[n - 1], 5, K.i, .9);
  disc(p[n - 2], p[n - 1], 2, K['7']);
}
function fireRail(x, y, L) {
  const hit = new Set();
  const pts = trace(x, y, 620, 460, (px0, py0) => {
    if (holeAt(px0, py0)) return true;
    for (let i = 0; i < solids.length; i++) {
      const s = solids[i];
      if (s.dead || s.ghost || hit.has(s) || !hitTest(px0, py0, 2, s)) continue;
      hit.add(s);
      if (s.inv) return true;
      damage(s, 6 + L * 3, P);
      sparks(px0, py0, 8, '7fed', 90, .4);
    }
    return false;
  });
  railTrails.push({ pts, l: .32, m: .32 });
  shock(x, y - 10, .35, 220); shake(2.5); aberr(2); sfx('rail');
  P.squash = .15;
}
function fireArc(x, y, L) {
  const hit = new Set(), pts = [[x, y]];
  let cx = x, cy = y, range = 230;
  for (let n = 0; n < 2 + L * 2; n++) {
    let best = null, bd = range * range;
    for (const s of solids) {
      if (s.dead || s.inv || s.ghost || hit.has(s)) continue;
      const dx = s.x - cx, dy = s.y - cy;
      if (n == 0 && (dy > -8 || abs(dx) > -dy * .9)) continue;      // first jump: a cone above the ship
      const d = dx * dx + dy * dy;
      if (d < bd) { bd = d; best = s; }
    }
    if (!best) break;
    hit.add(best); pts.push([best.x, best.y]);
    cx = best.x; cy = best.y; range = 46;
    damage(best, 2, P);
    sparks(cx, cy, 5, '7fed', 60, .3);
  }
  if (pts.length == 1) pts.push([x + rnd(-14, 14), y - 60]);
  bolt(pts, K.f);
}
// singularity bomb: a short-lived black hole that eats bullets and grinds whatever is near
function detonateNova(x, y) {
  const b = mkBody('nova', x, y, 5);
  b.life = 2.8; b.tick = 0;
  shock(x, y, .6, 90); sfx('suck', .6); ringFx(x, y, 30, -70, .4, K['6']);
}
function novaStep(b, dt) {
  b.life -= dt; b.tick -= dt;
  if (b.tick <= 0) { b.tick = .22; blast(b.x, b.y, 24, 1, P); for (let i = 0; i < 3; i++) { const a = rnd(TAU); part(b.x + cos(a) * 30, b.y + sin(a) * 30, -cos(a) * 80, -sin(a) * 80, .35, '6547', 1, 0, 0); } }
  for (const e of eshots) { const dx = e.x - b.x, dy = e.y - b.y; if (dx * dx + dy * dy < 64) e.dead = true; }
  if (b.life <= 0) {
    b.dead = true;
    blast(b.x, b.y, 36, 6, P);
    boom(b.x, b.y, 3.5, '7654321'); shock(b.x, b.y, 1.2, 190);
  }
}

function shotsStep(dt) {
  for (const s of shots) {
    s.t += dt;
    if ((s.life -= dt) <= 0) {
      s.dead = true;
      if (s.k == 'n') detonateNova(s.x, s.y); else if (s.k == 'm') { blast(s.x, s.y, 13, 2, P); boom(s.x, s.y, 1.5, '7jihg'); }
      continue;
    }
    grav(s.x, s.y);
    const gk = s.k == 'n' ? .3 : 1;
    s.vx += GX * dt * gk; s.vy += GY * dt * gk;
    if (s.k != 'n' && holeCapture(s, dt) && s.life < 1.2) s.life += dt * .5;      // orbiting bullets linger a little
    if (s.k == 'm') {                                   // homing missile
      if ((s.tt -= dt) <= 0) { s.tt = .15; s.tg = nearestTarget(s.x, s.y - 30, 150); }
      const tg = s.tg;
      let ax = 0, ay = -1;
      if (tg && !tg.dead) { const d = hypot(tg.x - s.x, tg.y - s.y) || 1; ax = (tg.x - s.x) / d; ay = (tg.y - s.y) / d; }
      s.vx += ax * 620 * dt; s.vy += ay * 620 * dt;
      const sp = hypot(s.vx, s.vy);
      if (sp > 210) { s.vx *= 210 / sp; s.vy *= 210 / sp; }
      if (chance(.5)) part(s.x, s.y, -s.vx * .2 + rnd(-8, 8), -s.vy * .2 + rnd(-8, 8), rnd(.2, .5), 'onmts3', 1, 0, 1);
    }
    s.x += s.vx * dt; s.y += s.vy * dt;
    if (s.x < -6 || s.x > W + 6 || s.y < TOPY - 4 || s.y > H + 6) { s.dead = true; continue; }
    if (holeAt(s.x, s.y)) { s.dead = true; part(s.x, s.y, 0, 0, .2, '7n', 1); continue; }
    if (s.k == 'o') for (const e of eshots) { const dx = e.x - s.x, dy = e.y - s.y; if (dx * dx + dy * dy < 36) { e.dead = true; part(e.x, e.y, 0, 0, .2, 'fb9', 1); } }
    for (let i = 0; i < solids.length; i++) {
      const o = solids[i];
      if (o.dead || o.ghost || !hitTest(s.x, s.y, s.r, o)) continue;
      if (s.hit) { if (s.hit.has(o)) continue; s.hit.add(o); }
      if (s.k == 'n') { s.dead = true; detonateNova(s.x, s.y); break; }
      if (o.mir && !o.inv && (s.k == 'p' || s.k == 't' || s.k == 's')) {          // mirror plating throws bullets back
        s.dead = true; eshot(s.x, s.y, s.vx * .25 + rnd(-15, 15), 80, 1); sfx('zap'); o.flash = .08; break;
      }
      damage(o, s.dmg, P);
      if (s.k == 'm') { blast(s.x, s.y, 13, 2, P); boom(s.x, s.y, 1.5, '7jihg'); }
      else part(s.x, s.y, rnd(-30, 30), rnd(10, 50), .2, '7' + WPN[s.k == 'p' ? 'pulse' : s.k == 't' ? 'twin' : s.k == 's' ? 'spread' : 'plasma'].col, 1);
      if (!s.pierce || o.inv) { s.dead = true; break; }
    }
  }
  for (const r of railTrails) if ((r.l -= dt) <= 0) r.dead = true;
  prune(railTrails);
}
function drawShots() {
  for (const s of shots) {
    const x = round(s.x), y = round(s.y);
    if (s.k == 'p' || s.k == 't') {                    // a streak laid along the bullet's heading: it leans as gravity turns it
      const sp = hypot(s.vx, s.vy) || 1, ux = s.vx / sp, uy = s.vy / sp, tw = s.k == 't';
      line(x - ux * 4, y - uy * 4, x - ux * 2, y - uy * 2, K[tw ? 'm' : 'a']);
      line(x - ux * 1.5, y - uy * 1.5, x + ux * 2, y + uy * 2, K[tw ? 'o' : 'f']);
      gg.globalAlpha = .8; line(x - ux * 4, y - uy * 4, x + ux * 2, y + uy * 2, K[tw ? 'm' : 'a'], gg); gg.globalAlpha = 1;
    }
    else if (s.k == 's') { g.fillStyle = K.n; g.fillRect(x - 1, y - 1, 2, 2); glowRect(x - 1, y - 1, 3, 3, K.m, .7); }
    else if (s.k == 'm') {
      const a = atan2(s.vy, s.vx), cx = cos(a), sy = sin(a);
      g.fillStyle = K.v; g.fillRect(x - 1, y - 1, 3, 3);
      g.fillStyle = K.i; g.fillRect(round(x + cx * 2), round(y + sy * 2), 1, 1);
      g.fillStyle = K.n; g.fillRect(round(x - cx * 2.5), round(y - sy * 2.5), 1, 1);
      glow(x - cx * 3, y - sy * 3, 2, K.m, .8);
    } else if (s.k == 'o') {
      const w = floor(s.t * 14) % 2;
      disc(x, y, 4, K.a); disc(x, y, 3, K.b); disc(x - 1, y - 1, 1 + w, K['7']);
      glow(x, y, 8, K.a, .7);
    } else {
      disc(x, y, 3, K['5']); disc(x, y, 2, K.w); px(x, y, K['7']);
      circ(x, y, 3 + floor(s.t * 12) % 3, K['6']);
      glow(x, y, 6, K['5'], .8);
    }
  }
  for (const r of railTrails) {
    const k = r.l / r.m, p = r.pts, c = k > .6 ? '7' : k > .3 ? 'f' : 'e';
    for (let i = 0; i < p.length; i += 2) {
      const x = round(p[i]), y = round(p[i + 1]), w = k > .5 ? 2 : 1;
      g.fillStyle = K[c]; g.fillRect(x - w, y - 1, w * 2 + 1, 3);
      gg.globalAlpha = k; gg.fillStyle = K.e; gg.fillRect(x - 3, y - 1, 7, 3); gg.globalAlpha = 1;
    }
  }
}
