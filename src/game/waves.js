// ---------- rounds: 3 generated waves, then a boss; forever ----------
// The three waves are a warm-up, the round's theme and a mix of everything met so far: see skill.js
const WAVES_PER_ROUND = 3;
let waveT = 0, waveState = 0, clearT = 0, reinfLeft = 0, meteorT = 0, seekT = 8, usedArch = [], banner = null;
let roundStats = { score: 0, kills: 0, t: 0 };
// waveState: 0 fighting, 1 wave cleared (short breather), 2 boss warning, 3 boss fight, 4 boss dying

const fieldY = fr => round(TOPY + 9 + (H - 172 - TOPY) * fr);     // 0 = top of the play field, 1 = lowest spot for scenery
const fCols = () => clamp(round((5.2 + roundN * .5) * sqrt(D.count) * pow(wideK(), .75)), 5, min(22, 9 * wideK(), (W - 36) / 16) | 0);
const fRows = () => clamp(round((2.3 + roundN * .36) * sqrt(D.count)), 2, 6);

function enemyPool() {
  const r = roundN + (sector.type == 0 ? 1 : 0), p = ['grunt', 'grunt', 'diver'];
  if (r >= 2) p.push('aimer', 'split');
  if (r >= 3) p.push('tank', 'bomber', 'aimer', 'charger', 'healer');
  if (r >= 4) p.push('phantom', 'sniper', 'shielder', 'charger');
  if (r >= 5) p.push('grav', 'carrier', 'tank');
  return p;
}
function mkRows(n) {
  const pool = enemyPool(), rows = [];
  let carrier = false;
  for (let i = 0; i < n; i++) {
    let k = i == n - 1 ? pick(['grunt', 'grunt', 'diver']) : pick(pool);
    if (chance(D.bomb)) k = 'bomber';
    if (chance(D.cloak)) k = 'phantom';
    if (k == 'carrier') { if (carrier || i) k = 'tank'; else carrier = true; }
    rows.push(k);
  }
  return rows;
}
// free flyers: weavers, and from round 3 spinners among them; there is always at least one from round 2 on
function addWeavers(n) {
  if (roundN > 1) n++;
  for (let i = 0; i < n; i++) mkFoe(roundN > 2 && chance(.4) ? 'spinner' : 'weaver', W / 2, -20, { cy: fieldY(.2 + .55 * random()) });
}
function showBanner(txt, sub, col = K.o, dur = 1.8) { banner = { txt, sub, col, t: 0, dur }; }

