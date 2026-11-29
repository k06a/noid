// ---------- weapons: everything that leaves the ship is bent by gravity ----------
// The gun has BARRELS (permanent +N pickups, timed xN multipliers) and a fire-RATE multiplier;
// the ammo type decides what each barrel throws. Picking the same ammo again raises its level (max 3).
const WPN = {
  pulse: { cd: .26, col: 'b' },
  arrow: { ammo: 70, cd: .22, col: 'n' },      // fast, pierce several targets
  rocket: { ammo: 22, cd: .42, col: 'j' },     // accelerate, explode
  swarm: { ammo: 26, cd: .34, col: 'm' },      // small homing missiles
  cluster: { ammo: 12, cd: .7, col: 'o' },     // bursts into a ring of arrows
  rico: { ammo: 40, cd: .3, col: 'f' },        // bounces off walls and targets
  laser: { ammo: 100, col: 'i' },
  plasma: { ammo: 14, cd: .48, col: 'b' },
  arc: { ammo: 34, cd: .25, col: 'f' },
  rail: { ammo: 8, cd: .75, col: 'e' },
  nova: { ammo: 3, cd: 1.3, col: '6' },
};
const MAX_BARRELS = 16, MAX_SHOTS = 300, SHOT_VOID = {};
const railTrails = [];
const gunBarrels = () => min(MAX_BARRELS, P.barrels * (P.bmulT > 0 ? P.bmul : 1));
const gunRate = () => (P.rmulT > 0 ? P.rmul : 1) * P.perk.rate * P.st.rate;

function giveWeapon(id) {
  const w = P.wpn;
  if (w && w.id == id) w.lvl = min(3, w.lvl + 1);
  else P.wpn = { id, lvl: min(3, 1 + P.perk.wl), ammo: 0 };
  P.wpn.ammo = WPN[id].ammo * (1 + .3 * (P.wpn.lvl - 1));
  P.wpn.max = P.wpn.ammo;
  P.cd = min(P.cd, .15);
}
function endWeapon() { P.wpn = null; popup(P.x, padY() - 14, T('w_pulse'), K.b); }
function shot(k, x, y, vx, vy, dmg, r = 1.5, life = 4) {
  if (shots.length >= MAX_SHOTS) return SHOT_VOID;         // hard cap: spectacle must never cost frames
  const s = { k, x, y, vx, vy, dmg: dmg * dmgK(), r, life, t: 0, pierce: false, hit: null, dead: false, tg: null, tt: 0, v0: hypot(vx, vy), pc: 0, b: 0, n: 0 };
  shots.push(s);
  return s;
}
// n barrels spread along the ship and fanned out a little; fn(x, angle from straight up)
function volley(n, fn) {
  const w = min(P.w - 8, (n - 1) * 5), fan = min(.5, .055 * (n - 1));
  for (let i = 0; i < n; i++) { const t = n > 1 ? i / (n - 1) - .5 : 0; fn(P.x + t * w, t * fan); }
  if ((P.droneT > 0 || P.perk.drones) && fn.length > 1) { fn(P.x - P.w / 2 - 8, 0); fn(P.x + P.w / 2 + 8, 0); }      // wingmen join every volley
}

