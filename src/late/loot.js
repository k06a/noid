// ---------- boss loot: space capsules of nine rarities, opened by hand ----------
// A capsule is sealed and says nothing about what it is: all of them look alike until touched. Opened, it shows
// itself as the lowest tier and then climbs, one tier at a time, with a pause at each in which it may go higher
// or split open. How far it goes was settled when it was rolled; the climb is how the player finds out.
// common < rare < epic < legendary < mythic < cosmic < secret < divine < singular.
// Every tier has its own capsule, its own restless aura, and a finale on top of everything the
// tiers below it do: opening one runs a crescendo through all the lower bursts up to its own.
// What is inside lasts for the rest of the run; artifacts (see hangar.js) last forever.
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
// hull and band colours per tier: steel with a coloured band at the bottom of the ladder,
// crimson-and-gold, deep violet, black-and-lime, white-and-gold, void-and-white-hot at the top
['at bu fv', 'ad be ff', 'a5 b6 f7', 'am bn fo', 'sg th ui vj an bo f7', 's2 t3 u4 v5 ai bj f7', 'sw t1 u2 v3 ap br f7', 'su tv u7 v7 am bn fo', 'sw tw u1 v2 an b7 f7']
  .forEach((m, i) => recolor('cap' + i, 'capsule', m));
recolor('capQ', 'capsule', 'ts ut vu a2 b4 f6');      // sealed: dull steel, the same for every tier
const CAP_CHARGE = .5;                                // every capsule rattles this long before it shows anything
const capWait = step => .5 + step * .07;              // the pause at a tier: will it go higher? Longer every time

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
  [4, 'PHOENIX: ONE REVIVE', 'ФЕНИКС: ОДНО ВОЗРОЖДЕНИЕ', () => { P.perk.revive++; }, () => P.perk.revive < 5],
  [4, 'FIRE RATE +80%', 'ТЕМП +80%', () => { P.perk.rate *= 1.8; }],
  [4, 'DAMAGE +50%', 'УРОН +50%', () => { P.perk.dmg *= 1.5; }],
  [4, '+4 BARRELS', '+4 СТВОЛА', () => addBarrels(4), () => P.barrels < MAX_PERM_BARRELS - 2],
  [4, 'HULL +80, FULL REPAIR', 'КОРПУС +80, ПОЛНЫЙ РЕМОНТ', () => addHull(80, 999)],
  [5, 'SINGULARITY HEART: +4 BARRELS, RATE +50%, HULL +50', 'СЕРДЦЕ СИНГУЛЯРНОСТИ: +4 СТВОЛА, ТЕМП +50%, КОРПУС +50', () => { addBarrels(4); P.perk.rate *= 1.5; addHull(50, 999); }],
  [5, 'TWIN SUNS: BALLS ALWAYS BURN', 'ДВА СОЛНЦА: ШАРЫ ВСЕГДА ГОРЯТ', () => { P.perk.fire = 1; }, () => !P.perk.fire],
  [5, 'STARFORGE: ALL AMMO AT ★★★, +2 BARRELS', 'ЗВЁЗДНАЯ КУЗНИЦА: ВСЕ СНАРЯДЫ ★★★, +2 СТВОЛА', () => { P.perk.wl = 2; addBarrels(2); if (P.wpn) P.wpn.lvl = 3; }, () => P.perk.wl < 2],
  [6, 'GHOST SHIP: HALF THE BULLETS PASS THROUGH', 'КОРАБЛЬ-ПРИЗРАК: ПОЛОВИНА ПУЛЬ ПРОХОДИТ НАСКВОЗЬ', () => { P.perk.dodge = .5; }, () => !P.perk.dodge],
  [6, 'MAGNETIC FIELD: BONUSES FLY TO THE SHIP', 'МАГНИТНОЕ ПОЛЕ: БОНУСЫ ЛЕТЯТ К КОРАБЛЮ', () => { P.perk.pull = 1; }, () => !P.perk.pull],
  [6, 'A FOURTH CAPSULE AFTER EVERY BOSS', 'ЧЕТВЁРТАЯ КАПСУЛА ПОСЛЕ КАЖДОГО БОССА', () => { P.perk.caps = 1; }, () => !P.perk.caps],
  [6, 'TIME LORD: POWER-UPS LAST TWICE AS LONG', 'ВЛАСТЕЛИН ВРЕМЕНИ: УСИЛЕНИЯ ДЛЯТСЯ ВДВОЕ ДОЛЬШЕ', () => { P.perk.plong *= 2; }, () => P.perk.plong < 4],
  [7, 'BLESSING: RATE AND DAMAGE +50%, HULL +50, WIDER SHIP', 'БЛАГОСЛОВЕНИЕ: ТЕМП И УРОН +50%, КОРПУС +50, КОРАБЛЬ ШИРЕ', () => { P.perk.rate *= 1.5; P.perk.dmg *= 1.5; P.perk.wide *= 1.15; addHull(50, 999); }],
  [7, 'DIVINE SHIELD: THE HULL HEALS ITSELF', 'БОЖЕСТВЕННЫЙ ЩИТ: КОРПУС ВОССТАНАВЛИВАЕТСЯ САМ', () => { P.perk.regen += 1.5; }, () => P.perk.regen < 3],
  [7, 'RESURRECTION: THREE REVIVES', 'ВОСКРЕШЕНИЕ: ТРИ ВОЗРОЖДЕНИЯ', () => { P.perk.revive += 3; }, () => P.perk.revive < 6],
  [8, 'SINGULARITY: FIRE RATE, DAMAGE, BARRELS, HULL AND SCORE ×2', 'СИНГУЛЯРНОСТЬ: ТЕМП, УРОН, СТВОЛЫ, КОРПУС И ОЧКИ ×2', () => { P.perk.rate *= 2; P.perk.dmg *= 2; P.perk.score *= 2; addBarrels(P.barrels); addHull(P.max, 9999); }],
  [8, 'EVENT HORIZON: ENEMY BULLETS NEAR THE SHIP ARE SWALLOWED', 'ГОРИЗОНТ СОБЫТИЙ: ПУЛИ ВРАГОВ ВОЗЛЕ КОРАБЛЯ ПОГЛОЩАЮТСЯ', () => { P.perk.horizon = 1; P.perk.rate *= 1.5; }, () => !P.perk.horizon],
];

