// ---------- invaders: formations that march and dive, plus free flyers ----------
const EK = {
  grunt: { s: 'eGrunt', hp: 1, sc: 50, hw: 5, hh: 4, drop: .09, ramp: '7ba98' },
  aimer: { s: 'eAimer', hp: 2, sc: 80, hw: 5, hh: 4, drop: .11, ramp: '7jihg' },
  diver: { s: 'eDiver', hp: 1, sc: 70, hw: 5, hh: 4, drop: .1, ramp: '7onmlk' },
  tank: { s: 'eTank', hp: 5, sc: 150, hw: 6, hh: 5, drop: .2, ramp: 'vutsi' },
  split: { s: 'eSplit', hp: 2, sc: 90, hw: 5, hh: 3, drop: .1, ramp: 'orqp' },
  bomber: { s: 'eBomb', hp: 3, sc: 120, hw: 6, hh: 4, drop: .16, ramp: '76543' },
  weaver: { s: 'eWeav', hp: 2, sc: 100, hw: 5, hh: 3, drop: .14, ramp: '7fedc', free: 1 },
  carrier: { s: 'eCarr', hp: 12, sc: 400, hw: 11, hh: 6, drop: 1, ramp: '7vutb' },
  phantom: { s: 'ePhan', hp: 2, sc: 110, hw: 5, hh: 4, drop: .12, ramp: '7654' },
  sniper: { s: 'eSnip', hp: 3, sc: 130, hw: 5, hh: 5, drop: .15, ramp: '7jihg' },
  grav: { s: 'eGrav', hp: 5, sc: 160, hw: 6, hh: 5, drop: .2, ramp: '7654b' },
  seeker: { s: 'eSeek', hp: 1, sc: 40, hw: 4, hh: 3, drop: .05, ramp: '7jih', free: 1 },           // homes in on the ship
  shielder: { s: 'eShld', hp: 3, sc: 140, hw: 5, hh: 4, drop: .22, ramp: '7fba9' },             // bubbles its neighbours
  spinner: { s: 'eSpin', hp: 4, sc: 150, hw: 5, hh: 5, drop: .22, ramp: '7vutn', free: 1 },      // sprays in four directions
  thief: { s: 'eThief', hp: 2, sc: 120, hw: 4, hh: 4, drop: .3, ramp: '7654n', free: 1, noreq: 1 }, // snatches falling bonuses
  charger: { s: 'eRam', hp: 3, sc: 130, hw: 5, hh: 5, drop: .16, ramp: 'vutsm' },               // rams straight down
  healer: { s: 'eHeal', hp: 2, sc: 120, hw: 5, hh: 4, drop: .2, ramp: '7vrq' },                 // patches up the pack
  mini: { s: 'eMini', hp: 1, sc: 25, hw: 3, hh: 2, drop: .03, ramp: 'orq', free: 1 },
  bomb: { s: 'bomb', hp: 1, sc: 30, hw: 3, hh: 3, r: 3, drop: 0, ramp: '7nml', free: 1, noreq: 1 },
  meteor: { s: 'rockS', hp: 2, sc: 40, hw: 3, hh: 3, r: 3.3, drop: .06, ramp: 'utss3', free: 1, noreq: 1 },
};
let formations = [];
const HORIZON_R = 24;        // 'event horizon' perk: enemy bullets this close to the ship are swallowed

// enemy bullet. k: 0 pellet, 1 reflected, 2 plasma, 3 heavy
function eshot(x, y, vx, vy, k = 0) {
  if (eshots.length > 140 || P.emp > 0) return;      // EMP: every enemy gun is silent
  eshots.push({ x, y, vx, vy, k, r: k == 3 ? 3 : 1.5, dmg: [8, 6, 10, 14][k], life: 9, t: 0, dead: false, v0: hypot(vx, vy) });
}
function aimShot(x, y, spd, spread, k = 0) {
  const a = atan2(padY() - y, P.x - x) + rnd(-spread, spread), s = spd * D.bspd;
  eshot(x, y, cos(a) * s, sin(a) * s, k);
  sfx('ebul');
}

