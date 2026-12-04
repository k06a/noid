// ---------- screens: play, sector choice, round summary, game over ----------
const FP3D_ENTRY = false;      // the 3D cockpit is parked: set to true to bring back its button in the top strip and the V key
let paused = false, slowMo = 1, shotTick = 0;

function worldStep(dt) {
  runTimers(dt);
  if (typeof ddStepSession == 'function') ddStepSession(getDdState(), dt, numsAlive() > 0);
  directorStep(dt);
  bodiesPhysics(dt);
  for (const b of bodies) bodyStep(b, dt);
  for (const st of stations) stationStep(st, dt);
  for (const ob of orbits) orbitStep(ob, dt);
  for (const f of formations) formStep(f, dt);
  for (let i = 0; i < foes.length; i++) if (!foes[i].dead) foeStep(foes[i], dt);
  if (boss && !boss.dead) boss.update(dt);
  paddleStep(dt);
  fireStep(dt);
  mathStep(dt);
  for (let i = 0; i < balls.length; i++) if (!balls[i].dead) ballStep(balls[i], dt);
  if (shotTick ^= 1) { shotsStep(dt * 2); eshotsStep(dt * 2); }      // bullets tick at 60 Hz: twice the budget for twice the bullets
  dropsStep(dt); loosePartsStep(dt);
  prune(balls); prune(shots); prune(eshots); prune(foes); prune(solids); prune(bodies); prune(drops); prune(stations); prune(orbits); prune(formations);
  if (!balls.length && !P.serving && !P.dead) allBallsLost();
}
function drawWorld() {
  bgDraw();
  g.save(); g.translate(fxs.sx, fxs.sy);
  gg.save(); gg.translate(fxs.sx, fxs.sy);
  bodiesUnder(); orbitsUnder();
  for (const b of bodies) drawBody(b);
  drawLinks();
  for (let i = 0; i < solids.length; i++) { const s = solids[i]; if (!s.body && !s.dead) s.T.draw(s); }
  if (boss) boss.draw();
  drawDrops(); drawShots(); drawMath(); drawEshots(); drawBeam(); drawBalls();
  if (typeof drawHsaTargetLock == 'function') drawHsaTargetLock();
  drawPaddle();
  fxDraw();
  drawFog();
  g.restore(); gg.restore();
}
const dim = (a = .72, x, y, w, h) => dim2(a, x, y, w, h);      // with a box: only holes under that box lose their disc (lensCover)

