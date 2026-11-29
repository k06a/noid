// ---------- bosses: one closes every round ----------
defSprites(`
#bOver m
....................ssss
.................ssstttt
...............sstttuuuu
.............sstttuuvvvv
...........ssttuuuvvvvvv
.........ssttuuuuuuuuuuu
.......ssttttttttttttttt
.....ssttu9a9u9a9u9a9u9a
...ssttuuu9b9u9b9u9b9u9b
..sttuuuuuuuuuuuuuuuuuuu
.sttuuvvvvvvvvvvvvvvvvvv
sttuuuuuuuuuuuuuuuuuuuuu
sttttttttttttttttttttttt
.ssssssssssssssssssssss3
...sss3333sssssss33sssss
......sss......ssstttsss
...............sstttttss
................sstuuuts
.................sstttts
..................ssssss
#bEye q
..sss ..hhh
.sttt .hiii
sttuu hiijj
sttuu hijj7
stuuu hij77
#bPod m
.ssss
stttt
stuuu
stuhh
stuhi
stuuu
.sttt
..stt
..stt
..shh
..sii
...j.
#wHead q
.....hhh
...hhiii
..hiiijj
.hiijjjj
.hijjnnn
hiijnn7w
hijjn7ww
hijjnwww
#wSeg q
...ggg
..ghhh
.ghiii
ghiijj
ghijjo
ghijoo
#mAnch q
....5
...56
..566
.5667
56677
#mCore q
...nnn
..nooo
.noo77
noo777
no77ww
no77ww
`);
// the Citadel blueprint
TPL.push(['...AA.NN.AA...', '..AHHAAAAHHA..', 'SSAHWATTAWHASS', 'SSATTACCATTASS', '..ATTACCATTA..', '.GGAWAAAAWAGG.', '..AHHA..AHHA..', '..UAAU..UAAU..', '...UU....UU...']);

const bossBaseHp = () => round((120 + roundN * 40) * sqrt(D.ehp));
// boss armour pieces never "die": hits are converted into damage on the shared boss pool, scaled by k
const BOSSPART_T = {
  kill() { },
  hurt(s) {
    const d = 1e9 - s.hp;
    s.hp = 1e9;
    bossHit(d * (typeof s.k == 'function' ? s.k() : s.k));
  },
  draw() { },
};
function bossPart(shape, k) {
  const s = { x: W / 2, y: -80, hp: 1e9, max: 1e9, flash: 0, T: BOSSPART_T, k, dead: false, ...shape };
  solids.push(s);
  return s;
}
function bossHit(d) {
  if (!boss || boss.hp <= 0 || boss.intro) return;
  if (d <= 0) { sfx('zap'); return; }
  boss.hp -= d;
  sfx('ehit', .7);
}
function ringShots(x, y, n, spd, k = 2, a0 = rnd(TAU)) {
  for (let i = 0; i < n; i++) { const a = a0 + i * TAU / n; eshot(x + cos(a) * 6, y + sin(a) * 6, cos(a) * spd, sin(a) * spd, k); }
  sfx('ebul');
}
const phaseOf = b => b.hp < b.max * .3 ? 2 : b.hp < b.max * .62 ? 1 : 0;
// attack cooldown, stretched in the first rounds so the first bosses teach rather than punish
const bcd = x => x / min(1, .58 + roundN * .11);