const FOE_T = {
  kill(e) {
    const k = e.K, rf = e.rf === undefined ? 1 : e.rf;      // rf: packs that arrive while math tasks are open pay less and less
    award(k.sc * (e.elite ? 2 : 1) * rf, e.x, e.y);
    maybeDrop(e.x, e.y, k.drop * (e.elite ? 2 : 1) * rf);
    const big = e.hw > 8 ? 3.2 : e.hw > 5 ? 2 : e.hw < 4 ? 1 : 1.5;
    boom(e.x, e.y, big, k.ramp);
    if (big > 1) debris(e.x, e.y, 4, k.ramp);
    if (e.k == 'split') for (const d of [-5, 5]) { const m = mkFoe('mini', e.x + d, e.y); m.ey = 0; m.vx = d * 8; }
    if (e.k == 'bomb') bombBlast(e, false);
    if (e.loot) { spawnDrop(e.x, e.y, e.loot); spawnDrop(e.x + 8, e.y - 6, pickDrop()); }      // the thief gives it back, with interest
    if ((e.elite || e.hw > 8) && e.y < H - 80 && chance(.5 * rf)) spawnDrop(e.x, e.y, pickDrop());
    if (D.revenge && !k.noreq && e.y < H - 90 && chance(D.revenge)) aimShot(e.x, e.y, 75, .1, 2);
  },
  hurt() { sfx('ehit'); },
  draw: drawFoe,
};

function mkFoe(kind, x, y, o = {}) {
  const k = EK[kind];
  const hp = ceil(k.hp * (k.noreq ? 1 : D.ehp * (1 + (roundN - 1) * .06)));
  const e = {
    k: kind, K: k, T: FOE_T, x, y, hw: k.hw, hh: k.hh, r: k.r || 0, hp, max: hp, flash: 0, st: k.free ? 3 : 0, t: rnd(6), ph: rnd(TAU),
    cd: rnd(1.5, 4), cd2: rnd(3, 6.5), form: o.form || null, fx: o.fx || 0, fy: o.fy || 0, vx: 0, vy: 0, sh: 0, elite: false,
    ghost: false, dead: false, spr: k.s, noreq: !!(k.noreq || o.noreq), aim: 0, beam: 0, bx: 0, ey: 0, cy: o.cy || 60, ob: null, oR: 0, oa: 0, ow: 0, tx: x, ty: y, tt: 0,
  };
  if (!k.noreq && kind != 'mini' && (o.elite === undefined ? chance(D.elite) : o.elite)) {
    e.elite = true; e.sh = 2; e.hp = e.max = ceil(hp * 1.5);
    if (SP[k.s + 'E']) e.spr = k.s + 'E';
  }
  if (kind == 'grav') bodies.push({ kind: 'well', own: e, x, y, r: 0, gm: -42e4, range: 48, soft: 90, gk: 0, t: rnd(9), dead: false });
  if (kind == 'weaver' || kind == 'spinner') e.ey = 120;
  foes.push(e); solids.push(e);
  return e;
}