SCR.play = {
  enter() { paused = scrName == 'play' && notesArg && notesArg.back == 'play' ? true : false; notesArg = null; slowMo = 1; if (typeof musicMode == 'function') musicMode(waveN > WAVES_PER_ROUND ? 'boss' : 'game'); },
  frame(dt) {
    if (pzUp()) { gameSpeed = 1; pzFrame(dt); return; }
    if (!P.dead && (inp.pause || tapped(W - 24, 0, 24, UI.T, RTL) || (inp.blur && window.parent === window && !paused))) { paused = inp.blur ? true : !paused; sfx('click'); }
    if (paused) { gameSpeed = 1; return; }
    if (!P.dead && typeof fpEnter == 'function' && FP3D_ENTRY && (tapped(W - 40, 0, 20, 13, RTL) || fpWant())) { fpEnter(); if (scrName != 'play') return; }      // into the cockpit: first-person 3D
    gameSpeed = slowMo * (P.slow > 0 ? .5 : 1) * (D.flux ? 1 + sin(waveT * .9) * .07 * D.flux : 1);
    const tt = P.slow > 0 ? [.72, .9, 1.2] : [1, 1, 1];
    for (let i = 0; i < 3; i++) fxs.tint[i] += (tt[i] - fxs.tint[i]) * min(1, dt * 6);
    paddleFrame(dt);
    let fv = bgWarp * .95;
    if (P.rmulT > 0) fv = max(fv, min(.48, .16 + .06 * P.rmul) * min(1, P.rmulT));
    if (P.fast > 0) fv = max(fv, .45);
    for (const b of balls) if (b.boost > .4) fv = max(fv, .5);
    fxs.fovT = P.dead ? 0 : fv;
    fxs.turnT = clamp(P.vx / 150, -1, 1);
    if (inp.num) mathPress(inp.num - 1);
    if (inp.act || inp.enter) launchAll();
    const gdt = dt * gameSpeed * (hitStop > 0 ? 0 : 1);
    fxStep(gdt);
    ballsFrame();
    beamFrame(gdt);
    windFx(dt);
  },
  update(dt) { if (!paused && !pzUp()) worldStep(dt); },
  draw(dt) {
    drawWorld();
    mirOn(); drawHud(); payHud(); mirOff();
    payFxDraw();
    popsDraw();
    drawBanner(paused ? 0 : dt);
    if (!paused && !P.dead && balls.length && balls.every(b => b.stuck) && floor(timeNow * 2.5) % 2) textS(T(inp.touch ? 'launch' : 'launchKb'), W / 2, padY() - 24, K.o, 1);
    if (paused) {
      dim();
      mirOn();
      textS(T('pause'), W / 2, H * .3, K.o, 1, 2);
      // one stack: the way on first, the settings under it, and the way out last and apart from the rest
      const bw = 120, x = round((W - bw) / 2), st = UI.H + UI.G;
      let y = round(H * .3) + 28;
      if (btn(x, y, bw, T('resume'), B_MAIN, { hot: inp.enter })) paused = false;
      y += st;
      if (btn(x, y, bw, T('sound') + ' ' + T(muted ? 'off' : 'on'), B_QUIET)) setMute(!muted);
      y += st;
      if (btn(x, y, bw, langOf(LID).name, B_QUIET)) langOpen();      // the language can change in the middle of a run
      y += st;
      if (update) { if (btn(x, y, bw, T('update') + ' ' + update.version, B_NEWS)) { showNotes(true, 'play'); return; } y += st; }
      y += UI.GG - UI.G;
      if (btn(x, y, bw, T('quit'), B_DANGER)) { fxs.tint = [1, 1, 1]; setScreen('title'); }
      y += UI.H + UI.GG + UI.G;
      text(sector.id + '  ' + T(TYPE_KEY[sector.type]), W / 2, y, K[TYPE_COL[sector.type]], 1);
      sector.mods.forEach(([mi, t], j) => text(modName(mi, t), W / 2, y + 11 + j * 9, K.u, 1));
      mirOff();
    }
    if (pzUp()) pzDraw();
  },
};