let caps = [], lootForce = null, lootUsed = null, lootRays = [], lootFx = [];
// rarities for the capsules: every tier is rarer than the one below; deeper rounds and nastier sectors tilt the odds up
function rollLoot() {
  if (lootForce) { const f = lootForce; lootForce = null; return f; }
  const n = 3 + P.perk.caps, L = (roundN - 1) * .35 + (sector ? sector.lvl * .12 : 0);
  const w = [50, 26, 12, 6, 3, 1.6, .8, .4, .2].map((v, k) => v * (1 + L * .25 * k));
  let tot = 0;
  for (const v of w) tot += v;
  const out = [];
  for (let i = 0; i < n; i++) { let r = random() * tot, k = 0; while ((r -= w[k]) > 0 && k < RAR_TOP) k++; out.push(k); }
  if (max(...out) < 1) out[rndi(0, n - 1)] = 1;          // never all commons
  return out;
}
function pickReward(r) {
  for (let q = r; q >= 0; q--) {
    const c = REWARDS.filter(w => w[0] == q && !lootUsed.has(w[1]) && (!w[4] || w[4]()));
    if (c.length) { const w = pick(c); lootUsed.add(w[1]); return w; }
  }
  return REWARDS[4];
}
function raysFx(x, y, n, len, tier, life) { lootRays.push({ x, y, n, len, tier, l: life, m: life, a: rnd(TAU), w: rnd(.6, 1.4) * rsign() }); }