// ---- 0: OVERSEER — mothership: cannon pods, bullet fans, a sweeping death ray from its eye ----
function bossOverseer() {
  const hp = bossBaseHp();
  const b = { id: 0, name: T('bs0'), hp, max: hp, t: 0, x: W / 2, y: -50, ty: 44, intro: true, at: 2.5, seq: 0, eyeOpen: 0, beam: 0, charge: 0, pods: [] };
  const hull = bossPart({ hw: 21, hh: 7 }, .35);
  const eye = bossPart({ r: 5 }, () => b.eyeOpen > 0 ? 1.7 : .2);
  const podHp = 8 + roundN * 4;
  const POD_T = {
    kill(p) { boom(p.x, p.y, 2.6, '7jihg'); debris(p.x, p.y, 10); award(300, p.x, p.y); maybeDrop(p.x, p.y, .6); if (boss == b) b.hp -= b.max * .12; },
    hurt() { sfx('ehit'); },
    draw(p) { if (p.flash > 0) sprW('bPod', p.x, p.y); else spr('bPod', p.x, p.y); },
  };
  for (const side of [-1, 1]) {
    const p = { x: 0, y: -80, hw: 4, hh: 6, hp: podHp, max: podHp, flash: 0, T: POD_T, side, dead: false };
    solids.push(p); b.pods.push(p);
  }
  b.update = dt => {
    b.t += dt;
    for (const s of [hull, eye, ...b.pods]) if (s.flash > 0) s.flash -= dt;
    if (b.y < b.ty - .5) b.y += (b.ty - b.y) * min(1, dt * 1.6) + dt * 6; else b.intro = false;
    const ph = phaseOf(b);
    if (b.beam > 0) b.x += clamp(P.x - b.x, -1, 1) * (15 + ph * 7) * dt;
    else if (b.charge <= 0) b.x += (W / 2 + sin(b.t * (.45 + ph * .1)) * (W / 2 - 36) - b.x) * min(1, dt * 2);
    b.x = clamp(b.x, 26, W - 26);
    hull.x = eye.x = b.x; hull.y = b.y; eye.y = b.y + 11;
    for (const p of b.pods) { p.x = b.x + p.side * 27; p.y = b.y + 9; }
    if (b.intro) return;
    if (b.eyeOpen > 0) b.eyeOpen -= dt;
    if (b.charge > 0) {
      if ((b.charge -= dt) <= 0) { b.beam = 1.5 + ph * .3; sfx('beam'); shake(2.5); }
    } else if (b.beam > 0) {
      b.beam -= dt; b.eyeOpen = 2.4;
      if (abs(P.x - b.x) < P.w / 2 + 4) hurtPlayer(14, P.x);
      if (chance(dt * 40)) part(b.x + rnd(-4, 4), lossY(), rnd(-40, 40), rnd(-70, -20), .4, '7jihg', 1);
    } else if ((b.at -= dt) <= 0) {
      const a = b.seq++ % 4, pods = b.pods.filter(p => !p.dead);
      if (a == 0 && pods.length) {
        for (const p of pods) for (let i = 0; i < 3 + ph; i++) later(i * .17, () => { if (!p.dead && boss == b) aimShot(p.x, p.y + 7, 86, .06); });
        b.at = bcd(1.7 - ph * .3);
      } else if (a == 1 || a == 0) {
        const n = 7 + ph * 2;
        for (let i = 0; i < n; i++) { const an = PI / 2 + (i - (n - 1) / 2) * .19; eshot(b.x, b.y + 12, cos(an) * 62, sin(an) * 62, 2); }
        sfx('ebul'); b.at = bcd(1.8 - ph * .3);
      } else if (a == 2) { b.charge = 1.1; b.eyeOpen = 6; sfx('charge'); b.at = bcd(1.6); }
      else {
        for (let i = 0; i < 2 + ph; i++) { const m = mkFoe('mini', b.x + (i - 1) * 12, b.y + 12); m.vx = (i - 1) * 40; }
        sfx('spawn'); b.at = bcd(2.1 - ph * .4);
      }
    }
  };
  b.draw = () => {
    const x = b.x, y = b.y;
    if (hull.flash > 0) sprW('bOver', x, y); else spr('bOver', x, y);
    if (eye.flash > 0) sprW('bEye', x, y + 11); else spr('bEye', x, y + 11, b.eyeOpen > 0 ? 1 : 0);
    if (b.eyeOpen > 0) glow(x, y + 11, 8, K.i, .7);
    for (let i = -2; i <= 2; i++) if (floor(timeNow * 6 + i) % 3 == 0) glow(x + i * 8, y - 2, 2, K.b, .6);
    const y0 = round(y + 16), h = lossY() - y0;
    if (b.charge > 0) {
      g.fillStyle = K[floor(b.charge * 20) % 2 ? 'i' : 'h'];
      for (let yy = y0; yy < y0 + h; yy += 3) g.fillRect(round(x), yy, 1, 2);
      circ(x, y + 11, 6 + b.charge * 10, K.j);
    } else if (b.beam > 0) {
      const w = 4 + floor(timeNow * 30) % 2;
      g.fillStyle = K.h; g.fillRect(round(x) - w - 1, y0, w * 2 + 3, h);
      g.fillStyle = K.i; g.fillRect(round(x) - w, y0, w * 2 + 1, h);
      g.fillStyle = K['7']; g.fillRect(round(x) - 2, y0, 5, h);
      glowRect(round(x) - w - 3, y0, w * 2 + 7, h, K.i, .9);
    }
  };
  b.pts = () => [[b.x, b.y], [b.x - 18, b.y + 3], [b.x + 18, b.y + 3], [b.x, b.y + 11]];
  b.cleanup = () => { hull.dead = eye.dead = true; for (const p of b.pods) p.dead = true; };
  return b;
}