// ---- pick 1 of 3 sectors ----
let offers = null, chosen = -1, chooseT = 0;
// the guns a sector's tasks call for, in their own colours, ending at x
function reqGuns(o, x, y) {
  if (!o.req || !o.req.length) return;
  for (let i = o.req.length; i--;) { const q = mgDef(o.req[i]), lab = mgLabel(q); text(lab, x, y, K[q.c], 2); x -= textW(lab) + 4; }
  text('★', x, y, K.o, 2);
}
// tall card for landscape screens: everything stacked, text wrapped to the card
function sectorCardTall(o, x, y, cw, ch, col) {
  g.fillStyle = col; g.fillRect(x + 2, y + 2, cw - 4, 11);
  fit(cw - 30); text(T(TYPE_KEY[o.type]), x + 5, y + 4, K['0']);
  text(o.id, x + cw - 5, y + 4, K['0'], 2);
  let my = y + 18;
  for (const [mi, t] of o.mods) {
    for (const ln of wrapText(Lp(MODS[mi], 2), cw - 12)) { text(ln, x + 6, my, K.v); my += 9; }
    for (let k = 0; k < 5; k++) { g.fillStyle = k < t ? col : K['3']; g.fillRect(x + 6 + k * 5, my, 3, 5); }
    my += 11;
  }
  const fy = y + ch - 11;
  if (my < fy - 34) for (const ln of wrapText(T(['dA', 'dF', 'dX'][o.type]), cw - 12)) { text(ln, x + 6, my + 2, K['4']); my += 9; }
  reqGuns(o, x + cw - 6, fy - 22);
  fit(cw - 8); text(T('bs' + o.boss), x + cw / 2, fy - 11, K.t, 1);
  text('☠'.repeat(ceil(o.lvl / 3)), x + 6, fy, K.i);
  text('×' + (1 + o.lvl * .12).toFixed(2), x + cw - 6, fy, K.n, 2);
}
function sectorCardWide(o, x, y, cw, ch, col) {
  g.fillStyle = col; g.fillRect(x + 2, y + 2, cw - 4, 11);
  fit(cw - 30); text(T(TYPE_KEY[o.type]), x + 5, y + 4, K['0']);
  text(o.id, x + cw - 5, y + 4, K['0'], 2);
  o.mods.forEach(([mi, t], j) => {
    const my = y + 17 + j * 10;
    fit(cw - 40); text(Lp(MODS[mi], 2), x + 6, my, K.v);
    for (let k = 0; k < 5; k++) { g.fillStyle = k < t ? col : K['3']; g.fillRect(x + cw - 30 + k * 5, my + 1, 3, 5); }
  });
  if (ch > 60) {                                          // the sector in a few words, when they fit beside the guns its tasks call for
    const d = T(['dA', 'dF', 'dX'][o.type]), room = cw - 16 - 18 * (o.req && o.req.length ? o.req.length + 1 : 0);
    if (textW(d) <= room) text(d, x + 6, y + ch - 21, K['4']);
    reqGuns(o, x + cw - 6, y + ch - 21);
  }
  const fy = y + ch - 11;
  text('☠'.repeat(ceil(o.lvl / 3)), x + 6, fy, K.i);
  text(T('bs' + o.boss), x + cw / 2 + 6, fy, K.t, 1);
  text('×' + (1 + o.lvl * .12).toFixed(2), x + cw - 6, fy, K.n, 2);
}
SCR.choose = {
  enter() { runSave(0); offers = offerSectors(roundN); chosen = -1; bgWarpT = .2; fxs.tint = [1, 1, 1]; if (typeof musicMode == 'function') musicMode('menu'); },
  mir: 1,
  draw() {
    bgDraw();
    textS(T('round') + ' ' + roundN, W / 2, 5, K.o, 1, 2);
    text(T('choose'), W / 2, 23, K.u, 1);
    if (offers[0].plan) { fit(W - 12); text(skThemeName(offers[0].plan), W / 2, 33, offers[0].plan.fresh ? K.n : K.b, 1); }      // what the round's maths is about
    const land = W > H, y0 = 44, gap = 5;                     // landscape: the three cards stand side by side
    const cw = land ? min(190, floor((W - 16 - gap * 2) / 3)) : min(W - 16, 196);
    const ch = land ? min(176, H - y0 - UI.H - UI.M - UI.GG) : min(76, floor((H - y0 - UI.H - UI.M - UI.G) / 3) - 4);
    const x0 = round((W - (land ? cw * 3 + gap * 2 : cw)) / 2);
    for (let i = 0; i < 3; i++) {
      const o = offers[i], col = K[TYPE_COL[o.type]], ap = clamp(scrT * 4 - i * .5, 0, 1), sl = round((1 - smooth(ap)) * (land ? H : W));
      const x = land ? x0 + i * (cw + gap) : x0 + sl, y = land ? y0 + sl : y0 + i * (ch + 4), sel = chosen == i;
      if (chosen >= 0 && !sel) g.globalAlpha = .35;
      panel(x, y, cw, ch, sel && floor(scrT * 20) % 2 ? K['7'] : col, K['1']);
      (land ? sectorCardTall : sectorCardWide)(o, x, y, cw, ch, col);
      g.globalAlpha = 1;
      if (chosen < 0 && ap >= 1 && (tapped(x, y, cw, ch) || inp.num == i + 1)) { chosen = i; chooseT = scrT; sfx('select'); flash(.25, [1, 1, 1]); }
    }
    const bw = land ? cw * 3 + gap * 2 : cw;
    // the foot: the way back at the start side, and beside it what the run has (hull, score)
    const fy = uiFoot(), fx = x0 + UI.BACK + UI.GG;
    spr('i_repair', fx + 3, fy + 9);
    bar(fx + 9, fy + 7, 50, 4, P.hp / P.max, K.b);
    text(score, x0 + bw, fy + 5, K.v, 2);
    if (chosen < 0 && btn(x0, fy, UI.BACK, T('menu'), B_PLAIN, { hot: inp.pause })) { clearWorld(); setScreen('title'); return; }
    if (chosen >= 0 && scrT - chooseT > .5) {
      // the round brings the guns its tasks need; the player is asked only when some gun has to stay at home
      const o = offers[chosen];
      mgReq = o.req || [];
      if (mgChoice()) setScreen('hangar', { offer: o }); else startRound(o);
    }
  },
};