// rows: array of kind names (top row first). o: sx, sy, spd, maxY, mask(c,r)
function mkFormation(cx, y, cols, rows, o = {}) {
  const sx = o.sx || 16, sy = o.sy || 13;
  const f = { x: cx, y: y - 300, by: y, ey: 300, lv: 0, dir: rsign(), spd: (o.spd || 11) * D.espd * pow(wideK(), .5), n: 0, total: 0, maxY: o.maxY || H - 150, fireT: rnd(1.5, 3), diveT: rnd(3, 6), members: [], dead: false };
  for (let r = 0; r < rows.length; r++) for (let c = 0; c < cols; c++) {
    if (o.mask && !o.mask(c, r)) continue;
    const kind = rows[r] == 'grav' && c % 4 != 1 ? 'aimer' : rows[r], w = kind == 'carrier' ? 2 : 1;      // a repulsor every fourth slot is plenty
    if (w == 2 && c % 2) continue;
    f.members.push(mkFoe(kind, cx, -40, { form: f, fx: (c - (cols - 1) / 2 + (w - 1) / 2) * sx, fy: r * sy }));
  }
  f.total = f.n = f.members.length;
  formations.push(f);
  return f;
}
// a squad circling a planet, a star or a black hole; it travels with its host
function mkSquad(body, R, n, kinds, w) {
  for (let i = 0; i < n; i++) {
    const e = mkFoe(pick(kinds), body.x, body.y - 400);
    e.st = 4; e.ob = body; e.oR = R; e.oa = i * TAU / n; e.ow = w; e.cd = rnd(2, 6);
  }
  body.ext = max(body.ext, R + 6);
}
function formStep(f, dt) {
  if (f.ey > 0) f.ey = max(0, f.ey - dt * (50 + f.ey * 2.4));
  let lo = 1e9, hi = -1e9, low = -1e9, n = 0, inSlot = 0;
  for (const e of f.members) {
    if (e.dead) continue;
    n++;
    if (e.st) continue;
    inSlot++;
    lo = min(lo, e.fx - e.hw); hi = max(hi, e.fx + e.hw); low = max(low, e.fy);
  }
  f.n = n;
  if (!n) { f.dead = true; return; }
  f.y = f.by - f.ey;
  if (f.ey > 0) return;
  if (inSlot) {
    f.x += f.dir * f.spd * (1 + 1.7 * (1 - n / f.total)) * dt;
    let turn = false;
    if (f.x + hi > W - 3) { f.x = W - 3 - hi; f.dir = -1; turn = true; } else if (f.x + lo < 3) { f.x = 3 - lo; f.dir = 1; turn = true; }
    if (turn && f.by + low < f.maxY) f.by += 4;
  }
  // volley: someone on the bottom edge of the pack fires
  if ((f.fireT -= dt) <= 0) {
    f.fireT = max(.3, rnd(1.1, 2.3) / D.fire / (1 + roundN * .05) * (.6 + 4 / (n + 4)));
    const c = f.members.filter(e => !e.dead && !e.st && !e.ghost && !f.members.some(q => q != e && !q.dead && !q.st && abs(q.fx - e.fx) < 8 && q.fy > e.fy));
    if (c.length) foeFire(pick(c));
  }
  if ((f.diveT -= dt) <= 0) {
    f.diveT = rnd(4, 8) / D.dive;
    const c = f.members.filter(e => !e.dead && !e.st && (e.k == 'diver' || e.k == 'grunt' || e.k == 'split' || e.k == 'aimer'));
    if (c.length) { const d = c.filter(e => e.k == 'diver'); const e = pick(d.length ? d : c); if (d.length || chance(.35 * D.dive)) { e.st = 1; e.vx = 0; e.vy = -30; e.cd = .6; } }
  }
}
function foeFire(e) {
  const y = e.y + e.hh, k = e.k;
  if (k == 'aimer' || k == 'sniper') aimShot(e.x, y, 82, .04);
  else if (k == 'tank') aimShot(e.x, y, 55, .05, 3);
  else if (k == 'bomber') { const b = mkFoe('bomb', e.x, y + 2); b.vy = 20; sfx('spawn', .6); }
  else if (k == 'carrier' || k == 'weaver') { const a = atan2(padY() - y, P.x - e.x), s = 70 * D.bspd; for (const d of [-.22, 0, .22]) eshot(e.x, y, cos(a + d) * s, sin(a + d) * s); sfx('ebul'); }
  else { eshot(e.x, y, 0, 68 * D.bspd); sfx('ebul'); }
}
function bombBlast(e, onShip) {
  boom(e.x, e.y, 2.4, '7nmlk');
  ringFx(e.x, e.y, 3, 110, .25, K.n, 1);
  if (onShip && abs(e.x - P.x) < P.w / 2 + 13 && abs(e.y - padY()) < 16) hurtPlayer(16, e.x);
}