// ---- 1: CITADEL — a fortress station that regrows; the reactor is the boss ----
function bossCitadel() {
  const st = mkStation(TPL.length - 1, W / 2, 28, { ax: 8, boss: true });
  const core = st.parts.find(p => p.K.core), hp = round(bossBaseHp() * .8);
  core.hp = core.max = hp;
  st.rgk = 2;
  const b = { id: 1, name: T('bs1'), hp, max: hp, t: 0, intro: true, at: 3.5, seq: 0, x: W / 2, y: 70 };
  b.update = dt => {
    b.t += dt;
    b.hp = core.dead ? 0 : core.hp;
    b.intro = st.ey > 0;
    b.x = core.x; b.y = core.y;
    if (b.intro || b.hp <= 0) return;
    const ph = phaseOf(b);
    st.rgk = 2 + ph;
    if ((b.at -= dt) <= 0) {
      const a = b.seq++ % 3;
      if (a == 0) {
        const low = st.parts.filter(p => !st.partAt(p.x, p.y + p.hh + 5));
        for (let i = 0; i < 2 + ph && low.length; i++) { const p = pick(low), bm = mkFoe('bomb', p.x, p.y + 8); bm.vy = 18; }
        sfx('spawn', .6); b.at = bcd(3 - ph * .5);
      } else if (a == 1) { ringShots(core.x, core.y, 10 + ph * 3, 52); b.at = bcd(2.8 - ph * .5); }
      else {
        for (let i = 0; i < 3 + ph; i++) later(i * .25, () => { if (boss == b && !core.dead) aimShot(core.x, core.y + 10, 62, .18, 3); });
        b.at = bcd(3.2 - ph * .5);
      }
    }
  };
  b.draw = () => { };
  b.pts = () => [[b.x, b.y], [b.x - 30, b.y - 10], [b.x + 30, b.y - 10], [b.x - 20, b.y + 20], [b.x + 20, b.y + 20]];
  b.cleanup = () => { for (const p of st.parts) if (!p.dead) { p.hp = 0; p.dead = true; boom(p.x, p.y, 1.2, 'vonmlk', true); } st.dead = true; };
  return b;
}