// ---- round summary ----
let clearInfo = null;
SCR.clear = {
  frame(dt) { fxStep(dt); },
  enter() {
    const heal = min(P.max - P.hp, 30), bonus = round(500 * roundN * D.score / 10) * 10;
    P.hp += heal; score += bonus;
    clearInfo = { heal: round(heal), bonus, kills: kills - roundStats.kills, combo: maxCombo, gain: score - roundStats.score, t: roundStats.t, sk: skRound, lvl: skAll() };
    fxs.tint = [1, 1, 1]; slowMo = 1; gameSpeed = 1;
    if (score > store.get('best', 0)) store.set('best', score);
    if (roundN > meta.cleared) { meta.cleared = roundN; saveMeta(); }      // rounds cleared unlock ships
    runSave(0, roundN + 1);
    if (typeof musicMode == 'function') musicMode('menu');
  },
  draw() {
    drawWorld(); dim(.8); mirOn();
    const c = clearInfo, y = round(H * .2);
    textS(T('clear'), W / 2, y, K.b, 1, 2);
    text(T('round') + ' ' + roundN + '  ' + sector.id, W / 2, y + 20, K[TYPE_COL[sector.type]], 1);
    const rows = [[T('kills'), c.kills], [T('maxCombo'), '×' + c.combo], [T('bonus'), '+' + c.bonus], [T('repaired'), '+' + c.heal + '%'], [T('score'), score, K.n]];
    // the maths of the round: how many rounds were taken, how many it could have been, and where that moved the level
    const k = c.sk, st = k && k.ok + k.bad;
    if (st) {
      const d = c.lvl - k.lvl, up = d > .004, dn = d < -.004;
      rows.push([T('acc'), round(100 * k.ok / st) + '%', K.b], [T('steps'), st + ' / ' + k.par, K.b],
        [T('mlvl'), (up ? '▲ ' : dn ? '▼ ' : '') + c.lvl.toFixed(1), up ? K.r : dn ? K.i : K.v]);
    }
    const rh = H - y < 190 ? 10 : 13;
    rows.forEach((r, i) => {
      if (scrT < .3 + i * .22) return;
      const ry = y + 40 + i * rh + (i > 4 ? 4 : 0);
      fit(84); text(r[0], W / 2 - 70, ry, K.u); text(r[1], W / 2 + 70, ry, r[2] || K.v, 2);
    });
    if (scrT > (st ? 2.1 : 1.5) && footBar(null, [T('next'), inp.enter || (inp.tap && scrT > 2)])) { if (typeof smDue == 'function' && smDue()) setScreen('smart'); else { roundN++; setScreen('choose'); } }
  },
};