function fireStep(dt) {
  P.cd -= dt;
  const pb = P.beam;               // the beam is traced once per rendered frame: keep that trace for the draw
  P.beam = null;
  if (P.dead) return;
  if (inp.fire && launchAll()) P.cd = max(P.cd, .12);
  if (!autoFire && !inp.fire) return;
  if (P.jam > 0) return;
  const w = P.wpn, id = w ? w.id : 'pulse', L = w ? w.lvl : 1, y = padY() - 6, n = gunBarrels(), rt = gunRate();
  if (id == 'laser') {
    P.beam = { lvl: L, n: min(3, ceil(n / 2)), k: 1 + .3 * (rt - 1), pts: pb ? pb.pts : [] };
    w.ammo -= dt * 15 / PWR_SLOW; P.muz = .05;
    if (w.ammo <= 0) endWeapon();
    return;
  }
  if (P.cd > 0) return;
  P.cd = WPN[id].cd / rt; P.muz = .07;
  if (id == 'pulse') { volley(n, (x, a) => shot('p', x, y, sin(a) * 270, -cos(a) * 270, 1)); sfx('shot'); }
  else if (id == 'arrow') {
    volley(n, (x, a) => { const s = shot('a', x, y, sin(a) * 380, -cos(a) * 380, 1, 1.5, 1.6); s.pc = 1 + L; s.hit = new Set(); });
    sfx('arrow');
  } else if (id == 'rocket') {
    volley(min(6, ceil(n / 2)), (x, a) => shot('r', x, y, sin(a) * 70, -cos(a) * 70, 3 + L, 2, 3));
    sfx('missile');
  } else if (id == 'swarm') {
    volley(min(6, n), (x, a) => { shot('m', x, y, sin(a * 3) * 90 + rnd(-12, 12), -80, 1 + L, 2, 4.5).tt = rnd(.1); });
    sfx('missile', 1.3);
  } else if (id == 'cluster') {
    volley(min(4, ceil(n / 3)), (x, a) => { shot('c', x, y, sin(a) * 170, -cos(a) * 170, 0, 2.5, rnd(.5, .62)).n = 6 + L * 2; });
    sfx('plasma', 1.4);
  } else if (id == 'rico') {
    volley(min(6, n), (x, a) => { shot('k', x, y, sin(a * 2.2) * 250, -cos(a * 2.2) * 250, 1, 2, 5).b = 3 + L; });
    sfx('rico');
  } else if (id == 'plasma') {
    volley(min(4, ceil(n / 3)), (x, a) => { const s = shot('o', x, y - 2, sin(a) * 150, -cos(a) * 150, 3 + L * 2, 4, 5); s.pierce = true; s.hit = new Set(); });
    sfx('plasma');
  } else if (id == 'arc') { fireArc(P.x, y, L, n); sfx('arc'); P.cd = max(P.cd, .08); }
  else if (id == 'rail') { const k = min(3, ceil(n / 2)); for (let i = 0; i < k; i++) fireRail(P.x + (i - (k - 1) / 2) * 9, y, L); }
  else if (id == 'nova') { shot('n', P.x, y, 0, -130, 0, 3, 1.1); sfx('nova'); }
  if (w && (w.ammo -= 1 / PWR_SLOW) <= 1e-6) endWeapon();
}