const FLASH = [null, [.5, .8, 1], [.75, .5, 1], [1, .85, .4], [1, .25, .35], [1, 1, 1], [.3, 1, .4], [1, 1, .92], [1, 1, 1]];
// One step of the crescendo. Each tier does everything the tiers below do, harder, then adds its own:
// 0 pop · 1 rays · 2 lightning · 3 gold and hit-stop · 4 pillar of fire · 5 prismatic waves ·
// 6 reality glitches · 7 light from above · 8 the sky caves in and bangs
function capBurst(c, tier) {
  const x = c.x, y = c.y, R = RAR[tier], kc = K[R.k];
  sparks(x, y, 10 + tier * 7, R.ramp, 60 + tier * 24, .5 + tier * .1);
  ringFx(x, y, 4, 70 + tier * 30, .3 + tier * .05, kc, tier > 0);
  glowFx(x, y, 14 + tier * 5, K[R.g], .35 + tier * .08);
  if (!tier) { sfx('pick'); return; }
  shock(x, y, min(1.6, .25 + tier * .25), 150 + tier * 20);
  flash(min(.9, .1 + tier * .09), FLASH[tier]);
  raysFx(x, y, 4 + tier * 3, 16 + tier * 14, tier, .5 + tier * .3);
  if (tier == 1) { sfx('wpn'); return; }
  zoomPunch(x, y, min(.22, .03 + tier * .025)); aberr(min(6, tier)); shake(min(8, tier * 1.3));
  for (let i = 0; i < tier * 2; i++) { const a = rnd(TAU), d = rnd(24, 40 + tier * 10); bolt([[x, y], [x + cos(a) * d * .5 + rnd(-6, 6), y + sin(a) * d * .5 + rnd(-6, 6)], [x + cos(a) * d, y + sin(a) * d]], kc, .18); }
  if (tier == 2) { sfx('arc'); sfx('boom', 1.3); return; }
  hitStop = max(hitStop, .05); fxs.fov = max(fxs.fov, min(1, .3 + (tier - 3) * .14));
  debris(x, y, 16 + tier * 5, R.ramp, 110);
  ringFx(x, y, 6, 220, .6, K['7'], 1);
  if (tier == 3) { sfx('boom2', 1.2); sfx('clear'); return; }
  // mythic: a pillar of fire
  for (let i = 0; i < 50; i++) part(x + rnd(-7, 7), y, rnd(-30, 30), rnd(-190, -40), rnd(.5, 1.3), '7jihg', chance(.4) ? 2 : 1, 0, .6);
  later(.12, () => shock(x, y, 1, 200));
  if (tier == 4) { sfx('boom2', .9); sfx('ignite', .7); return; }
  // cosmic: three delayed prismatic waves
  for (let i = 1; i < 4; i++) later(i * .13, () => { shock(x, y, 1.6 - i * .3, 180 + i * 50); ringFx(x, y, 6, 150 + i * 60, .7, K['inbe6'[i]], 1); });
  if (tier == 5) { sfx('boom2', .6); sfx('rail', .6); sfx('clear', 1.5); return; }
  // secret: reality glitches — tearing, black frames, stray scanlines
  for (let i = 0; i < 9; i++) later(i * .07, () => {
    aberr(6); shake(3 + i % 3); flash(.22, i % 2 ? [0, 0, 0] : [.3, 1, .4]);
    const yy = rnd(20, H - 20);
    bolt([[0, yy], [W * .5, yy + rnd(-8, 8)], [W, yy + rnd(-12, 12)]], K[i % 2 ? 'r' : '7'], .1);
    sfx('zap', rnd(.5, 2));
  });
  lootFx.push({ k: 'glitch', l: .75, m: .75 });
  if (tier == 6) { sfx('bad', .6); sfx('boom2', 1.4); return; }
  // divine: light from above, halos coming down, the whole screen full of rising gold
  lootFx.push({ k: 'pillar', x, y, l: 2.4, m: 2.4 });
  for (let i = 0; i < 4; i++) later(i * .15, () => ringFx(x, y - 32 + i * 8, 22 - i * 3, 26, .9, K[i % 2 ? 'o' : '7'], 1));
  for (let i = 0; i < 80; i++) part(rnd(W), rnd(H), rnd(-6, 6), rnd(-36, -10), rnd(.8, 2.2), '77onv', 1, 0, 0);
  if (tier == 7) { sfx('clear', 1); later(.2, () => sfx('clear', 1.5)); sfx('shield', .7); sfx('boom2', .5); return; }
  // singular: the sky caves in on the capsule... and bangs. The nebula behind is a new one afterwards.
  bgWarpT = 1; fxs.fov = 1;
  for (let i = 0; i < 4; i++) ringFx(x, y, 60 + i * 30, -160 - i * 40, .35, K['7'], 1);
  zoomPunch(x, y, .3);
  sfx('suck', .4);
  later(.36, () => {
    flash(1, [1, 1, 1]); shake(8); aberr(6); hitStop = max(hitStop, .12);
    for (let i = 0; i < 5; i++) later(i * .1, () => shock(x, y, 1.6, 140 + i * 45));
    for (let i = 0; i < 220; i++) { const a = rnd(TAU), v = rnd(30, 260); part(x, y, cos(a) * v, sin(a) * v, rnd(.6, 2), '7bnie6541', chance(.3) ? 2 : 1, 0, .4); }
    raysFx(x, y, 40, 230, 5, 2.6);
    bgNebula(rndi(1, 99999));
    bgWarpT = .15;
    sfx('boom2', .5); sfx('rail', .5); sfx('clear', 2);
  });
}
// chance that a capsule of each rarity also carries an artifact (kept between runs); one per haul is guaranteed
const ART_ODDS = [.35, .5, .65, .85, 1, 1, 1, 1, 1];
function capOpen(c) {
  const w = pickReward(c.r), suffix = w[3]() || '';
  c.w = w; c.sfx = suffix;
  c.st = 3; c.t = 0;
  sparks(c.x, c.y, 12 + c.r * 4, RAR[c.r].ramp, 80, .5); ringFx(c.x, c.y, 4, 90 + c.r * 20, .35, K[RAR[c.r].k], 1); sfx('clear', 1.2, .6);
  const last = caps.every(q => q == c || q.st == 3);
  if (chance(ART_ODDS[c.r]) || (last && !caps.some(q => q.art))) { c.art = genArtifact(c.r); c.kept = addArtifact(c.art); if (!c.kept) score += 500 * (c.r + 1); }
  popup(c.x, c.y - 30, Lp(RAR[c.r].n), rarCol(c.r), 1);
}

