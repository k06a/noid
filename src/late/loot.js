// ---------- boss loot: space capsules of five rarities, opened by hand ----------
// Every boss leaves three capsules. A capsule looks the same until it is tapped; then it climbs
// through the rarity tiers one burst at a time and stops at its own — the rarer, the longer and
// wilder the show. What is inside lasts for the rest of the run.
defSprites(`
#capsule m
....ss ....ss
..sstu ..sstu
.stuvv .stuvv
.stuvv .stuvv
stuvvv stuvvv
stuuuu stuuuu
sttttt sttttt
saaaaa saaaaa
sabbab safbaf
saaaaa saaaaa
sabbab sabfab
saaaaa saaaaa
sttttt sttttt
stuuuu stuuuu
stuvvv stuvvv
stuvvv stuvvv
.stuvv .stuvv
.stuuu .stuuu
..sstu ..sstu
....ss ....ss
`);
recolor('cap0', 'capsule', 'at bu fv');
recolor('cap1', 'capsule', 'ad be ff');
recolor('cap2', 'capsule', 'a5 b6 f7');
recolor('cap3', 'capsule', 'am bn fo');
recolor('cap4', 'capsule', 'ai bj f7');

const AMMO_IDS = ['arrow', 'rocket', 'swarm', 'cluster', 'rico', 'laser', 'plasma', 'arc', 'rail'];
function lootAmmo(lvl) {
  const id = pick(AMMO_IDS);
  giveWeapon(id);
  P.wpn.lvl = max(P.wpn.lvl, lvl);
  P.wpn.ammo = P.wpn.max = WPN[id].ammo * (1 + .3 * (P.wpn.lvl - 1));
  return ': ' + T('w_' + id) + ' ' + '★'.repeat(P.wpn.lvl);
}
const addBarrels = n => { P.barrels = min(MAX_PERM_BARRELS, P.barrels + n); };
const addHull = (mx, heal) => { P.max += mx; P.hp = min(P.max, P.hp + heal); };
// [rarity, english, russian, apply (may return a suffix for the name), available?]
const REWARDS = [
  [0, 'HULL REPAIR +30', 'РЕМОНТ +30', () => addHull(0, 30), () => P.hp < P.max],
  [0, '+1 BARREL', '+1 СТВОЛ', () => addBarrels(1), () => P.barrels < MAX_PERM_BARRELS],
  [0, 'BARRIER +2', 'БАРЬЕР +2', () => { P.shield = min(3, P.shield + 2); }, () => P.shield < 2],
  [0, 'AMMO', 'СНАРЯДЫ', () => lootAmmo(1)],
  [0, 'BOUNTY', 'НАГРАДА', () => { const v = 2000 * roundN; score += v; return ' +' + v; }],
  [1, '+2 BARRELS', '+2 СТВОЛА', () => addBarrels(2), () => P.barrels < MAX_PERM_BARRELS],
  [1, 'HULL +25', 'КОРПУС +25', () => addHull(25, 25)],
  [1, 'AMMO', 'СНАРЯДЫ', () => lootAmmo(2)],
  [1, 'FIRE RATE +15%', 'ТЕМП +15%', () => { P.perk.rate *= 1.15; }],
  [1, 'WINGMEN', 'ВЕДОМЫЕ', () => { P.droneT = 45; }, () => !P.perk.drones],
  [2, '+3 BARRELS', '+3 СТВОЛА', () => addBarrels(3), () => P.barrels < MAX_PERM_BARRELS - 1],
  [2, 'FIRE RATE +30%', 'ТЕМП +30%', () => { P.perk.rate *= 1.3; }],
  [2, 'WIDER SHIP +20%', 'КОРАБЛЬ ШИРЕ +20%', () => { P.perk.wide *= 1.2; }, () => P.perk.wide < 1.7],
  [2, 'HULL +50, FULL REPAIR', 'КОРПУС +50, ПОЛНЫЙ РЕМОНТ', () => addHull(50, 999)],
  [2, 'AMMO', 'СНАРЯДЫ', () => lootAmmo(3)],
  [2, 'HEAVY BALL: DAMAGE +1', 'ТЯЖЁЛЫЙ ШАР: УРОН +1', () => { P.perk.bdmg++; }, () => P.perk.bdmg < 3],
  [3, 'WINGMEN FOREVER', 'ВЕДОМЫЕ НАВСЕГДА', () => { P.perk.drones = 1; }, () => !P.perk.drones],
  [3, 'SCORE ×2 FOREVER', 'ОЧКИ ×2 НАВСЕГДА', () => { P.perk.score *= 2; }],
  [3, 'EXTRA BALL EVERY SERVE', 'ЛИШНИЙ ШАР ПРИ ПОДАЧЕ', () => { P.perk.balls++; splitBalls(); }, () => P.perk.balls < 3],
  [3, 'FIRE RATE +60%', 'ТЕМП +60%', () => { P.perk.rate *= 1.6; }],
  [3, 'BARRIER EVERY WAVE', 'БАРЬЕР КАЖДУЮ ВОЛНУ', () => { P.perk.guard = 1; P.shield = min(3, P.shield + 1); }, () => !P.perk.guard],
  [4, 'SINGULARITY HEART: +4 BARRELS, RATE +50%, HULL +50', 'СЕРДЦЕ СИНГУЛЯРНОСТИ: +4 СТВОЛА, ТЕМП +50%, КОРПУС +50', () => { addBarrels(4); P.perk.rate *= 1.5; addHull(50, 999); }],
  [4, 'TWIN SUNS: BALLS ALWAYS BURN', 'ДВА СОЛНЦА: ШАРЫ ВСЕГДА ГОРЯТ', () => { P.perk.fire = 1; }, () => !P.perk.fire],
  [4, 'STARFORGE: ALL AMMO AT ★★★, +2 BARRELS', 'ЗВЁЗДНАЯ КУЗНИЦА: ВСЕ СНАРЯДЫ ★★★, +2 СТВОЛА', () => { P.perk.wl = 2; addBarrels(2); if (P.wpn) P.wpn.lvl = 3; }, () => P.perk.wl < 2],
];