// ---- 2: THE MAW — a hungry black hole; shatter its anchor crystals to expose the core ----
function bossMaw() {
  const hp = bossBaseHp(), y0 = fieldY(.5);
  const hole = mkBody('hole', W / 2, y0, 9, { gm: 1.1, wander: { x: W / 2, y: y0, ax: W * .22, ay: 14, fx: .31, fy: .53, p: 0 } });
  const b = { id: 2, name: T('bs2'), hp, max: hp, t: 0, intro: true, at: 3, seq: 0, exposed: 0, surge: 0, n: 5, ring: null, x: W / 2, y: y0 };
  const core = bossPart({ r: 7 }, () => b.exposed > 0 ? 2 : 0);
  core.ghost = true;
  const gm0 = hole.gm;
  hole.onPunch = () => { if (boss == b && !b.intro) { b.hp -= b.max * .04; popup(hole.x, hole.y - 18, '-' + round(b.max * .04), K.n); } };
  const ANCH_T = {
    kill(p) {
      boom(p.x, p.y, 2, '76543'); debris(p.x, p.y, 6, '76543'); award(150, p.x, p.y); maybeDrop(p.x, p.y, .3);
      if (boss == b) b.hp -= b.max * .06;
      if (--p.orb.alive <= 0 && boss == b && b.hp > 0) {
        b.exposed = 5.5; hole.off = true; core.ghost = false;
        popup(hole.x, hole.y - 16, '!!!', K.n, 1); shock(hole.x, hole.y, .9, 150); sfx('collapse'); flash(.3, [1, .9, .5]);
      }
    },
    hurt() { sfx('hit', .6); },
    draw(p) { if (p.flash > 0) sprW('mAnch', p.x, p.y); else spr('mAnch', p.x, p.y); glow(p.x, p.y, 4, K['5'], .5); },
  };
  const mkRing = () => {
    b.ring = mkOrbit(hole, 25, b.n, 1.1, { spr: 'mAnch', hp: 3 + floor(roundN / 2), req: false });
    for (const it of b.ring.items) { it.T = ANCH_T; it.r = 4.5; }
  };
  mkRing();
  b.update = dt => {
    b.t += dt;
    b.intro = hole.ey > 0;
    b.x = core.x = hole.x; b.y = core.y = hole.y;
    if (core.flash > 0) core.flash -= dt;
    if (b.intro) return;
    const ph = phaseOf(b);
    if (b.exposed > 0) {
      if ((b.exposed -= dt) <= 0) {
        hole.off = false; core.ghost = true; b.n = min(8, b.n + 1);
        mkRing(); shock(hole.x, hole.y, .8, 120); sfx('suck', .5);
      }
      return;
    }
    hole.gm = gm0 * (b.surge > 0 ? 2.1 : 1);
    if (b.surge > 0) b.surge -= dt;
    if ((b.at -= dt) <= 0) {
      const a = b.seq++ % 3;
      if (a == 0) {
        const n = 9 + ph * 4, a0 = rnd(TAU);
        for (let i = 0; i < n; i++) { const an = a0 + i * TAU / n, cx = cos(an), sy = sin(an); eshot(hole.x + cx * 15, hole.y + sy * 15, -sy * 62 + cx * 26, cx * 62 + sy * 26, 2); }
        sfx('spit', .8); b.at = bcd(2.6 - ph * .4);
      } else if (a == 1) { b.surge = 2.6; sfx('charge', .6); ringFx(hole.x, hole.y, 70, -55, 1, K['6'], 1); b.at = bcd(3.6 - ph * .5); }
      else {
        for (let i = 0; i < 2 + ph; i++) { const m = mkFoe('meteor', hole.x + rnd(-10, 10), hole.y + 14); m.vx = rnd(-34, 34); m.vy = rnd(30, 48); }
        sfx('spawn', .5); b.at = bcd(2.4 - ph * .4);
      }
    }
  };
  b.draw = () => {
    if (b.exposed > 0) {
      const fl = b.exposed < 1.2 && floor(timeNow * 12) % 2;
      if (core.flash > 0 || fl) sprW('mCore', core.x, core.y); else spr('mCore', core.x, core.y);
      glow(core.x, core.y, 12, K.n, .8);
      circ(core.x, core.y, 9 + (timeNow * 14) % 5, K.n);
    } else if (b.surge > 0) circ(hole.x, hole.y, 14 + (b.surge * 30) % 26, K['6']);
  };
  b.pts = () => [[b.x, b.y], [b.x - 14, b.y], [b.x + 14, b.y], [b.x, b.y - 14]];
  b.cleanup = () => { hole.dead = core.dead = true; for (const it of b.ring.items) it.dead = true; };
  return b;
}