// what a capsule does while it just sits there: the higher the tier, the less it can keep still
function capAura(c, x, y, tier, open) {
  const t = timeNow + c.ph;
  if (tier >= 1) glow(x, y, 11 + tier * 1.5 + (tier > 1 ? sin(t * 3) * 2 : 0), K[RAR[tier].g], min(.6, .16 + tier * .05));
  if (tier >= 2) for (let i = 0, n = min(8, tier); i < n; i++) {                       // sparks in orbit
    const a = t * (1.6 + tier * .15) + i * TAU / n, R = 15 + tier;
    g.fillStyle = rarCol(tier); g.fillRect(round(x + cos(a) * R), round(y + sin(a) * R * .55), 1, 1);
  }
  if (tier >= 3) for (let i = 0, n = 4 + tier; i < n; i++) {                           // thin rays, slowly turning
    const a = t * .4 + i * TAU / n, cs = cos(a), sn = sin(a), l = 20 + tier * 2 + sin(t * 2 + i) * 3;
    line(x + cs * 14, y + sn * 14, x + cs * l, y + sn * l, K[RAR[tier].g]);
  }
  if (tier == 4 && chance(.5)) part(x + rnd(-9, 9), y + rnd(-6, 16), rnd(-5, 5), rnd(-40, -14), rnd(.4, .9), '7jihg', 1, 0, 0);      // embers
  if (tier == 5) for (let i = 0; i < 3; i++) {                                         // prismatic moons
    const a = -t * 2.3 + i * TAU / 3;
    g.fillStyle = K['inbe6'[(floor(t * 6) + i) % 5]]; g.fillRect(round(x + cos(a) * 24), round(y + sin(a) * 9), 2, 2);
  }
  if (tier == 6) {                                                                     // static and stray glyphs
    if (floor(t * 14) % 3 == 0) { g.fillStyle = K[chance(.5) ? 'r' : 'p']; g.fillRect(x - 14 + rndi(0, 20), y - 20 + rndi(0, 40), rndi(3, 9), 1); }
    if (floor(t * 7) % 4 == 0) text('?#%*!'[floor(t * 11) % 5], x + rndi(-18, 14), y + rndi(-22, 16), K.p);
  }
  if (tier == 7) {
    g.globalAlpha = .1 + .04 * sin(t * 3); g.fillStyle = K.o; g.fillRect(x - 6, 0, 13, max(0, y - 20)); g.globalAlpha = 1;      // light from above
    for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; g.fillStyle = K[i % 2 ? 'n' : 'o']; g.fillRect(round(x + cos(a) * 9), round(y - 27 + sin(a) * 2.5), 1, 1); }      // halo
    for (const sd of [-1, 1]) for (let i = 0; i < 5; i++) {                            // wings
      const a = -.25 - i * .28 + sin(t * 2) * .06, l = 20 - i * 2;
      line(x + sd * 9, y - 4 + i, x + sd * (9 + cos(a) * l), y - 4 + i + sin(a) * l, K[i % 2 ? 'v' : '7']);
    }
    if (chance(.3)) part(x + rnd(-14, 14), y - 30, rnd(-3, 3), rnd(8, 22), rnd(.6, 1.2), '7onv', 1, 0, 0);
  }
  if (tier == 8) {                                                                     // it has its own accretion disk, and bends the screen
    for (let i = 0; i < 16; i++) {
      const a = t * (2.4 - i * .05) + i * 1.7, R = 13 + (i % 5) * 2.5, X = cos(a) * R, Y = sin(a) * R * .38;
      g.fillStyle = K['onmh'[i % 4]]; g.fillRect(round(x + X * .94 - Y * .34), round(y + X * .34 + Y * .94), 1, 1);
    }
    if (!open) fxs.lens.push({ x, y, r: 4.5 + sin(t * 3) * .7, s: 2 });
    if (chance(.4)) { const a = rnd(TAU); part(x + cos(a) * 34, y + sin(a) * 34, -cos(a) * 70, -sin(a) * 70, .4, '7654', 1, 0, 0); }
  }
}