let caps = [], lootForce = null, lootUsed = null, lootRays = [];
// rarities for the capsules: better odds deeper into the run and in nastier sectors
function rollLoot(n = 3) {
  if (lootForce) { const f = lootForce; lootForce = null; return f; }
  const L = (roundN - 1) * .35 + (sector ? sector.lvl * .12 : 0);
  const w = [60, 26 * (1 + L * .3), 10 * (1 + L * .5), 3.5 * (1 + L * .7), .5 * (1 + L)], tot = w[0] + w[1] + w[2] + w[3] + w[4];
  const out = [];
  for (let i = 0; i < n; i++) { let r = random() * tot, k = 0; while ((r -= w[k]) > 0 && k < 4) k++; out.push(k); }
  if (max(...out) < 1) out[rndi(0, n - 1)] = 1;          // never three commons
  return out;
}
function pickReward(r) {
  for (let q = r; q >= 0; q--) {
    const c = REWARDS.filter(w => w[0] == q && !lootUsed.has(w[1]) && (!w[4] || w[4]()));
    if (c.length) { const w = pick(c); lootUsed.add(w[1]); return w; }
  }
  return REWARDS[4];
}
function raysFx(x, y, n, len, col, life) { lootRays.push({ x, y, n, len, col, l: life, m: life, a: rnd(TAU), w: rnd(.6, 1.4) * rsign() }); }