// march a "photon" up from the ship; gravity bends it. cb(x,y) returns true to stop.
// Near a black hole light meets the photon ring: inside PH_R hole radii its outward motion bleeds
// away and it winds round the hole on a tight spiral (PH_TURNS turns once settled, about 3 counting the way in) before it sinks in.
// RAYW is true while the photon is inside that zone, so beams can cut everything on the orbit.
const PH_R = 9, PH_TURNS = 2.5, PH_EPS = Math.log(PH_R) / (TAU * PH_TURNS), PH_EXTRA = 1100;
let RAYW = false;
function trace(x, y, v, maxLen, cb) {
  let dx = 0, dy = -1, extra = 0, ring = null, rd = 0;
  const pts = [x, y], ds = 2.5;
  RAYW = false;
  for (let l = 0; l < maxLen + extra; l += ds) {
    grav(x, y);
    dx += GX * ds / (v * v); dy += GY * ds / (v * v);
    let n = hypot(dx, dy); dx /= n; dy /= n;
    RAYW = false;
    for (let i = 0; i < bodies.length; i++) {
      const h = bodies[i];
      if (h.kind != 'hole' || h.gk <= .2) continue;
      const ox = x - h.x, oy = y - h.y, d2 = ox * ox + oy * oy, rc = h.r * PH_R;
      if (d2 > rc * rc) continue;
      const d = sqrt(d2) || 1, rx = ox / d, ry = oy / d;
      let ur = dx * rx + dy * ry, ut = -dx * ry + dy * rx;
      if (abs(ut) < .1 && ur < 0) break;                          // aimed at the centre: falls straight in
      ur += (-PH_EPS - ur) * min(1, ds * .55 * (1 - d / rc) * h.gk);
      ut = (ut < 0 ? -1 : 1) * sqrt(max(0, 1 - ur * ur));
      dx = ur * rx - ut * ry; dy = ur * ry + ut * rx;
      RAYW = true;
      if (ur < 0 && ur > -PH_EPS * 2.5 && extra < PH_EXTRA) extra += ds;
      ring = h; rd = d + ur * ds;
      break;
    }
    x += dx * ds; y += dy * ds;
    if (ring) {          // a straight step drifts outwards on a tight curve: put the photon back on its spiral
      const ox = x - ring.x, oy = y - ring.y, k = rd / (hypot(ox, oy) || 1);
      x = ring.x + ox * k; y = ring.y + oy * k; ring = null;
    }
    pts.push(x, y);
    if (x < 0 || x > W || y < TOPY || y > H) break;
    if (cb(x, y)) break;
  }
  RAYW = false;
  return pts;
}
function holeAt(x, y) {
  for (const h of bodies) if ((h.kind == 'hole' || h.kind == 'nova') && h.gk > .2 && (x - h.x) ** 2 + (y - h.y) ** 2 < h.r * h.r) return true;
  return false;
}
// laser: runs once per rendered frame while firing; one beam per pair of barrels (up to 3)
function beamFrame(dt) {
  const B = P.beam;
  if (!B) return;
  const dps = (13 + B.lvl * 6) * B.k * dmgK();
  B.pts = [];
  for (let j = 0; j < B.n; j++) {
    let left = B.lvl >= 3 ? 2 : 1, last = null;
    B.pts.push(trace(P.x + (j - (B.n - 1) / 2) * 8, padY() - 6, 330, 430, (x, y) => {
      if (holeAt(x, y)) return true;
      for (let i = 0; i < solids.length; i++) {
        const s = solids[i];
        if (s.dead || s.ghost || s == last || !hitTest(x, y, 1, s)) continue;
        damage(s, dps * dt * (RAYW ? .6 : 1), P);          // light wound round a hole has spent some of its bite
        if (chance(.5)) part(x, y, rnd(-50, 50), rnd(-50, 50), rnd(.15, .35), '7jihg', 1, 0, 2);
        last = s;
        if (s.inv || (!RAYW && --left <= 0)) return true;      // a ring-wound beam slices on through
      }
      return false;
    }));
  }
  sfx('laser');
}
function drawBeam() {
  const B = P.beam;
  if (!B) return;
  const fl = floor(timeNow * 40) % 2;
  for (const p of B.pts) {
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
      damage(s, (6 + L * 3) * dmgK(), P);
      sparks(px0, py0, 8, '7fed', 90, .4);
    }
    return false;
  });
  railTrails.push({ pts, l: .32, m: .32 });
  shock(x, y - 10, .35, 220); shake(2.5); aberr(2); sfx('rail');
  P.squash = .15;
}
// Lightning is a chain reaction: whatever is struck passes the charge on to its 2-3 nearest untouched
// neighbours, one generation per step. POWER = ammo level x barrels (timed xN boosts included) x the
// loadout's damage — the factors multiply — and it sets how far a jump reaches and how many steps it lives.
function fireArc(x, y, L, n) {
  const pw = (1 + .5 * (L - 1)) * (1 + .12 * (n - 1)) * dmgK();
  const R = min(100, (30 + 12 * pw) * P.st.rad), depth = min(6, 1 + floor(pw)), hit = new Set();
  let first = null, bd = 230 * 230;
  for (const s of solids) {                              // first strike: nearest target in a cone above the ship
    if (s.dead || s.inv || s.ghost || s.shd) continue;
    const dx = s.x - x, dy = s.y - y;
    if (dy > -8 || abs(dx) > -dy * .9) continue;
    const d = dx * dx + dy * dy;
    if (d < bd) { bd = d; first = s; }
  }
  if (!first) { bolt([[x, y], [x + rnd(-14, 14), y - 60]], K.f); return; }
  hit.add(first);
  arcStep([[x, y, first]], 0, R, depth, pw, hit);
}
function arcStep(front, gen, R, depth, pw, hit) {
  const next = [], dmg = 2 * dmgK() * pow(.85, gen), R2 = R * R;
  for (const [fx, fy, s] of front) {
    const sx = s.x, sy = s.y;
    if (bolts.length < 90) bolt([[fx, fy], [sx, sy]], gen ? K.e : K.f, .14);
    damage(s, dmg, P);
    sparks(sx, sy, 3, '7fed', 60, .3);
    if (gen >= depth) continue;
    // the charge jumps on: the nearest neighbours inside its reach, two of them — three when it is strong
    const cand = [];
    for (let i = 0; i < solids.length; i++) {
      const o = solids[i];
      if (o.dead || o.inv || o.ghost || o.shd || hit.has(o)) continue;
      const d = (o.x - sx) * (o.x - sx) + (o.y - sy) * (o.y - sy);
      if (d < R2) cand.push([d, o]);
    }
    cand.sort((a, b) => a[0] - b[0]);
    for (let i = 0, br = 2 + (chance(min(.9, .22 * pw)) ? 1 : 0); i < br && i < cand.length && hit.size < 48; i++) { hit.add(cand[i][1]); next.push([sx, sy, cand[i][1]]); }
  }
  if (next.length) { later(.06, () => arcStep(next, gen + 1, R, depth, pw, hit)); sfx('arc', 1 + gen * .14, .6); }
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
// a cluster shell opens into a ring of piercing arrows
function clusterBurst(s) {
  const a0 = rnd(TAU);
  for (let i = 0; i < s.n; i++) {
    const a = a0 + i * TAU / s.n, q = shot('a', s.x, s.y, cos(a) * 300, sin(a) * 300, 1, 1.5, .8);
    q.pc = 1; q.hit = new Set();
  }
  boom(s.x, s.y, 1.6, '7onml', true); ringFx(s.x, s.y, 2, 120, .22, K.o); sfx('spread');
}
function shotExpire(s) {
  if (s.k == 'n') detonateNova(s.x, s.y);
  else if (s.k == 'm') { blast(s.x, s.y, 9, 1, P); boom(s.x, s.y, 1, '7nml', true); }
  else if (s.k == 'r') { blast(s.x, s.y, 14, 2, P); boom(s.x, s.y, 1.6, '7jihg'); }
  else if (s.k == 'c') clusterBurst(s);
}

function shotsStep(dt) {
  for (const s of shots) {
    if (s.dead) continue;
    s.t += dt;
    if ((s.life -= dt) <= 0) { s.dead = true; shotExpire(s); continue; }
    const k = s.k;
    grav(s.x, s.y);
    const gk = k == 'n' ? .3 : 1;
    s.vx += GX * dt * gk; s.vy += GY * dt * gk;
    if (k != 'n' && holeCapture(s, dt) && s.life < 1.2) s.life += dt * .5;      // orbiting bullets linger a little
    if (k == 'm') {                                     // homing
      if ((s.tt -= dt) <= 0) { s.tt = .15; s.tg = nearestTarget(s.x, s.y - 30, 150); }
      const tg = s.tg;
      let ax = 0, ay = -1;
      if (tg && !tg.dead) { const d = hypot(tg.x - s.x, tg.y - s.y) || 1; ax = (tg.x - s.x) / d; ay = (tg.y - s.y) / d; }
      s.vx += ax * 620 * dt; s.vy += ay * 620 * dt;
      const sp = hypot(s.vx, s.vy);
      if (sp > 210) { s.vx *= 210 / sp; s.vy *= 210 / sp; }
      if (chance(.3)) part(s.x, s.y, -s.vx * .2 + rnd(-8, 8), -s.vy * .2 + rnd(-8, 8), rnd(.2, .4), 'onmts3', 1, 0, 1);
    } else if (k == 'r') {                              // rocket: keeps accelerating along its heading
      const sp = hypot(s.vx, s.vy) || 1, ns = min(430, sp + 620 * dt);
      s.vx *= ns / sp; s.vy *= ns / sp; s.v0 = ns;
      if (chance(.35)) part(s.x, s.y, -s.vx * .1 + rnd(-10, 10), -s.vy * .1 + rnd(-10, 10), rnd(.2, .45), '7nmlts', 1, 0, 1);
    } else if (k == 'c') {
      const d = 1 - min(1, dt * 1.5); s.vx *= d; s.vy *= d;
    }
    s.x += s.vx * dt; s.y += s.vy * dt;
    if (k == 'k') {                                     // ricochet: walls throw it back
      if (s.x < 2 || s.x > W - 2) { s.vx = s.x < 2 ? abs(s.vx) : -abs(s.vx); s.b--; }
      if (s.y < TOPY + 2) { s.vy = abs(s.vy); s.b--; }
      if (s.b < 0) { s.dead = true; continue; }
    }
    if (s.x < -6 || s.x > W + 6 || s.y < TOPY - 4 || s.y > H + 6) { s.dead = true; continue; }
    if (holeAt(s.x, s.y)) { s.dead = true; part(s.x, s.y, 0, 0, .2, '7n', 1); continue; }
    if (k == 'o') for (const e of eshots) { const dx = e.x - s.x, dy = e.y - s.y; if (dx * dx + dy * dy < 36) { e.dead = true; part(e.x, e.y, 0, 0, .2, 'fb9', 1); } }
    for (let i = 0; i < solids.length; i++) {
      const o = solids[i];
      if (o.dead || o.ghost || !hitTest(s.x, s.y, s.r, o)) continue;
      if (s.hit) { if (s.hit.has(o)) continue; s.hit.add(o); }
      if (k == 'n' || k == 'c') { s.dead = true; shotExpire(s); break; }
      if (o.mir && !o.inv && (k == 'p' || k == 'a' || k == 'k')) {            // mirror plating throws bullets back
        s.dead = true; eshot(s.x, s.y, s.vx * .25 + rnd(-15, 15), 80, 1); sfx('zap'); o.flash = .08; break;
      }
      const nx = CNX, ny = CNY;
      damage(o, s.dmg, P);
      if (k == 'm' || k == 'r') { s.dead = true; shotExpire(s); break; }
      part(s.x, s.y, rnd(-30, 30), rnd(10, 50), .2, k == 'a' ? '7nm' : k == 'k' ? '7fe' : '7ba', 1);
      if (k == 'k') {
        const dn = s.vx * nx + s.vy * ny;
        if (dn < 0) { s.vx -= 2 * dn * nx; s.vy -= 2 * dn * ny; }
        s.x += nx * 2; s.y += ny * 2;
        if (--s.b < 0) s.dead = true;
        break;
      }
      if (k == 'a') { if (o.inv || --s.pc < 0) { s.dead = true; break; } continue; }
      if (!s.pierce || o.inv) { s.dead = true; break; }
    }
  }
  for (const r of railTrails) if ((r.l -= dt) <= 0) r.dead = true;
  prune(railTrails);
}
function drawShots() {
  const many = shots.length > 120;                      // crowded sky: cheaper strokes, no per-bullet glow
  for (const s of shots) {
    const x = round(s.x), y = round(s.y), k = s.k;
    if (k == 'p' || k == 'a' || k == 'r' || k == 'm') {  // streaks laid along the heading: they lean as gravity turns them
      const sp = hypot(s.vx, s.vy) || 1, ux = s.vx / sp, uy = s.vy / sp;
      if (k == 'p') {
        line(x - ux * 4, y - uy * 4, x - ux * 2, y - uy * 2, K.a);
        line(x - ux * 1.5, y - uy * 1.5, x + ux * 2, y + uy * 2, K.f);
        if (!many) { gg.globalAlpha = .8; line(x - ux * 4, y - uy * 4, x + ux * 2, y + uy * 2, K.a, gg); gg.globalAlpha = 1; }
      } else if (k == 'a') {
        line(x - ux * 5, y - uy * 5, x + ux * 3, y + uy * 3, K.n);
        g.fillStyle = K['7']; g.fillRect(round(x + ux * 4), round(y + uy * 4), 1, 1);
        g.fillStyle = K.m;
        g.fillRect(round(x - ux * 5 - uy * 1.5), round(y - uy * 5 + ux * 1.5), 1, 1); g.fillRect(round(x - ux * 5 + uy * 1.5), round(y - uy * 5 - ux * 1.5), 1, 1);
        g.fillRect(round(x + ux * 2 - uy * 1.5), round(y + uy * 2 + ux * 1.5), 1, 1); g.fillRect(round(x + ux * 2 + uy * 1.5), round(y + uy * 2 - ux * 1.5), 1, 1);
        if (!many) { gg.globalAlpha = .7; line(x - ux * 4, y - uy * 4, x + ux * 4, y + uy * 4, K.m, gg); gg.globalAlpha = 1; }
      } else {
        const big = k == 'r';
        line(x - ux * (big ? 4 : 2), y - uy * (big ? 4 : 2), x + ux * 2, y + uy * 2, K.v);
        if (big) line(x - ux * 4 + uy, y - uy * 4 - ux, x + ux + uy, y + uy - ux, K.u);
        g.fillStyle = K.i; g.fillRect(round(x + ux * 3), round(y + uy * 3), 1, 1);
        g.fillStyle = K.n; g.fillRect(round(x - ux * (big ? 5.5 : 3.5)), round(y - uy * (big ? 5.5 : 3.5)), 1, 1);
        glow(x - ux * 4, y - uy * 4, big ? 3 : 2, K.m, .8);
      }
    } else if (k == 'k') {
      const w = floor(s.t * 18) % 2;
      g.fillStyle = K.e; g.fillRect(x - 2, y - 2, 4, 4);
      g.fillStyle = K[w ? '7' : 'f']; if (w) { g.fillRect(x - 2, y - 1, 4, 2); } else g.fillRect(x - 1, y - 2, 2, 4);
      if (!many) glowRect(x - 3, y - 3, 6, 6, K.e, .7);
    } else if (k == 'c') {
      disc(x, y, 2, K.o); g.fillStyle = K[floor(s.t * 20) % 2 ? 'i' : 'm']; g.fillRect(x - 1, y - 1, 2, 2);
      glow(x, y, 5, K.n, .8);
    } else if (k == 'o') {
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