// enemies fit to circle a body (no two-slot carriers, no formation-only snipers)
const squadKinds = () => enemyPool().filter(k => k != 'carrier' && k != 'sniper' && k != 'grav' && k != 'charger');
const squadN = n => max(3, round(n * 1.3 * sqrt(D.count) * (1 + roundN * .06)));
const ARCH = {
  // name: [weight assault, fortress, anomaly, min round, build]
  inv: [6, 1, 2, 1, () => {
    mkFormation(W / 2, 22, fCols(), mkRows(fRows()));
    if (sector.type == 2 || chance(.4)) {
      const p = mkBody('planet', pick([32, W - 32]), fieldY(.95), rndi(9, 12), { sub: rndi(0, 7) });
      if (roundN > 1) mkSquad(p, p.r + 12, squadN(3), squadKinds(), rsign() * .9);
    }
    addWeavers(floor(roundN / 3));
  }],
  pincer: [4, 1, 1, 2, () => {
    const r = max(2, fRows() - 1);
    mkFormation(W / 2, 22, max(4, fCols() - 2), mkRows(r), { spd: 14 }).dir = 1;
    mkFormation(W / 2, 22 + r * 13 + 12, max(3, fCols() - 3), ['diver', 'grunt'], { spd: 20, maxY: H - 140 }).dir = -1;
    addWeavers(1 + floor(roundN / 4));
  }],
  escort: [4, 3, 1, 2, () => {
    const st = mkStation(pick(TPL_SIZE[0]), W / 2, 22);
    mkFormation(W / 2, 22 + st.rows * CS + 10, fCols(), mkRows(max(2, fRows() - 1)));
  }],
  station: [1, 6, 1, 1, () => {
    const cls = clamp(floor((roundN - 1) / 2.5) + floor(D.big / 2), 0, 2);
    const st = mkStation(pick(TPL_SIZE[cls]), W / 2, 26);
    if (W >= 264) for (const sd of [-1, 1]) mkStation(pick([0, 0, 1]), W / 2 + sd * (W / 2 - 46), 30 + rndi(0, 16), { ax: 3 });   // wide field: satellites on the flanks
    if (roundN > 1 || sector.type != 1) mkFormation(W / 2, 26 + st.rows * CS + 12, max(4, fCols() - 2), mkRows(1));
    addWeavers(floor(roundN / 3));
  }],
  twin: [1, 4, 1, 3, () => {
    mkStation(0, W / 2 - 52, 26, { ax: 4 });
    mkStation(pick([0, 1]), W / 2 + 42, 40, { ax: 4 });
    mkFormation(W / 2, 100, max(4, fCols() - 2), mkRows(2));
  }],
  dyson: [1, 5, 2, 1, () => {
    const n = clamp(2 + floor((roundN - 1) / 3) + D.rings, 2, 4);
    mkDyson(W / 2, 44 + 21 + (n - 1) * 12, n);
    addWeavers(1 + floor(roundN / 3) + (W > 260 ? 2 : 0));
  }],
  // a black hole with a rock belt and a squadron holding orbit just outside its grip
  hole: [2, 1, 5, 1, () => {
    // one hole in round 1, a pair from round 2, three from round 4: together with the holes still here from
    // the earlier waves (they stay all round) never more than HOLES_MAX. Several holes pull on each other.
    const old = freeHoles(), want = roundN > 3 ? 3 : roundN > 1 ? 2 : 1, n = max(0, min(want, HOLES_MAX - old.length)), sd = rsign();
    const cx = W / 2, cy = fieldY(.72), R = n > 1 ? 42 : 0, a0 = rnd(TAU), made = [];
    for (let i = 0; i < n; i++) {
      const a = a0 + i * TAU / n, r = i ? rnd(4.5, 5.5) : 6 + min(2, floor(roundN / 4));
      const b = mkBody('hole', cx + cos(a) * R, cy + sin(a) * R * .7, r);
      // roughly circular start, each with its own error: the dance never repeats
      if (n > 1) { const v = rnd(15, 24); b.vx = -sin(a) * v * sd + rnd(-5, 5); b.vy = cos(a) * v * sd * .7 + rnd(-5, 5); }
      made.push(b);
    }
    const h = made[0] || old[0];
    if (made[0]) mkOrbit(h, 30, 9, .5 * sd, { rock: true });
    for (let i = 1; i < made.length; i++) mkOrbit(made[i], 17, 5, rnd(.6, .9) * -sd, { rock: true });
    mkSquad(h, h.r * 6.2 + 8, squadN(5), squadKinds(), -.45 * sd);
    mkFormation(W / 2, 22, max(4, fCols() - 1), mkRows(max(1, fRows() - 2)), { maxY: 40 });
    if (n == 1 && !old.length && roundN > 2 && W > 200) { const p = mkBody('planet', W / 2 + sd * (W / 2 - 22), fieldY(.25), rndi(7, 9), { sub: rndi(0, 7) }); pairOrbit(h, p, sd); }
  }],
  // two stars circling each other, each with its own escort
  binary: [1, 1, 4, 2, () => {
    const y = fieldY(.62), a = mkBody('star', W / 2 - 24, y, 7, { sub: rndi(0, 3) }), b = mkBody('star', W / 2 + 24, y, 6, { sub: rndi(0, 3) });
    pairOrbit(a, b);
    mkOrbit(a, 15, 5, 1.3 * rsign(), { rock: true });
    mkSquad(b, 16, squadN(3), squadKinds(), rsign());
    mkFormation(W / 2, 22, fCols(), mkRows(2), { maxY: 40 });
    addWeavers(1);
  }],
  // a big planet with a belt, a moon on a real orbit and a squadron
  planet: [2, 1, 5, 1, () => {
    const side = rsign(), r = rndi(15, 19);
    const p = mkBody('planet', W / 2 + side * 30, fieldY(.7), r, { sub: rndi(0, 7), ring: chance(.5) });
    mkOrbit(p, r + 12, 6 + floor(r / 3), .55 * side, { rock: true });
    if (roundN > 1) {
      const m = mkBody('planet', p.bx - side * (r + 30), p.by - 8, rndi(5, 7) + 1, { sub: 7 });
      pairOrbit(p, m, -side);
      mkSquad(p, r + 23, squadN(4), squadKinds(), -.5 * side);
    }
    mkFormation(W / 2, 22, max(4, fCols() - 1), mkRows(max(1, fRows() - 1)), { maxY: 50 });
  }],
  lens: [1, 3, 4, 2, () => {
    if (freeHoles().length < HOLES_MAX) mkBody('hole', W / 2, fieldY(.95), 6);
    mkStation(pick(TPL_SIZE[roundN > 4 ? 1 : 0]), W / 2, 24);
    addWeavers(1 + floor(roundN / 3));
  }],
  belt: [1, 1, 3, 1, () => {
    const p = mkBody('planet', W / 2, fieldY(.7), rndi(11, 14), { sub: rndi(0, 7), ring: true }), sd = rsign();
    mkOrbit(p, 26, 10, .5 * sd, { rock: true });
    if (roundN > 1) mkSquad(p, 39, squadN(5), squadKinds(), -.4 * sd); else mkOrbit(p, 40, 14, -.35 * sd, { rock: true });
    mkFormation(W / 2, 22, fCols(), mkRows(2), { maxY: 34 });
  }],
  // clouds of small fry around a few big ones
  swarm: [5, 1, 2, 2, () => {
    for (let i = 0, n = round((14 + roundN * 2) * sqrt(D.count) * wideK()); i < n && i < 44; i++) mkFoe('mini', rnd(10, W - 10), -8 - rnd(90));
    mkFormation(W / 2, 22, max(4, fCols() - 2), mkRows(2), { maxY: 60 });
    addWeavers(2);
  }],
  // three worlds thrown at each other: something is going to break
  clash: [1, 1, 4, 3, () => {
    const y = fieldY(.6), n = W > 240 ? 4 : 3;
    for (let i = 0; i < n; i++) {
      const a = i / n * TAU + rnd(.5), d = min(W / 2 - 26, 46), b = mkBody(chance(.25) ? 'star' : 'planet', W / 2 + cos(a) * d, y + sin(a) * 30, rndi(8, 12), { sub: rndi(0, 3) });
      b.vx = -cos(a) * rnd(12, 22) - sin(a) * 9; b.vy = -sin(a) * rnd(10, 16) + cos(a) * 9;
    }
    mkFormation(W / 2, 22, fCols(), mkRows(max(2, fRows() - 1)), { maxY: 40 });
    addWeavers(2);
  }],
};
function buildWave() {
  let name;
  if (roundN == 1 && waveN == 1) name = ['inv', 'station', 'planet'][sector.type];
  else {
    const c = Object.keys(ARCH).filter(k => ARCH[k][3] <= roundN && !usedArch.includes(k));
    let tot = 0;
    for (const k of c) tot += ARCH[k][sector.type];
    let r = random() * tot;
    name = c[0];
    for (const k of c) if ((r -= ARCH[k][sector.type]) <= 0) { name = k; break; }
  }
  usedArch.push(name);
  ARCH[name][4]();
  spawnNums();
  if (typeof eqWave == 'function') eqWave();          // now and then a loot capsule: a small equation (late/equation.js)
  // modifiers that add scenery
  for (let i = 0; i < D.bodies; i++) {
    for (let n = 0; n < 12; n++) {
      const x = rnd(22, W - 22), y = fieldY(rnd(.8, 1.05)), r = rndi(7, 10);
      if (bodies.some(b => hypot(b.bx - x, b.by - y) < b.r + r + 26)) continue;
      mkBody('planet', x, y, r, { sub: rndi(0, 7) });
      break;
    }
  }
  if (D.holes && freeHoles().length < HOLES_MAX) { const h = mkBody('hole', rnd(30, W - 30), fieldY(.9), 5, { gm: .55 + D.holes * .1 }), v = 12 + D.holes * 2, an = rnd(TAU); h.vx = cos(an) * v; h.vy = sin(an) * v * .6; }      // a rogue hole on the loose
  if (D.flare && !bodies.some(b => b.kind == 'star')) mkBody('star', pick([22, W - 22]), fieldY(.3), 6, { sub: rndi(0, 2) });
  if (D.pulsar) mkBody('star', pick([18, W - 18]), fieldY(.6), 5, { sub: 3 }).pul = 1;
  reinfLeft = ceil(D.reinf / 2) + (roundN > 1 ? 1 : 0);          // from round 2 every wave gets a second helping
  meteorT = 3; seekT = rnd(6, 10);
}