// ---- 3: HELIARCH — a caged star: regrowing Dyson shells, flares and aimed solar lances ----
function bossHeliarch() {
  const hp = bossBaseHp(), n = 3;
  const grp = mkDyson(W / 2, 44 + 23 + (n - 1) * 12, n, { r: 10, sub: 0, free: false });
  grp.collapsed = true;                                   // these shells never give up on their own
  const star = grp.star;
  star.ghost = true;
  for (const ob of grp.orbits) for (const p of ob.items) p.req = false;
  const heart = bossPart({ r: 10, kind: 'star' }, 1);
  const b = { id: 3, name: T('bs3'), hp, max: hp, t: 0, intro: true, at: 3, seq: 0, aim: 0, lance: 0, la: [], rg: 2.5, x: W / 2, y: 80, spin: 0 };
  b.update = dt => {
    b.t += dt;
    b.intro = star.ey > 0;
    b.x = heart.x = star.x; b.y = heart.y = star.y;
    if (heart.flash > 0) heart.flash -= dt;
    if (b.intro) return;
    const ph = phaseOf(b);
    for (const ob of grp.orbits) ob.a += ob.w * dt * ph * .5;
    if ((b.rg -= dt) <= 0) {                              // a panel grows back
      b.rg = 2.4 - ph * .5;
      const dead = [];
      for (const ob of grp.orbits) for (const p of ob.items) if (p.dead) dead.push(p);
      if (dead.length) {
        const p = pick(dead), ob = p.orb;
        p.dead = false; p.hp = p.max; p.flash = .2; ob.alive++;
        solids.push(p);
        if (ob.dead) { ob.dead = false; orbits.push(ob); }
      }
    }
    if (b.aim > 0) {
      if ((b.aim -= dt) <= 0) { b.lance = .45; sfx('beam', 1.5); shake(2); }
    } else if (b.lance > 0) {
      b.lance -= dt;
      for (const a of b.la) { const t = (padY() - star.y) / sin(a), bx = star.x + cos(a) * t; if (abs(P.x - bx) < P.w / 2 + 3) hurtPlayer(14, bx); }
    } else if ((b.at -= dt) <= 0) {
      const a = b.seq++ % 3;
      if (a == 0) { ringShots(star.x, star.y, 10 + ph * 3, 56); ringFx(star.x, star.y, 10, 80, .4, K.n, 1); b.at = bcd(2.4 - ph * .4); }
      else if (a == 1) {
        const a0 = atan2(padY() - star.y, P.x - star.x);
        b.la = ph ? [a0 - .22, a0 + .22].concat(ph > 1 ? [a0] : []) : [a0];
        b.aim = 1; sfx('charge', 1.3); b.at = bcd(1.6);
      } else {
        for (let i = 0; i < 12 + ph * 4; i++) later(i * .09, () => { if (boss != b) return; const an = b.t * 3 + i * .5; eshot(star.x + cos(an) * 12, star.y + sin(an) * 12, cos(an) * 58, sin(an) * 58, 2); });
        b.at = bcd(2.6 - ph * .4);
      }
    }
  };
  b.draw = () => {
    if (heart.flash > 0) { disc(star.x, star.y, 10, K['7']); }
    for (const a of b.la) {
      const cx = cos(a), sy = sin(a);
      if (b.aim > 0) {
        g.fillStyle = K[floor(b.aim * 16) % 2 ? 'n' : 'm'];
        for (let d = 14; d < 420; d += 4) g.fillRect(round(star.x + cx * d), round(star.y + sy * d), 1, 1);
      } else if (b.lance > 0) {
        for (let d = 10; d < 420; d += 2) {
          const X = round(star.x + cx * d), Y = round(star.y + sy * d);
          g.fillStyle = K.n; g.fillRect(X - 2, Y - 1, 5, 3);
          gg.fillStyle = K.m; gg.fillRect(X - 4, Y - 2, 9, 5);
        }
        for (let d = 10; d < 420; d += 2) { g.fillStyle = K['7']; g.fillRect(round(star.x + cx * d) - 1, round(star.y + sy * d), 3, 1); }
      }
    }
    if (b.aim <= 0 && b.lance <= 0) b.la = [];
  };
  b.pts = () => [[b.x, b.y], [b.x - 20, b.y], [b.x + 20, b.y], [b.x, b.y - 20], [b.x, b.y + 20]];
  b.cleanup = () => { star.dead = heart.dead = true; for (const ob of grp.orbits) for (const p of ob.items) p.dead = true; };
  return b;
}