// ---- gravity assist: a hole never gets to eat a ship: it whirls it round itself and loses it, thrown clear along the tangent ----
// A maths enemy is never eaten either, whatever it is built of: a number, a clock, a fraction, rings, an inequality,
// an equation, the equation boss, bare or in its armour. A hole that touches the task or any plate of its ship takes
// the whole ship round. Its flight is a function of time, so it is carried off that path and glides back (slingPath).
const SLING_NO = { weaver: 1, spinner: 1 };              // their flight is a function of time, there is nothing to throw
const slingable = e => e.num || (e.T == FOE_T && !SLING_NO[e.k] && e.hp <= 50);
// how much room a thing needs round a hole: a ship in armour or in rings is far bigger than its plate
const slingExt = e => min(30, e.hull ? max(e.hull.mw, e.hull.up, e.hull.dn) : e.rings ? e.r : max(e.hw, e.hh));
// h: the hole, e: whatever it touched, dx/dy: from the hole to it. True = the hole has it in hand, no bite this time.
function slingCatch(h, e, dx, dy) {
  if (e.T == HULL_T && !e.loose && e.st.own) { e = e.st.own; dx = e.x - h.x; dy = e.y - h.y; }      // a plate still on its ship: the ship goes round whole
  if (e.T != FOE_T && !e.num) return false;
  if (!slingable(e)) return true;                           // those that cannot be thrown simply pass through unharmed
  if (e.st >= 7 || e.gcd > 0) return true;                  // already in the whirl, or just thrown and still flying clear
  const d = hypot(dx, dy) || 1, sp = hypot(h.vx, h.vy), cr = dx * h.vy - dy * h.vx;
  e.gw = sp > 2 && cr ? -sign(cr) : rsign();               // it winds the way the pass was going
  e.gb = e.st == 3 ? 3 : e.form ? 2 : 5;                    // where it goes if it gets away: its own flight, its slot, or roaming
  e.gk = min(1, (h.r * 1.8 + 12) / (h.r * 1.8 + slingExt(e) + 5));      // a wide orbit turns slower, or a big ship would whip round the field
  e.gm = e.num ? min(W / 2 - 1, (e.hull ? e.hull.mw : e.rings ? e.r : e.hw) + 2) : 6;
  e.st = 7; e.gh = h; e.ga = atan2(dy, dx); e.gR = d; e.gq = 0; e.gN = rnd(1.3, 2.1) * TAU * sqrt(e.gk);
  e.ob = null; e.aim = 0; e.beam = 0;
  sfx('suck', 1.5, .3);
  return true;
}
function slingStep(e, dt) {
  const h = e.gh, gone = h.dead || h.leaving, p = min(1, e.gq / e.gN), w = (4 + 14 * p * p) * e.gk;
  e.ga += w * e.gw * dt; e.gq += w * dt;
  const ca = cos(e.ga), sa = sin(e.ga), tx = -sa * e.gw, ty = ca * e.gw;
  e.gR += (h.r * 1.8 + slingExt(e) + 5 - e.gR) * min(1, dt * 2.5);
  e.x = h.x + ca * e.gR; e.y = h.y + sa * e.gR;
  if (chance(dt * 50)) part(e.x, e.y, -tx * 20 + rnd(-8, 8), -ty * 20 + rnd(-8, 8), rnd(.25, .5), '7onm', 1, 0, 0);
  if (gone || (p >= 1 && ty < .35)) {               // let go on the far side: thrown along the tangent, never straight at the ship
    const v = gone ? 90 : clamp(e.gR * w, 170, 250);
    e.vx = tx * v + (h.vx || 0); e.vy = ty * v + (h.vy || 0); e.st = 8; e.gcd = 2.5; e.gh = null;
    ringFx(e.x, e.y, 3, 50, .22, K.n); sparks(e.x, e.y, 6, '7onm', 60, .35); sfx('launch', 1.5, .5);
  }
}
function flungStep(e, dt) {
  const k = 1 - min(1, dt * 1.8);
  e.x += e.vx * dt; e.y += e.vy * dt; e.vx *= k; e.vy *= k;
  const m = e.gm;
  if (e.x < m) { e.x = m; e.vx = abs(e.vx); } else if (e.x > W - m) { e.x = W - m; e.vx = -abs(e.vx); }
  if (e.y < TOPY + 6) { e.y = TOPY + 6; e.vy = abs(e.vy); } else if (e.y > H - 150) { e.y = H - 150; e.vy = -abs(e.vy); }
  if (chance(dt * 60)) part(e.x, e.y, -e.vx * .2, -e.vy * .2, rnd(.2, .45), '7onm', 1, 0, 0);
  if (e.vx * e.vx + e.vy * e.vy < 2000) { e.st = e.gb; e.tt = 0; e.cd = max(e.cd, .6); }
}
// Where a maths enemy is: on its path (px, py), unless a hole has it. While it is whirled and thrown the path runs on
// without it; afterwards it glides back to its place, and no hole takes it again until it has been there a moment.
function slingPath(e, px, py, dt) {
  if (e.st >= 7) { e.gox = e.x - px; e.goy = e.y - py; return; }
  if (e.gox || e.goy) {
    const k = 1 - min(1, dt * 1.7);
    e.gox *= k; e.goy *= k; e.gcd = max(e.gcd || 0, .8);
    if (abs(e.gox) + abs(e.goy) < .6) e.gox = e.goy = 0;
    px += e.gox; py += e.goy;
  }
  e.x = px; e.y = py;
}