// one tier of the climb. tier 0 is a pop; by tier 4 space itself gives way.
function capBurst(c, tier) {
  const x = c.x, y = c.y, R = RAR[tier];
  sparks(x, y, 10 + tier * 8, R.ramp, 60 + tier * 28, .5 + tier * .12);
  ringFx(x, y, 4, 70 + tier * 35, .3 + tier * .06, K[R.k], tier > 0);
  glowFx(x, y, 14 + tier * 6, K[R.g], .35 + tier * .1);
  if (tier == 0) { sfx('pick'); return; }
  shock(x, y, .25 + tier * .3, 150 + tier * 25);
  flash(.1 + tier * .09, [[.5, .8, 1], [.5, .8, 1], [.75, .5, 1], [1, .85, .4], [1, 1, 1]][tier]);
  raysFx(x, y, 4 + tier * 3, 16 + tier * 16, R.k, .5 + tier * .35);
  if (tier == 1) { sfx('wpn'); return; }
  zoomPunch(x, y, .03 + tier * .03); aberr(tier); shake(tier * 1.4);
  for (let i = 0; i < tier * 2; i++) { const a = rnd(TAU), d = rnd(24, 40 + tier * 12); bolt([[x, y], [x + cos(a) * d * .5 + rnd(-6, 6), y + sin(a) * d * .5 + rnd(-6, 6)], [x + cos(a) * d, y + sin(a) * d]], K[R.k], .18); }
  if (tier == 2) { sfx('arc'); sfx('boom', 1.3); return; }
  hitStop = max(hitStop, .05); fxs.fov = max(fxs.fov, .35 + (tier - 3) * .5);
  debris(x, y, 20 + tier * 6, R.ramp, 110);
  ringFx(x, y, 6, 220, .6, K['7'], 1);
  if (tier == 3) { sfx('boom2', 1.2); sfx('clear'); return; }
  // cosmic: a second, slower wave after the collapse
  for (let i = 1; i < 4; i++) later(i * .13, () => { shock(x, y, 1.6 - i * .3, 180 + i * 50); ringFx(x, y, 6, 150 + i * 60, .7, K['inbe6'[i]], 1); });
  raysFx(x, y, 24, 120, '7', 1.6);
  sfx('boom2', .6); sfx('rail', .6); sfx('clear', 1.5);
}
// chance that a capsule of each rarity also carries an artifact (kept between runs); one per haul is guaranteed
const ART_ODDS = [.35, .5, .65, .85, 1];
function capOpen(c) {
  const w = pickReward(c.r), suffix = w[3]() || '';
  c.name = w[1 + LANG] + suffix;
  c.st = 3; c.t = 0;
  const last = caps.every(q => q == c || q.st == 3);
  if (chance(ART_ODDS[c.r]) || (last && !caps.some(q => q.art))) { c.art = genArtifact(c.r); c.kept = addArtifact(c.art); if (!c.kept) score += 500 * (c.r + 1); }
  popup(c.x, c.y - 22, RAR[c.r].n[LANG], rarCol(c.r), 1);
}