let overInfo = null;
const NAME_MAX = 8;
// on-screen keyboard for a pilot's name (leaderboard entry, renaming a save); a physical keyboard types straight in.
// The keys stand on the foot of the screen, under the thumbs: the field, the letters, a row for erasing and the
// other alphabet, then the foot bar (the way back if there is one, OK). Returns 'go' on OK, 'back', or ''.
function nameKeys(o, back) {
  const cyr = { ru: 'АБВГДЕЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ0123456789-', uk: 'АБВГҐДЕЄЖЗИІЇЙКЛМНОПРСТУФХЦЧШЩЬЮЯ0123456789', be: 'АБВГДЕЁЖЗІЙКЛМНОПРСТУЎФХЦЧШЫЬЭЮЯ0123456789-' };
  const ru = !!cyr[LID] != !!o.alt, keys = ru ? cyr[LID] || cyr.ru : 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';      // o.alt: the other alphabet
  const cols = ru ? 11 : 9, kw = floor(UI.W / cols), kh = 16, rows = ceil(keys.length / cols), x0 = round((W - cols * kw) / 2);
  const by = uiFoot() - UI.G - UI.H, y0 = by - UI.G - rows * kh, fy = y0 - UI.GG - UI.H;
  panel(W / 2 - 42, fy, 84, UI.H, K['7'], K['2']);
  text(o.name + (floor(scrT * 3) % 2 && o.name.length < NAME_MAX ? '_' : ''), W / 2 - textW(o.name) / 2, fy + 5, K['7']);
  for (const ch of inp.chars) {
    if (ch == '\b') o.name = o.name.slice(0, -1);
    else { const u = ch.toUpperCase(); if ((glyph(u) || u == ' ') && o.name.length < NAME_MAX) o.name += u; }
  }
  for (let i = 0; i < keys.length; i++) {
    const kx = x0 + (i % cols) * kw, ky = y0 + floor(i / cols) * kh;
    if (tapped(kx, ky, kw, kh) && o.name.length < NAME_MAX) { o.name += keys[i]; sfx('tick'); }
    g.fillStyle = K[held(kx, ky, kw, kh) ? '4' : '2']; g.fillRect(kx + 1, ky + 1, kw - 2, kh - 2);
    text(keys[i], kx + kw / 2, ky + 5, K.v, 1);
  }
  const ux = uiX(), hw = (UI.W - UI.G) / 2;
  if (btn(ux, by, hw, '◄ DEL')) o.name = o.name.slice(0, -1);
  if (btn(ux + hw + UI.G, by, hw, ru ? 'ABC' : 'АБВ')) o.alt = !o.alt;
  return footBar(back ? [T('back'), inp.pause] : null, ['OK', inp.enter]);
}
function nameEntry() {
  const o = overInfo;
  textS(T('over'), W / 2, 8, K.i, 1, 2);
  text(T('score') + ' ' + score, W / 2, 28, K.o, 1);
  text(T('place') + ' ' + (o.rank + 1) + '  -  ' + T('yourName'), W / 2, 42, K.n, 1);
  if (nameKeys(o)) {
    o.name = o.name.trim() || T('pilot');
    store.set('name', o.name);
    o.hi = lbAdd(o.name, score, roundN, sector ? sector.type : 0);
    o.mode = 'done'; inp.typing = false; scrT = 1;
    sfx('select');
  }
}
// ---- renaming the pilot of the active save: opened from the hangar, never during a run ----
let renameInfo = null;
SCR.rename = {
  enter() { renameInfo = { name: ('' + store.get('name', '')).slice(0, NAME_MAX) }; inp.typing = true; },
  leave() { inp.typing = false; },
  draw() {
    const o = renameInfo;
    bgDraw(); dim(.7);
    textS(T('pilotName'), W / 2, 14, K.o, 1, 2);
    const r = nameKeys(o, true);
    if (r == 'go') {
      const n = o.name.trim();
      if (n) store.set('name', n); else store.del('name');      // no name: the card falls back to PILOT and its number
      sfx('select'); setScreen('hangar'); return;
    }
    if (r == 'back') setScreen('hangar');
  },
};
SCR.over = {
  frame(dt) { fxStep(dt); },
  enter() {
    const best = store.get('best', 0), rank = score > 0 ? lbRank(score) : LB_MAX;
    overInfo = { best: max(best, score), isNew: score > best && score > 0, rank, hi: -1, mode: rank < LB_MAX ? 'name' : 'done', name: ('' + store.get('name', T('pilot'))).slice(0, NAME_MAX) };
    if (overInfo.isNew) store.set('best', score);
    runDrop();                                // a lost run is not flown again
    inp.typing = overInfo.mode == 'name';
    fxs.tint = [1, 1, 1]; slowMo = 1; gameSpeed = 1;
    sfx('over');
  },
  draw() {
    drawWorld(); dim(.82);
    if (overInfo.mode != 'name') mirOn();      // the name keyboard keeps its alphabet in order
    if (overInfo.mode == 'name') { if (scrT > .6) nameEntry(); else textS(T('over'), W / 2, 8, K.i, 1, 2); return; }
    textS(T('over'), W / 2, 8, K.i, 1, 2);
    text(T('score') + ' ' + score + '   ' + T('round') + ' ' + roundN + (sector ? ' ' + sector.id : ''), W / 2, 28, K.o, 1);
    if (overInfo.isNew && floor(scrT * 4) % 2) text(T('newBest'), W / 2, 38, K.n, 1);
    drawBoard(50, overInfo.hi);
    if (scrT < .8) return;
    const r = footBar([T('menu'), inp.pause], [T('again'), inp.enter]);
    if (r) { clearWorld(); setScreen(r == 'go' ? 'hangar' : 'title'); }
  },
};