function foeStep(e, dt) {
  e.t += dt;
  if (e.flash > 0) e.flash -= dt;
  if (e.gcd > 0) e.gcd -= dt;
  const f = e.form, k = e.k, py = padY();
  if (e.st == 7) { slingStep(e, dt); if (e.dead) return; if (k == 'num') numMove(e, dt); }
  else if (e.st == 8) { flungStep(e, dt); if (k == 'num') numMove(e, dt); }
  else if (e.st == 0) { e.x = f.x + e.fx; e.y = f.y + e.fy + sin(e.t * 2 + e.ph); }
  else if (e.st == 1) {                                  // dive at the ship
    e.vy = min(e.vy + 150 * dt, 92 * D.espd);
    e.vx += clamp(P.x - e.x, -50, 50) * 3.2 * dt; e.vx *= 1 - min(1, dt * 1.6);
    e.x += (e.vx + sin(e.t * 7) * 22) * dt; e.y += e.vy * dt;
    if ((e.cd -= dt) <= 0 && e.y < H - 100) { e.cd = 1.2 / D.fire; aimShot(e.x, e.y + 4, 80, .08); }
    if (!P.dead && abs(e.x - P.x) < P.w / 2 + e.hw && abs(e.y - py) < 4 + e.hh) { hurtPlayer(15, e.x); e.hp = 0; e.dead = true; FOE_T.kill(e); return; }
    if (e.y > H - 16) { e.y = -12; e.x = clamp(e.x, 10, W - 10); e.st = f ? 2 : 5; e.tt = 0; }
  } else if (e.st == 4) {                                // circling a celestial body
    const c = e.ob;
    if (c.dead || c.leaving) { e.st = chance(.5) ? 1 : 5; e.tt = 0; e.vx = 0; e.vy = -30; e.cd = .8; }
    else {
      e.oa += e.ow * dt;
      e.x = c.x + cos(e.oa) * e.oR; e.y = c.y + sin(e.oa) * e.oR;
      if ((e.cd -= dt) <= 0 && c.ey <= 0 && e.y > TOPY + 4) { e.cd = rnd(3, 6.5) / D.fire; foeFire(e); }
    }
  } else if (e.st == 5) {                                // lost its host or its pack: roam and snipe
    if ((e.tt -= dt) <= 0) { e.tt = rnd(1.5, 3); e.tx = rnd(14, W - 14); e.ty = rnd(TOPY + 12, fieldY(.8)); }
    const dx = e.tx - e.x, dy = e.ty - e.y, d = hypot(dx, dy);
    if (d > 2) { const s = min(d, 46 * D.espd * dt); e.x += dx / d * s; e.y += dy / d * s; }
    if ((e.cd -= dt) <= 0) { e.cd = rnd(2.2, 4) / D.fire; foeFire(e); }
  } else if (e.st == 2) {                                // fly back to the slot
    const tx = f.x + e.fx, ty = f.y + e.fy, dx = tx - e.x, dy = ty - e.y, d = hypot(dx, dy);
    if (d < 3) e.st = 0; else { const s = min(d, 115 * dt); e.x += dx / d * s; e.y += dy / d * s; }
  } else if (k == 'num') numMove(e, dt);
  else if (k == 'weaver') {
    if (e.ey > 0) e.ey = max(0, e.ey - dt * 70);
    e.x = W / 2 + sin(e.t * .85 * D.espd + e.ph) * (W / 2 - 14);
    e.y = e.cy + sin(e.t * 1.9) * 12 - e.ey;
    if ((e.cd -= dt) <= 0 && e.ey <= 0) { e.cd = rnd(2.2, 3.4) / D.fire; foeFire(e); }
  } else if (k == 'mini') {
    if (e.ey > 0) e.ey -= dt * 70;
    const tx = P.x + sin(e.t * 1.6 + e.ph) * 46;
    e.vx += clamp(tx - e.x, -40, 40) * 5 * dt; e.vx *= 1 - min(1, dt * 2.5);
    e.vy = 20 * D.espd + sin(e.t * 5 + e.ph) * 14;
    e.x = clamp(e.x + e.vx * dt, 4, W - 4); e.y += e.vy * dt;
    if (!P.dead && abs(e.x - P.x) < P.w / 2 + 3 && abs(e.y - py) < 6) { hurtPlayer(8, e.x); e.hp = 0; e.dead = true; FOE_T.kill(e); return; }
    if (e.y > H - 18) e.y = TOPY - 6;
  } else if (e.st == 6) {                                // charger: straight down, flat out
    e.vy = min(e.vy + 520 * dt, 245 * D.espd);
    e.y += e.vy * dt;
    if (chance(.4)) part(e.x + rnd(-3, 3), e.y - 5, rnd(-10, 10), -40, .3, 'onmlk', 1);
    if (!P.dead && abs(e.x - P.x) < P.w / 2 + e.hw && abs(e.y - py) < 5 + e.hh) { hurtPlayer(18, e.x); e.hp = 0; e.dead = true; FOE_T.kill(e); return; }
    if (e.y > H - 16) { e.y = -12; e.st = f ? 2 : 5; e.tt = 0; }
  } else if (k == 'seeker') {
    const dx = P.x - e.x, dy = py - e.y, d = hypot(dx, dy) || 1, sp = (70 + min(40, roundN * 4)) * D.espd, q = min(1, dt * 2.4);
    e.vx += (dx / d * sp - e.vx) * q; e.vy += (max(.35, dy / d) * sp - e.vy) * q;
    e.x += e.vx * dt; e.y += e.vy * dt;
    if (chance(.3)) part(e.x, e.y - 3, rnd(-6, 6), -20, .25, 'nmlk', 1);
    if (!P.dead && abs(e.x - P.x) < P.w / 2 + 4 && abs(e.y - py) < 6) { hurtPlayer(10, e.x); e.hp = 0; e.dead = true; FOE_T.kill(e); return; }
    if (e.y > H - 18) { e.dead = true; boom(e.x, e.y, 1, e.K.ramp, true); return; }
  } else if (k == 'spinner') {
    if (e.ey > 0) e.ey = max(0, e.ey - dt * 70);
    e.x = W / 2 + sin(e.t * .4 * D.espd + e.ph) * (W / 2 - 18);
    e.y = e.cy + sin(e.t * 1.1 + e.ph) * 8 - e.ey;
    if ((e.cd -= dt) <= 0 && e.ey <= 0) {
      e.cd = 1.7 / D.fire; e.oa += .55;
      for (let i = 0; i < 4; i++) { const a = e.oa + i * PI / 2; eshot(e.x + cos(a) * 6, e.y + sin(a) * 6, cos(a) * 58 * D.bspd, sin(a) * 58 * D.bspd); }
      sfx('ebul');
    }
  } else if (k == 'thief') {
    // go for the nearest falling bonus; once it has one, hang about at the top, out of reach of the ship
    let tx = W / 2 + sin(e.t * .7 + e.ph) * (W / 2 - 20), ty = TOPY + 14, sp = 60;
    if (!e.loot) {
      let best = null, bd = 1e9;
      for (const d of drops) { const q = (d.x - e.x) ** 2 + (d.y - e.y) ** 2; if (q < bd && d.y < py - 30) { bd = q; best = d; } }
      if (best) {
        tx = best.x; ty = best.y; sp = 105;
        if (bd < 49) { e.loot = best.id; best.dead = true; popup(e.x, e.y - 8, T('stolen'), K['6']); sfx('bad', 1.4, .6); }
      }
    }
    const dx = tx - e.x, dy = ty - e.y, d = hypot(dx, dy);
    if (d > 1) { const s = min(d, sp * D.espd * dt); e.x += dx / d * s; e.y += dy / d * s; }
  } else if (k == 'bomb' || k == 'meteor') {
    grav(e.x, e.y);
    e.vx += GX * dt * .5; e.vy += GY * dt * .5;
    if (k == 'bomb') e.vy = min(e.vy + 30 * dt, 34);
    e.x += e.vx * dt; e.y += e.vy * dt;
    if (e.x < -8 || e.x > W + 8 || e.y < TOPY - 40) { e.dead = true; return; }
    const touch = !P.dead && abs(e.x - P.x) < P.w / 2 + 4 && abs(e.y - py) < 6;
    if (touch || e.y > lossY()) {
      e.dead = true;
      if (k == 'bomb') bombBlast(e, true);
      else { boom(e.x, e.y, 1.5, 'utss3'); debris(e.x, e.y, 6, 'utss3'); if (touch) hurtPlayer(12, e.x); }
      return;
    }
  }
  // the ship can fly up into the pack now: ramming hurts both sides
  if (!P.dead && P.inv <= 0 && P.ghost <= 0 && !e.ghost && !e.K.noreq && (e.st == 0 || e.st == 4 || e.st == 5 || e.st == 2) && abs(e.x - P.x) < P.w / 2 + e.hw && abs(e.y - py) < 4 + e.hh) {
    hurtPlayer(10, e.x); damage(e, 3, P);
    if (e.dead) return;
  }
  // per-type tricks
  if (k == 'phantom') {
    if ((e.cd2 -= dt) <= 0) { e.ghost = !e.ghost; e.cd2 = e.ghost ? 2.2 : rnd(3, 4.5); if (!e.ghost) ringFx(e.x, e.y, 8, -30, .2, K['6']); }
  } else if (k == 'sniper' && !e.st) {
    if (e.beam > 0) {
      e.beam -= dt;
      if (!e.hitp && abs(P.x - e.bx) < P.w / 2 + 2) { e.hitp = true; hurtPlayer(18, e.bx); }
    } else if (e.aim > 0) {
      if ((e.aim -= dt) <= 0) { e.beam = .28; e.hitp = false; sfx('beam', 1.6, .6); shake(1.2); }
    } else if ((e.cd2 -= dt) <= 0 && f && f.ey <= 0) { e.cd2 = rnd(4.5, 7.5) / D.fire; e.aim = 1.1; e.bx = e.x; sfx('charge', 1.4, .5); }
    if (e.aim > 0) e.bx = e.x;
  } else if (k == 'charger' && !e.st) {
    if (e.aim > 0) { if ((e.aim -= dt) <= 0) { e.st = 6; e.vy = 30; sfx('launch', .6); } }
    else if ((e.cd2 -= dt) <= 0 && f && f.ey <= 0) { e.cd2 = rnd(5, 9) / D.dive; e.aim = .8; sfx('charge', 2, .4); }
  } else if (k == 'shielder') {
    if ((e.cd2 -= dt) <= 0) {
      e.cd2 = 3;
      for (const o of foes) {
        if (o == e || o.dead || o.noreq || o.sh > 0 || o.k == 'shielder' || abs(o.x - e.x) > 30 || abs(o.y - e.y) > 26) continue;
        o.sh = 1; bolt([[e.x, e.y], [o.x, o.y]], K.b, .12);
      }
    }
  } else if (k == 'healer') {
    if ((e.cd2 -= dt) <= 0) {
      e.cd2 = 2.2;
      let best = null;
      for (const o of foes) if (o != e && !o.dead && o.hp < o.max && abs(o.x - e.x) < 50 && abs(o.y - e.y) < 40 && (!best || o.hp / o.max < best.hp / best.max)) best = o;
      if (best) { best.hp = min(best.max, best.hp + 2); bolt([[e.x, e.y], [best.x, best.y]], K.r, .15); ringFx(best.x, best.y, 7, -25, .22, K.r); }
    }
  } else if (k == 'carrier') {
    if ((e.cd2 -= dt) <= 0 && f && f.ey <= 0) { e.cd2 = rnd(5, 8); if (foes.length < 34) for (const d of [-7, 7]) { const m = mkFoe('mini', e.x + d, e.y + 6); m.vx = d * 6; } sfx('spawn'); }
  }
}