SCR.loot = {
  enter() {
    lootUsed = new Set(); lootRays = [];
    caps = rollLoot().map((r, i) => ({ r, i, st: 0, t: 0, step: -1, name: '', ph: rnd(TAU), x: 0, y: 0, order: -1 }));
    fxs.tint = [1, 1, 1]; slowMo = 1; gameSpeed = 1; bgWarpT = .15;
    pops.length = 0;
  },
  frame(dt) {
    fxStep(dt); runTimers(dt);
    for (const r of lootRays) { r.l -= dt; r.a += r.w * dt; if (r.l <= 0) r.dead = true; }
    prune(lootRays);
    const gap = min(58, (W - 30) / 3), cy = round(H * .3);
    let busy = caps.some(c => c.st == 1 || c.st == 2);
    for (const c of caps) {
      c.t += dt;
      c.x = W / 2 + (c.i - 1) * gap; c.y = cy + sin(timeNow * 2 + c.ph) * 2;
      if (c.st == 0) {
        // tap it (or press a key for the next one) — one at a time, so each gets its moment
        if (!busy && scrT > .5 && (tapped(c.x - gap / 2, c.y - 26, gap, 62) || inp.enter || inp.num == c.i + 1)) { c.st = 1; c.t = 0; busy = true; inp.enter = false; inp.num = 0; c.order = caps.filter(q => q.st).length; sfx('charge', 1.4, .6); }
      } else if (c.st == 1) {
        if (c.t > (c.r == 4 ? 1.1 : .55)) { c.st = 2; c.t = 0; c.step = -1; if (c.r == 4) { sfx('suck', .5); } }
      } else if (c.st == 2) {
        if (c.t > .3 || c.step < 0) {
          c.t = 0; c.step++;
          capBurst(c, c.step);
          if (c.step >= c.r) capOpen(c);
        }
      }
    }
  },
  draw() {
    bgDraw();
    textS(T('salvage'), W / 2, 8, K.o, 1, 2);
    const left = caps.filter(c => c.st == 0).length;
    if (left && floor(scrT * 2.5) % 2) text(T('tapCap'), W / 2, 28, K.u, 1);
    for (const r of lootRays) {                       // light pouring out, slowly turning
      const k = r.l / r.m, col = r.col == '7' ? K['inbe67'[floor(timeNow * 12) % 6]] : K[r.col];
      for (let i = 0; i < r.n; i++) {
        const a = r.a + i * TAU / r.n, cs = cos(a), sn = sin(a), l = r.len * (.4 + .6 * k);
        line(r.x + cs * 9, r.y + sn * 9, r.x + cs * l, r.y + sn * l, col);
        if (i % 2 == 0) { gg.globalAlpha = k; line(r.x + cs * 9, r.y + sn * 9, r.x + cs * l, r.y + sn * l, col, gg); gg.globalAlpha = 1; }
      }
    }
    for (const c of caps) {
      const x = round(c.x), y = round(c.y);
      // capsules are drawn at double size: they are what this screen is about
      const cap = (name, f, ox, oy, r0, rows, dy) => { const sp = SP[name]; g.drawImage(ATLAS, sp.x + f * sp.w, sp.y + r0, sp.w, rows, round(x + ox) - sp.w, y + oy + dy, sp.w * 2, rows * 2); };
      if (c.st == 0) {
        cap('cap0', floor(timeNow * 3 + c.i) % 2, 0, 0, 0, 20, -20);
        glow(x, y, 13, K.t, .2);
        text('?', x - 2, y + 25, K[floor(timeNow * 4 + c.i) % 2 ? 'v' : 't']);
      } else if (c.st == 1) {
        const j = c.t * 7;                             // rattling harder and harder
        cap('cap0', 1, rnd(-j, j) * .4, round(rnd(-j, j) * .25), 0, 20, -20);
        glow(x, y, 12 + c.t * 16, K.v, .4);
        if (c.r == 4) { circ(x, y, 30 - min(28, c.t * 26), K['6']); if (c.t > .1) fxs.lens.push({ x: c.x, y: c.y, r: min(10, c.t * 10), s: 1.8 }); }      // cosmic: space caves in first
      } else {
        // split open: the halves drift apart, light of its rarity in the gap
        const tier = c.st == 2 ? max(0, c.step) : c.r, gapY = c.st == 3 ? min(12, 3 + round(c.t * 24)) : 2 + tier * 2;
        const col = c.st == 3 ? rarCol(c.r) : K[RAR[tier].k];
        g.fillStyle = col; g.fillRect(x - 8, y - gapY, 17, gapY * 2);
        g.fillStyle = K['7']; g.fillRect(x - 5, y - gapY + 1, 11, max(1, gapY * 2 - 2));
        cap('cap' + tier, 0, 0, 0, 0, 10, -20 - gapY);
        cap('cap' + tier, 0, 0, 0, 10, 10, gapY);
        glow(x, y, 15 + tier * 3, K[RAR[tier].g], .6);
        if (c.st == 3 && c.r >= 3 && chance(.3)) part(x + rnd(-6, 6), y, rnd(-14, 14), rnd(-55, -15), rnd(.4, .9), RAR[c.r].ramp, 1, 0, .5);
      }
    }
    fxDraw();
    popsDraw();
    // what came out, in the order it was opened
    let ly = round(H * .3) + 46;
    const lw = min(W - 16, 220), lx = round((W - lw) / 2);
    for (const c of caps.filter(q => q.st == 3).sort((a, b) => a.order - b.order)) {
      const col = rarCol(c.r), lines = wrapText(c.name, lw - 12), a = c.art;
      if (a) {                                   // the artifact inside: name, then its stats
        lines.push(T('artifact') + ': ' + artName(a));
        for (const ln of wrapText(c.kept ? Object.keys(a.s).map(k => statText(k, a.s[k])).join('  ') : T('noRoom'), lw - 12)) lines.push(ln);
      }
      const h = 13 + lines.length * 9, own = wrapText(c.name, lw - 12).length;
      if (c.t < .12) continue;
      panel(lx, ly, lw, h, col, K['1']);
      g.fillStyle = col; g.fillRect(lx + 2, ly + 2, 2, h - 4);
      text(RAR[c.r].n[LANG], lx + 7, ly + 3, col);
      lines.forEach((ln, i) => text(ln, lx + 7, ly + 12 + i * 9, i < own ? K.v : i == own ? col : K.r));
      if (a) artTile(a, lx + lw - 21, ly + h - 20, false);
      ly += h + 3;
    }
    if (!left && caps.every(c => c.st == 3 && c.t > .7) && button((W - 96) / 2, min(H - 22, ly + 4), 96, 16, T('next'), K.b, inp.enter)) setScreen('clear');
  },
};
Object.assign(window.NOID, { loot(r) { lootForce = r || null; setScreen('loot'); } });