// ---- 4: STAR WYRM — a serpent of armoured segments winding through the field ----
function bossWyrm() {
  const N = 9 + min(6, roundN), base = bossBaseHp(), segHp = max(2, ceil(base * .55 / N));
  const b = { id: 4, name: T('bs4'), hp: 0, max: 0, t: rnd(20), intro: true, ent: 220, at: 2.5, st: 1, segs: [], x: W / 2, y: -40 };
  b.max = b.hp = N * segHp + round(base * .45);
  const drain = s => { const d = s.last - max(0, s.hp); s.last = max(0, s.hp); if (boss == b) b.hp -= d; };
  const SEG_T = {
    kill(s) { drain(s); boom(s.x, s.y, 2, '7jihg'); debris(s.x, s.y, 5, 'jihg'); award(120, s.x, s.y); maybeDrop(s.x, s.y, .22); },
    hurt(s) { drain(s); sfx('ehit'); },
    draw(s) { if (s.flash > 0) sprW('wSeg', s.x, s.y); else spr('wSeg', s.x, s.y); },
  };
  for (let i = 0; i < N; i++) { const s = { x: W / 2, y: -80, r: 5, hp: segHp, max: segHp, last: segHp, flash: 0, T: SEG_T, dead: false }; solids.push(s); b.segs.push(s); }
  const head = bossPart({ r: 7 }, () => b.segs.some(s => !s.dead) ? .5 : 1.7);
  const yc = fieldY(.45);
  const path = t => [W / 2 + sin(t * .62) * (W / 2 - 20) + sin(t * 1.7) * 7, yc + sin(t * .94 + 1) * (36 + 26 * pow(max(0, sin(t * .23)), 4)) + cos(t * .5) * 9 - b.ent];
  b.update = dt => {
    const ph = phaseOf(b), sp = 1 + ph * .22;
    b.t += dt * sp;
    if (b.ent > 0) b.ent = max(0, b.ent - dt * (40 + b.ent * 1.8)); else b.intro = false;
    const p = path(b.t);
    b.x = head.x = p[0]; b.y = head.y = p[1];
    if (head.flash > 0) head.flash -= dt;
    let i = 0;
    for (const s of b.segs) {
      if (s.dead) continue;
      const q = path(b.t - (++i) * .19);
      s.x = q[0]; s.y = q[1];
      if (s.flash > 0) s.flash -= dt;
    }
    if (b.intro) return;
    if ((b.at -= dt) <= 0) {
      b.at = bcd(2.3 - ph * .4);
      const a = atan2(padY() - head.y, P.x - head.x);
      for (const d of [-.2, 0, .2]) eshot(head.x, head.y, cos(a + d) * 78, sin(a + d) * 78, 3 * (d == 0));
      sfx('ebul');
    }
    if ((b.st -= dt) <= 0) {
      b.st = (.9 - ph * .2) / D.fire;
      const live = b.segs.filter(s => !s.dead);
      if (live.length) { const s = pick(live); if (ph) aimShot(s.x, s.y, 66, .2); else { eshot(s.x, s.y + 4, 0, 62); sfx('ebul'); } }
    }
  };
  b.draw = () => {
    if (head.flash > 0) sprW('wHead', head.x, head.y); else spr('wHead', head.x, head.y);
    glow(head.x, head.y, 9, K.i, .45);
  };
  b.pts = () => [[b.x, b.y], ...b.segs.filter(s => !s.dead).map(s => [s.x, s.y])];
  b.cleanup = () => { head.dead = true; for (const s of b.segs) if (!s.dead) { s.dead = true; boom(s.x, s.y, 1.5, '7jihg', true); } };
  return b;
}

const BOSS_MAKERS = [bossOverseer, bossCitadel, bossMaw, bossHeliarch, bossWyrm];
function spawnBoss(id) {
  boss = BOSS_MAKERS[id]();
  reinfLeft = 0;
}
function bossDeath() {
  const b = boss;
  b.dead = true;
  slowMo = .5;
  if (typeof musicMode == 'function') musicMode('win');
  for (const e of eshots) { e.dead = true; part(e.x, e.y, 0, 0, .3, '7ji', 1); }
  for (const f of foes) if (!f.dead) { f.dead = true; boom(f.x, f.y, 1, f.K.ramp, true); }
  const pts = b.pts();
  for (let i = 0; i < 9; i++) later(i * .09, () => { const p = pick(pts); boom(p[0] + rnd(-12, 12), p[1] + rnd(-10, 10), 2.4, '7onmlk'); });
  later(.95, () => {
    const p = pts[0];
    b.cleanup(); boss = null; slowMo = 1;
    boom(p[0], p[1], 4, '77onmlk'); debris(p[0], p[1], 40, 'vutss3', 110);
    shock(p[0], p[1], 1.6, 210); shock(p[0], p[1], 1, 120); flash(.85, [1, 1, 1]); shake(7); aberr(4);
    ringFx(p[0], p[1], 4, 160, .6, K['7'], 1); ringFx(p[0], p[1], 4, 100, .8, K.n, 1);
    award(1500 * roundN, p[0], p[1], false);
    if (!b.noDrops) for (let i = 0; i < 3; i++) spawnDrop(p[0] + (i - 1) * 22, p[1], pickDrop());
    for (const e of eshots) e.dead = true;
    leaveBodies();
    for (const st of stations) st.leaving = true;
    bgWarpT = 1;
  });
  later(3.6, roundCleared);
}