SCR.loot = {
  enter() {
    lootUsed = new Set(); lootRays = []; lootFx = [];
    caps = rollLoot().map((r, i) => ({ r, i, st: 0, t: 0, step: -1, name: '', ph: rnd(TAU), x: 0, y: 0, order: -1 }));
    fxs.tint = [1, 1, 1]; slowMo = 1; gameSpeed = 1; bgWarpT = .15;
    pops.length = 0;
  },
  frame(dt) {
    fxStep(dt); runTimers(dt);
    for (const r of lootRays) { r.l -= dt; r.a += r.w * dt; if (r.l <= 0) r.dead = true; }
    prune(lootRays);
    for (const f of lootFx) if ((f.l -= dt) <= 0) f.dead = true;
    prune(lootFx);
    const n = caps.length, gap = min(58, (W - 24) / n), cy = round(H * .3);
    let busy = caps.some(c => c.st == 1 || c.st == 2);
    for (const c of caps) {
      c.t += dt;
      c.x = W / 2 + (c.i - (n - 1) / 2) * gap; c.y = cy + sin(timeNow * 2 + c.ph) * 2;
      if (c.st == 0) {
        // tap it (or press a key for the next one) — one at a time, so each gets its moment
        if (!busy && scrT > .5 && (tapped(c.x - gap / 2, c.y - 28, gap, 64) || inp.enter || inp.num == c.i + 1)) { c.st = 1; c.t = 0; busy = true; inp.enter = false; inp.num = 0; c.order = caps.filter(q => q.st).length; sfx('charge', 1.2, .6); }
      } else if (c.st == 1) {
        if (c.t > CAP_CHARGE) { c.st = 2; c.t = 0; c.step = 0; capBurst(c, 0); sfx('charge', 1, .5); }
      } else if (c.st == 2) {
        const w = capWait(c.step);
        if (tapped(c.x - gap / 2, c.y - 28, gap, 64)) c.t = max(c.t, w - .12);      // an impatient finger shortens the wait, never the outcome
        if (c.t > w) {
          c.t = 0;
          if (c.step < c.r) { c.step++; capBurst(c, c.step); sfx('charge', 1 + c.step * .09, .5); }      // it goes higher
          else capOpen(c);
        }
      }
    }
  },
  mir: 1,
  draw() {
    bgDraw();
    textS(T('salvage'), W / 2, 8, K.o, 1, 2);
    const left = caps.filter(c => c.st == 0).length;
    if (left && floor(scrT * 2.5) % 2) text(T('tapCap'), W / 2, 28, K.u, 1);
    for (const f of lootFx) {
      const k = f.l / f.m;
      if (f.k == 'pillar') {                           // divine: a column of light from the top of the screen
        g.globalAlpha = .55 * k; g.fillStyle = K.o; g.fillRect(round(f.x) - 8, 0, 17, round(f.y));
        g.globalAlpha = .8 * k; g.fillStyle = K['7']; g.fillRect(round(f.x) - 3, 0, 7, round(f.y));
        g.globalAlpha = 1;
        glowRect(round(f.x) - 10, 0, 21, round(f.y), K.n, .7 * k);
      } else for (let i = 0; i < 7; i++) {             // secret: torn scanlines
        g.fillStyle = K['rp07'[rndi(0, 3)]]; g.fillRect(rndi(-20, W - 30), rndi(0, H), rndi(30, W), rndi(1, 3));
      }
    }
    for (const r of lootRays) {                        // light pouring out, slowly turning
      const k = r.l / r.m, col = rarCol(r.tier);
      for (let i = 0; i < r.n; i++) {
        const a = r.a + i * TAU / r.n, cs = cos(a), sn = sin(a), l = r.len * (.4 + .6 * k);
        line(r.x + cs * 9, r.y + sn * 9, r.x + cs * l, r.y + sn * l, col);
        if (i % 2 == 0) { gg.globalAlpha = k; line(r.x + cs * 9, r.y + sn * 9, r.x + cs * l, r.y + sn * l, col, gg); gg.globalAlpha = 1; }
      }
    }
    for (const c of caps) {
      // shown: the tier the capsule wears right now. -1 while sealed, the rung it stands on during the climb, its own once open
      const x = round(c.x), y = round(c.y), shown = c.st == 2 ? c.step : c.st == 3 ? c.r : -1;
      // capsules are drawn at double size: they are what this screen is about
      const cap = (name, f, ox, oy, r0, rows, dy) => { const sp = SP[name]; g.drawImage(ATLAS, sp.x + f * sp.w, sp.y + r0, sp.w, rows, round(x + ox) - sp.w, y + oy + dy, sp.w * 2, rows * 2); };
      if (shown >= 0) capAura(c, x, y, shown, c.st == 3);
      if (c.st < 3) {
        // touched, it rattles; at every rung it rattles again, harder the longer it holds out
        const k = c.st ? min(1, c.t / (c.st == 2 ? capWait(c.step) : CAP_CHARGE)) : 0, j = c.st == 1 ? k * 3.5 : k * k * (2.5 + shown * .5);
        const name = shown < 0 ? 'capQ' : 'cap' + shown, f = c.st ? 1 : floor(timeNow * 3 + c.i) % 2;
        const jx = rnd(-j, j) * .4, jy = round(rnd(-j, j) * .25);
        if (shown == 6 && floor(timeNow * 10 + c.i * 3) % 5 == 0) {                       // secret: the picture tears
          g.globalAlpha = .5; cap('cap4', f, -2, 0, 0, 20, -20); cap('cap1', f, 2, 0, 0, 20, -20); g.globalAlpha = 1;
          for (let s = 0; s < 4; s++) cap(name, f, rndi(-3, 3), 0, s * 5, 5, -20 + s * 10);
        } else cap(name, f, jx, jy, 0, 20, -20);
        if (shown == 5) { g.fillStyle = rarCol(5); g.fillRect(x - 9, y - 7, 19, 1); g.fillRect(x - 9, y + 4, 19, 1); }      // cosmic: the band runs through the spectrum
        if (shown < 0) textS('?', x + jx + 1, y + jy - 7, K[c.st || floor(timeNow * 2 + c.i) % 2 ? '7' : 'u'], 1, 2);
        if (c.st) {
          glow(x, y, 12 + k * 10, shown < 0 ? K['7'] : K[RAR[shown].k], .4);
          if (shown >= 5) { circ(x, y, 30 - 28 * k, rarCol(shown)); if (k > .1) fxs.lens.push({ x: c.x, y: c.y, r: min(shown >= 8 ? 16 : 10, k * 10), s: 1.8 }); }      // the upper tiers cave in before the next step
        }
        if (c.st == 2) text(Lp(RAR[shown].n), x, y + 25, rarCol(shown), 1);            // the rung it is on, said out loud
      } else {
        // split open: the halves drift apart, light of its rarity in the gap
        const gapY = min(12, 3 + round(c.t * 24)), col = rarCol(c.r);
        g.fillStyle = col; g.fillRect(x - 8, y - gapY, 17, gapY * 2);
        g.fillStyle = K['7']; g.fillRect(x - 5, y - gapY + 1, 11, max(1, gapY * 2 - 2));
        cap('cap' + c.r, 0, 0, 0, 0, 10, -20 - gapY);
        cap('cap' + c.r, 0, 0, 0, 10, 10, gapY);
        glow(x, y, 15 + c.r * 2, K[RAR[c.r].g], .6);
        if (c.r >= 3 && chance(.3)) part(x + rnd(-6, 6), y, rnd(-14, 14), rnd(-55, -15), rnd(.4, .9), RAR[c.r].ramp, 1, 0, .5);
      }
    }
    fxDraw();
    popsDraw();
    // what came out, in the order it was opened
    const lw = min(W - 16, 220), lx = round((W - lw) / 2), y0 = round(H * .3) + 48;
    const done = caps.filter(q => q.st == 3 && q.t >= .12).sort((a, b) => a.order - b.order);
    const card = (c, tight) => {
      const own = wrapText(Lp(c.w, 1) + c.sfx, lw - 12), lines = tight ? [own[0] + (own.length > 1 ? ' ..' : '')] : own.slice(), a = c.art;
      if (a) {
        lines.push(T('artifact') + ': ' + artName(a));
        if (!tight) for (const ln of wrapText(c.kept ? Object.keys(a.s).map(k => statText(k, a.s[k])).join('  ') : T('noRoom'), lw - 36)) lines.push(ln);      // leave room for the tile
      }
      return { c, lines, own: tight ? 1 : own.length, h: 13 + lines.length * 9 };
    };
    let cards = done.map(c => card(c, false));
    if (cards.reduce((s, q) => s + q.h + 3, 0) > uiFoot() - UI.G - y0) cards = done.map(c => card(c, true));      // not enough room: one line each
    let ly = y0;
    for (const q of cards) {
      const col = rarCol(q.c.r);
      panel(lx, ly, lw, q.h, col, K['1']);
      g.fillStyle = col; g.fillRect(lx + 2, ly + 2, 2, q.h - 4);
      text(Lp(RAR[q.c.r].n), lx + 7, ly + 3, col);
      q.lines.forEach((ln, i) => text(ln, lx + 7, ly + 12 + i * 9, i < q.own ? K.v : i == q.own ? col : K.r));
      if (q.c.art && q.h >= 31) artTile(q.c.art, lx + lw - 21, ly + q.h - 20, false);
      ly += q.h + 3;
    }
    if (!left && caps.every(c => c.st == 3 && c.t > .7) && footBar(null, [T('next'), inp.enter])) setScreen('clear');
  },
};
Object.assign(window.NOID, { loot(r) { lootForce = r || null; setScreen('loot'); } });