// test / debug hooks
Object.assign(window.NOID, {
  start(type = 0, lvl = 1, rnd0 = 1, bossId) { startRun(); roundN = rnd0; startRound({ ...CATALOG[type][(lvl - 1) * VARIANTS], boss: bossId === undefined ? BOSS_OF[type][0] : bossId }); },
  wave(name) {
    for (const s of solids) s.dead = true;
    for (const b of bodies) b.dead = true;
    foes = []; solids = []; bodies = []; stations = []; orbits = []; formations = []; eshots = []; looseParts = []; boss = null;
    waveState = 0; waveT = 0; reinfLeft = 0;
    ARCH[name][4]();
  },
  boss(id) { NOID.wave('inv'); for (const s of solids) s.dead = true; waveN = WAVES_PER_ROUND + 1; waveState = 3; spawnBoss(id); },
  eq(L, loot, hull) { NOID.wave('inv'); for (const s of solids) s.dead = true; waveN = WAVES_PER_ROUND + 1; waveState = 3; boss = bossEquation(loot, L, !hull); return eqStr(boss.core.eq); },
  eqFoe(L, loot) { const e = eqSpawn(1, loot, L, true); e.ey = 0; return eqStr(e.eq); },
  god(v = true) { godMode = v; },
  num(v = 12) { return mkNum(v, W / 2, fieldY(.3)).v; },
  clock(v = 5) { return mkClock(v, W / 2, fieldY(.3)).v; },
  hull(v = 12, n, seed) { const e = mkNum(v, W / 2, fieldY(.3)); mkHull(e, n, seed); return e; },
  shell(it, L) { const e = it == 'eq' ? eqSpawn(1, undefined, L) : numMake(it, W / 2, fieldY(.35)); e.ey = 0; return e; },      // a ring, an inequality or a capsule in its armour
  ship(n, seed, wc, hc, mh) { return shipText(shipGen(n, seed, wc, hc, mh)); },
  ring(ps = [3, 4], v = 1) { return mkRing(ps, v, W / 2, fieldY(.3)); },
  frac(v = 3, d = 4) { const e = mkFrac(v, d, W / 2, fieldY(.3)); return mgFrS(e.v, e.dn); },
  ineq(v = 24, lo = 5, hi = 9, ls = true, hs = true) { return mkIneq({ iq: { lo, hi, ls, hs }, v }, W / 2, fieldY(.3)); },
  press(i) { mathPress(i); },
  task(...its) { for (const e of foes) if (e.num) e.dead = true; numQueue = []; return numGroup(its, fieldY(.3), 1, true).map(e => e.sk && { ...e.sk }); },      // a watched task (or a linked group)
  sk(set) { if (set) { Object.assign(meta.sk, set); saveMeta(); } return { sk: meta.sk, round: skRound, plan: rplan, all: skAll(), tasks: waveTasks, queue: numQueue }; },
  nums() { return foes.filter(e => e.num && !e.dead).map(e => e.dn ? mgFrS(e.v, e.dn) : e.v); },
  link(...vs) { for (const e of foes) if (e.num) e.dead = true; numQueue = []; return numGroup(vs.map(v => v), fieldY(.3), 1, true).map(e => e.v); },
  give(id) { spawnDrop(P.x, padY() - 30, id); },
  skip() { for (const s of solids) if (s.req || foes.includes(s)) damage(s, 1e4, null); },
  hsaLocked: () => typeof hsaLocked != 'undefined' && hsaLocked ? { v: hsaLocked.v, x: round(hsaLocked.x), y: round(hsaLocked.y), hsa: hsaLocked.hsa } : null,
  bfsStage: (st = 3, sd = 42) => bfsSpawnStage(st, sd),
  bfsSynth: (st = 3, sd = 42) => bfsSynth(st, sd),
  impulse: () => bfsTriggerImpulse(),
  rescue: () => typeof bfsRescueStepDown == 'function' ? bfsRescueStepDown() : null,
  dd: () => typeof getDdState == 'function' ? { ...getDdState(), zone: ddZoneName(), next: ddNextFocus() } : null,
  setRole: r => typeof setDdRole == 'function' ? setDdRole(r) : null,
  switchSlice(opts = {}) {
    const role = opts.role || 'cadet';
    setDdRole(role);
    if (role == 'arcade') {
      setBfsCadetBarrel(false);
      if (opts.title) { clearWorld(); setScreen('title'); return { scr: 'title', role }; }
      NOID.start(0, 1, 1);
      return { scr: scrName, role: 'arcade' };
    }
    if (scrName != 'play' || P.dead) NOID.start(0, 1, 1);
    paused = false;
    for (const f of foes.slice()) if (!f.num) f.dead = true;
    formations = [];
    const stMap = { fill10: 1, track: 2, equalize: 3, roundup: 4, grow: 5, fold1: 6, bridge10: 7, rect: 6, drain0: 4, core: 8 };
    const st = stMap[opts.stage] || Math.max(1, Math.min(11, +opts.stage || 3));
    const sd = +(opts.seed || 42);
    return bfsSpawnStage(st, sd);
  },
  info() {
    const dds = typeof getDdState == 'function' ? getDdState() : null;
    return {
      scr: scrName,
      branch: 'dev',
      score, roundN, waveN, waveState,
      foes: foes.length, solids: solids.length, balls: balls.length, shots: shots.length, eshots: eshots.length,
      hp: round(P.hp), ptc: ptc.length, boss: boss ? round(boss.hp) : null, sector: sector && sector.id,
      nums: foes.filter(e => e.num && !e.dead).map(e => ({ v: e.v, goal: e.hsa && e.hsa.goal, target: e.hsa && e.hsa.target, form: e.hsa && e.hsa.form, rows: e.hsa && e.hsa.rows, cols: e.hsa && e.hsa.cols, bridge: !!e.bridgeId, equalize: !!e.equalId })),
      locked: typeof hsaLocked != 'undefined' && hsaLocked ? { v: hsaLocked.v, goal: hsaLocked.hsa && hsaLocked.hsa.goal, target: hsaLocked.hsa && hsaLocked.hsa.target, tape: typeof hsaTapeText == 'function' ? hsaTapeText(hsaLocked.hsa, true) : '' } : null,
      bfs: typeof getBfsState == 'function' ? getBfsState() : null,
      dd: dds ? { role: dds.role, I: dds.I, We: dds.We, tide: dds.tide, stars: dds.stars, overPips: dds.overPips, overT: +dds.overT.toFixed(1), zone: ddZoneName() } : null,
    };
  },
});

{
  const qp = typeof location != 'undefined' ? new URLSearchParams(location.search) : null;
  if (qp) {
    const role = qp.get('role');
    if (role == 'cadet' || role == 'arcade') setDdRole(role);
    if (qp.get('autostart') == '1') {
      const bootAll = () => {
        if (typeof __have == 'function' && __have() < 2) { setTimeout(bootAll, 40); return; }
        NOID.switchSlice({
          role: role || 'cadet',
          stage: qp.get('stage') || '3',
          seed: +(qp.get('seed') || 42),
          title: qp.get('title') == '1',
        });
      };
      setTimeout(bootAll, 60);
    }
  }
}