function eshotsStep(dt) {
  const py = padY();
  for (const s of eshots) {
    s.t += dt;
    grav(s.x, s.y);
    s.vx += GX * dt; s.vy += GY * dt;
    holeCapture(s, dt);
    s.x += s.vx * dt; s.y += s.vy * dt;
    if ((s.life -= dt) <= 0 || s.x < -4 || s.x > W + 4 || s.y < TOPY - 8 || s.y > lossY() + 6) { s.dead = true; continue; }
    if (P.perk.horizon && !P.dead && (s.x - P.x) ** 2 + (s.y - py) ** 2 < HORIZON_R * HORIZON_R) { s.dead = true; part(s.x, s.y, (P.x - s.x) * 4, (py - s.y) * 4, .2, '765', 1); continue; }
    if (!P.dead && !s.pass && abs(s.x - P.x) < P.w / 2 + s.r && abs(s.y - py) < 3.5 + s.r) {
      if (P.ghost > 0 || P.perk.dodge && chance(P.perk.dodge)) { s.pass = true; part(s.x, s.y, 0, -20, .3, '7fe', 1); continue; }      // ghost ship: it went straight through
      s.dead = true; hurtPlayer(s.dmg, s.x); continue;
    }
    for (let i = 0; i < bodies.length; i++) {
      const b = bodies[i];
      if (b.kind == 'well' || b.ghost) continue;
      const dx = s.x - b.x, dy = s.y - b.y;
      if (dx * dx + dy * dy < b.r * b.r) { s.dead = true; part(s.x, s.y, 0, 0, .2, '7i', 1); break; }
    }
  }
}
function drawEshots() {
  const fl = floor(timeNow * 16) % 2;
  for (const s of eshots) {
    const x = round(s.x), y = round(s.y);
    if (s.k == 3) { disc(x, y, 3, K.h); disc(x, y, 2, K[fl ? 'i' : 'j']); px(x, y, K['7']); glow(x, y, 6, K.i, .8); }
    else if (s.k == 2) { disc(x, y, 2, K.m); g.fillStyle = K[fl ? 'o' : 'n']; g.fillRect(x - 1, y - 1, 2, 2); glow(x, y, 4, K.m, .8); }
    else { g.fillStyle = K.i; g.fillRect(x - 1, y - 1, 3, 3); g.fillStyle = K[fl ? '7' : 'j']; g.fillRect(x, y - 1, 1, 3); g.fillRect(x - 1, y, 3, 1); glow(x, y, 3, K.i, .7); }
  }
}
function drawFoe(e) {
  const f = floor(e.t * 3) % 2, x = e.x, y = e.y;
  if (e.ghost) { if (floor(timeNow * 12) % 3 == 0) { g.globalAlpha = .3; spr(e.spr, x, y, f); g.globalAlpha = 1; } return; }
  const jx = e.k == 'charger' && e.aim > 0 ? rsign() : 0;                  // a charger shakes before it goes
  if (e.flash > 0) sprW(e.spr, x + jx, y, f); else spr(e.spr, x + jx, y, f);
  if (jx || e.st == 6) glow(x, y, 7, K.m, .6);
  if (e.k == 'shielder') dots(x, y, 13 + sin(e.t * 4), K['9'], 14, e.t);
  if (e.loot) { spr('chipC', x, y - 9, floor(e.t * 6) % 2); }
  if (e.sh > 0) { circ(x, y, max(e.hw, e.hh) + 3, K[floor(timeNow * 8) % 2 ? 'b' : 'a']); glow(x, y, e.hw + 3, K.a, .3); }
  if (e.k == 'sniper') {
    if (e.aim > 0) {
      const on = floor(e.aim * (e.aim < .4 ? 30 : 12)) % 2;
      g.fillStyle = K[on ? 'i' : 'h'];
      for (let yy = round(y + 6); yy < lossY(); yy += 3) g.fillRect(round(e.bx), yy, 1, 1);
    } else if (e.beam > 0) {
      const w = e.beam > .14 ? 2 : 1, bx = round(e.bx), y0 = round(y + 5);
      g.fillStyle = K.i; g.fillRect(bx - w, y0, w * 2 + 1, lossY() - y0);
      g.fillStyle = K['7']; g.fillRect(bx, y0, 1, lossY() - y0);
      glowRect(bx - 3, y0, 7, lossY() - y0, K.i, .8);
    }
  } else if (e.k == 'bomb') glow(x, y, 4, K.n, .5);
  else if (e.st == 1) glow(x, y - 5, 3, K.m, .6);
  else if (e.st >= 7) glow(x, y, 6, K.n, .55);
}