function startRun() {
  score = 0; combo = 0; maxCombo = 0; kills = 0; roundN = 1; runT = 0;
  clearWorld(); resetPlayer();
  D = baseD();
  dropMeter = .35; dropAt = 0; mgReq = [];
  setScreen('choose');
}
function startRound(offer) {
  sector = offer; D = makeD(offer);
  mgReq = offer.req || [];                    // the guns this round's tasks call for (mathguns.js)
  rplan = offer.plan || skPlan(); skLast = rplan.theme; skRound = skTally();      // the round's theme and its tally (skill.js)
  clearWorld(); formations = [];
  waveN = 0; usedArch = [];
  roundStats = { score, kills, t: 0, combo: 0 };
  maxCombo = 0;
  for (const k of ['wide', 'magnet', 'slow', 'x2', 'jam', 'shrink', 'fast', 'droneT']) P[k] = 0;
  P.x = W / 2;
  bgNebula(offer.type * 1000 + offer.lvl * 37 + roundN * 7 + 3);
  setScreen('play');
  mathArm();
  nextWave();
  serveBall();
}
function nextWave() {
  waveN++; waveT = 0; clearT = 0;
  runSave(1);                                 // every wave starts from a checkpoint (run.js)
  bgWarpT = 0;
  if (waveN > WAVES_PER_ROUND) {
    waveState = 2;
    showBanner(T('warning'), T('incoming') + ': ' + T('bs' + sector.boss), K.i, 2.4);
    sfx('warn'); if (typeof musicMode == 'function') musicMode('boss');
    return;
  }
  waveState = 0;
  if (P.perk.guard) P.shield = min(3, P.shield + 1);
  buildWave();
  // every wave says its part in the round; the very first round keeps its two lessons in the waves beside the theme
  const part = waveN == 2 ? skThemeName(rplan) : T(waveN == 1 ? 'phWarm' : 'phMix');
  showBanner(T('wave') + ' ' + waveN + '/' + WAVES_PER_ROUND, roundN == 1 && waveN != 2 ? T(waveN == 1 ? (inp.touch ? 'numHint' : 'numHintK') : inp.touch ? 'h2' : 'h2k') : part);
}
function waveCleared() {
  waveState = 1; clearT = 0;
  bgWarpT = 1;
  sfx('clear');
  const bonus = 150 * waveN * roundN;
  score += round(bonus * D.score);
  popup(W / 2, fieldY(.5), T('waveClear') + ' +' + round(bonus * D.score), K.b, 1);
  for (const e of eshots) { e.dead = true; part(e.x, e.y, 0, 0, .3, '7ji', 1); }
  for (const e of foes) if (e.noreq && !e.dead) { e.dead = true; boom(e.x, e.y, 1, e.K.ramp, true); if (e.loot) spawnDrop(e.x, e.y, e.loot); }
  for (const p of looseParts) p.lt = min(p.lt, rnd(.1, .5));
  for (const st of stations) st.leaving = true;
  leaveBodies(waveN >= WAVES_PER_ROUND);                           // black holes stay until the round is over
}
function directorStep(dt) {
  waveT += dt; roundStats.t += dt; runT += dt;
  if (comboT > 0 && (comboT -= dt) <= 0) combo = 0;
  windX = D.wind && waveState != 1 ? (floor(waveT / 7) % 2 ? 1 : -1) * 13 * D.wind : 0;
  if (waveState == 0) {
    if (D.meteor && (meteorT -= dt) <= 0) {
      meteorT = max(1.1, 4.6 - D.meteor * .7) * rnd(.7, 1.3);
      const m = mkFoe('meteor', rnd(10, W - 10), TOPY - 4);
      m.vy = rnd(34, 56); m.vx = rnd(-16, 16);
      if (chance(.3)) { m.spr = 'rockM'; m.r = 5; m.hp = m.max = 4; }
    }
    // packs of seekers keep the pressure on; a thief shows up when there is something to steal
    if (roundN > 1 && (seekT -= dt) <= 0 && foes.length < 60) {
      seekT = rnd(9, 14) / D.dive;
      const n = 2 + min(4, floor(roundN / 3)), x0 = rnd(20, W - 20);
      for (let i = 0; i < n; i++) mkFoe('seeker', clamp(x0 + (i - n / 2) * 12, 8, W - 8), TOPY - 6 - i * 5);
      if (drops.length && roundN > 1 && !foes.some(e => e.k == 'thief' && !e.dead) && chance(.6)) mkFoe('thief', pick([-6, W + 6]), TOPY + 20);
    }
    numDirector(dt);
    const left = reqLeft();
    if (reinfLeft > 0 && waveT > 6 && (left <= 3 || waveT > 22)) {
      reinfLeft--;
      popup(W / 2, 30, T('reinf'), K.i, 1); sfx('warn', 1.3, .5);
      if (chance(.5)) mkFormation(W / 2, 22, max(4, fCols() - 2), mkRows(1), { maxY: H - 160 });
      else { addWeavers(2 + floor(roundN / 3)); for (let i = 0; i < 3; i++) mkFoe('mini', rnd(20, W - 20), -10 - i * 8); }
      waveT = min(waveT, 8);
    } else if (waveT > 1.5 && left == 0 && reinfLeft <= 0 && !numQueue.length) waveCleared();
  } else if (waveState == 1) {
    if ((clearT += dt) > 1.5) nextWave();
  } else if (waveState == 2) {
    if ((clearT += dt) > 2.5 && __have() >= 3) { waveState = 3; spawnBoss(sector.boss); }
  } else if (waveState == 3) {
    if (boss && boss.hp <= 0) { waveState = 4; clearT = 0; bossDeath(); }
  }
}
// the boss module calls this when its death animation is over
function roundCleared() {
  if (P.dead) return;
  dropsHaul();
  runSave(0, roundN + 1);                     // the round is won: from here a reload lands on the next sector choice
  setScreen(SCR.loot ? 'loot' : 'clear');      // capsules first, then the summary
}
