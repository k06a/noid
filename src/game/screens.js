// ---------- screens: play, sector choice, round summary, game over ----------
const FP3D_ENTRY = false;      // the 3D cockpit is parked: set to true to bring back its button in the top strip and the V key
let paused = false, slowMo = 1, shotTick = 0;

function worldStep(dt) {
  runTimers(dt);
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
  drawDrops(); drawShots(); drawMath(); drawEshots(); drawBeam(); drawBalls(); drawPaddle();
  fxDraw();
  drawFog();
  g.restore(); gg.restore();
}
function dim(a = .72) { g.globalAlpha = a; g.fillStyle = K['0']; g.fillRect(0, 0, W, H); g.globalAlpha = 1; }

SCR.play = {
  enter() { paused = scrName == 'play' && notesArg && notesArg.back == 'play' ? true : false; notesArg = null; slowMo = 1; if (typeof musicMode == 'function') musicMode(waveN > WAVES_PER_ROUND ? 'boss' : 'game'); },
  frame(dt) {
    if (pzUp()) { gameSpeed = 1; pzFrame(dt); return; }
    if (!P.dead && (inp.pause || tapped(W - 20, 0, 20, 13, RTL) || (inp.blur && !paused))) { paused = inp.blur ? true : !paused; sfx('click'); }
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
    mirOn(); drawHud(); mirOff();
    popsDraw();
    drawBanner(paused ? 0 : dt);
    if (!paused && !P.dead && balls.length && balls.every(b => b.stuck) && floor(timeNow * 2.5) % 2) textS(T(inp.touch ? 'launch' : 'launchKb'), W / 2, padY() - 24, K.o, 1);
    if (paused) {
      dim();
      mirOn();
      textS(T('pause'), W / 2, H * .3, K.o, 1, 2);
      const bw = 96, x = (W - bw) / 2, y = round(H * .3) + 30;
      if (button(x, y, bw, 15, T('resume'), K.b, inp.enter)) paused = false;
      if (button(x, y + 20, bw, 15, T('sound') + ' ' + T(muted ? 'off' : 'on'), K.e)) setMute(!muted);
      if (button(x, y + 40, bw, 15, langOf(LID).name, K.n)) langOpen();      // the language can change in the middle of a run
      if (button(x, y + 60, bw, 15, T('quit'), K.i)) { fxs.tint = [1, 1, 1]; setScreen('title'); }
      const uy = update ? 40 : 20;
      if (update && button(x, y + 80, bw, 15, T('update') + ' ' + update.version, K.n)) { showNotes(true, 'play'); return; }
      text(sector.id + '  ' + T(TYPE_KEY[sector.type]), W / 2, y + 66 + uy, K[TYPE_COL[sector.type]], 1);
      sector.mods.forEach(([mi, t], j) => text(modName(mi, t), W / 2, y + 77 + uy + j * 9, K.u, 1));
      mirOff();
    }
    if (pzUp()) pzDraw();
  },
};

// ---- pick 1 of 3 sectors ----
let offers = null, chosen = -1, chooseT = 0;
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
  if (ch > 60) { fit(cw - 12); text(T(['dA', 'dF', 'dX'][o.type]), x + 6, y + ch - 21, K['4']); }
  const fy = y + ch - 11;
  text('☠'.repeat(ceil(o.lvl / 3)), x + 6, fy, K.i);
  text(T('bs' + o.boss), x + cw / 2 + 6, fy, K.t, 1);
  text('×' + (1 + o.lvl * .12).toFixed(2), x + cw - 6, fy, K.n, 2);
}
SCR.choose = {
  enter() { offers = offerSectors(roundN); chosen = -1; bgWarpT = .2; fxs.tint = [1, 1, 1]; if (typeof musicMode == 'function') musicMode('menu'); },
  mir: 1,
  draw() {
    bgDraw();
    textS(T('round') + ' ' + roundN, W / 2, 5, K.o, 1, 2);
    text(T('choose'), W / 2, 23, K.u, 1);
    if (chosen < 0 && button(4, 4, 34, 13, T('menu'), K.e, inp.pause)) { clearWorld(); setScreen('title'); return; }
    const land = W > H, y0 = 34, gap = 5;                     // landscape: the three cards stand side by side
    const cw = land ? min(190, floor((W - 16 - gap * 2) / 3)) : min(W - 16, 196);
    const ch = land ? min(176, H - y0 - 22) : min(76, floor((H - y0 - 20) / 3) - 4);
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
    spr('i_repair', x0 + 3, H - 9);
    bar(x0 + 9, H - 11, 50, 4, P.hp / P.max, K.b);
    text(score, x0 + bw, H - 12, K.v, 2);
    if (chosen >= 0 && scrT - chooseT > .5) startRound(offers[chosen]);
  },
};

// ---- round summary ----
let clearInfo = null;
SCR.clear = {
  frame(dt) { fxStep(dt); },
  enter() {
    const heal = min(P.max - P.hp, 30), bonus = round(500 * roundN * D.score / 10) * 10;
    P.hp += heal; score += bonus;
    clearInfo = { heal: round(heal), bonus, kills: kills - roundStats.kills, combo: maxCombo, gain: score - roundStats.score, t: roundStats.t };
    fxs.tint = [1, 1, 1]; slowMo = 1; gameSpeed = 1;
    if (score > store.get('best', 0)) store.set('best', score);
    if (roundN > meta.cleared) { meta.cleared = roundN; saveMeta(); }      // rounds cleared unlock ships
    if (typeof musicMode == 'function') musicMode('menu');
  },
  draw() {
    drawWorld(); dim(.8); mirOn();
    const c = clearInfo, y = round(H * .2);
    textS(T('clear'), W / 2, y, K.b, 1, 2);
    text(T('round') + ' ' + roundN + '  ' + sector.id, W / 2, y + 20, K[TYPE_COL[sector.type]], 1);
    const rows = [[T('kills'), c.kills], [T('maxCombo'), '×' + c.combo], [T('bonus'), '+' + c.bonus], [T('repaired'), '+' + c.heal + '%'], [T('score'), score]];
    rows.forEach((r, i) => {
      if (scrT < .3 + i * .22) return;
      const ry = y + 40 + i * 13;
      text(r[0], W / 2 - 60, ry, K.u); text(r[1], W / 2 + 60, ry, i == 4 ? K.n : K.v, 2);
    });
    if (scrT > 1.5 && button((W - 96) / 2, y + 116, 96, 16, T('next'), K.b, inp.enter || (inp.tap && scrT > 2))) { if (typeof smDue == 'function' && smDue()) setScreen('smart'); else { roundN++; setScreen('choose'); } }
  },
};

let overInfo = null;
const NAME_MAX = 8;
// on-screen keyboard for a pilot's name (leaderboard entry, renaming a save); a physical keyboard types straight in.
// Draws the field at fy and the keys from y0; returns true when OK is pressed.
function nameKeys(o, fy, y0) {
  const cyr = { ru: 'АБВГДЕЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ0123456789-', uk: 'АБВГҐДЕЄЖЗИІЇЙКЛМНОПРСТУФХЦЧШЩЬЮЯ0123456789', be: 'АБВГДЕЁЖЗІЙКЛМНОПРСТУЎФХЦЧШЫЬЭЮЯ0123456789-' };
  const ru = !!cyr[LID] != !!o.alt, keys = ru ? cyr[LID] || cyr.ru : 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';      // o.alt: the other alphabet
  const cols = ru ? 11 : 9, kw = 15, kh = 14, rows = ceil(keys.length / cols), x0 = round((W - cols * kw) / 2);
  panel(W / 2 - 42, fy, 84, 17, K.b, K['1']);
  text(o.name + (floor(scrT * 3) % 2 && o.name.length < NAME_MAX ? '_' : ''), W / 2 - textW(o.name) / 2, fy + 5, K['7']);
  for (const ch of inp.chars) {
    if (ch == '\b') o.name = o.name.slice(0, -1);
    else { const u = ch.toUpperCase(); if ((glyph(u) || u == ' ') && o.name.length < NAME_MAX) o.name += u; }
  }
  for (let i = 0; i < keys.length; i++) {
    const kx = x0 + (i % cols) * kw, ky = y0 + floor(i / cols) * kh;
    if (tapped(kx, ky, kw, kh) && o.name.length < NAME_MAX) { o.name += keys[i]; sfx('tick'); }
    g.fillStyle = K['2']; g.fillRect(kx + 1, ky + 1, kw - 2, kh - 2);
    text(keys[i], kx + kw / 2, ky + 4, K.v, 1);
  }
  const by = y0 + rows * kh + 6;
  o.by = by; o.x0 = x0; o.kw = cols * kw;
  if (button(x0, by, 44, 16, '◄ DEL', K.i)) o.name = o.name.slice(0, -1);
  if (button(x0 + 46, by, cols * kw - 108, 16, ru ? 'ABC' : 'АБВ', K.e)) o.alt = !o.alt;
  return button(x0 + cols * kw - 60, by, 60, 16, 'OK', K.b, inp.enter);
}
function nameEntry() {
  const o = overInfo;
  textS(T('over'), W / 2, 8, K.i, 1, 2);
  text(T('score') + ' ' + score, W / 2, 28, K.o, 1);
  text(T('place') + ' ' + (o.rank + 1) + '  -  ' + T('yourName'), W / 2, 42, K.n, 1);
  if (nameKeys(o, 54, 80)) {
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
    if (nameKeys(o, 44, 72)) {
      const n = o.name.trim();
      if (n) store.set('name', n); else store.del('name');      // no name: the card falls back to PILOT and its number
      sfx('select'); setScreen('hangar'); return;
    }
    if (button(o.x0, o.by + 20, o.kw, 15, T('back'), K.e, inp.pause)) setScreen('hangar');
  },
};
SCR.over = {
  frame(dt) { fxStep(dt); },
  enter() {
    const best = store.get('best', 0), rank = score > 0 ? lbRank(score) : LB_MAX;
    overInfo = { best: max(best, score), isNew: score > best && score > 0, rank, hi: -1, mode: rank < LB_MAX ? 'name' : 'done', name: ('' + store.get('name', T('pilot'))).slice(0, NAME_MAX) };
    if (overInfo.isNew) store.set('best', score);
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
    text(VERSION, W / 2, H - 10, K['4'], 1);
    if (scrT < .8) return;
    const by = 50 + 13 + LB_MAX * 11 + 6, bw = min(84, (W - 20) / 2);
    if (button(W / 2 - bw - 3, by, bw, 16, T('again'), K.b, inp.enter)) { clearWorld(); setScreen('hangar'); }
    else if (button(W / 2 + 3, by, bw, 16, T('menu'), K.e)) { clearWorld(); setScreen('title'); }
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
  eq(L, loot) { NOID.wave('inv'); for (const s of solids) s.dead = true; waveN = WAVES_PER_ROUND + 1; waveState = 3; boss = bossEquation(loot, L); return eqStr(boss.core.eq); },
  eqFoe(L, loot) { const e = eqSpawn(1, loot, L); e.ey = 0; return eqStr(e.eq); },
  god(v = true) { godMode = v; },
  num(v = 12) { return mkNum(v, W / 2, fieldY(.3)).v; },
  clock(v = 5) { return mkClock(v, W / 2, fieldY(.3)).v; },
  ring(ps = [3, 4], v = 1) { return mkRing(ps, v, W / 2, fieldY(.3)); },
  frac(v = 3, d = 4) { const e = mkFrac(v, d, W / 2, fieldY(.3)); return mgFrS(e.v, e.dn); },
  ineq(v = 24, lo = 5, hi = 9, ls = true, hs = true) { return mkIneq({ iq: { lo, hi, ls, hs }, v }, W / 2, fieldY(.3)); },
  press(i) { mathPress(i); },
  nums() { return foes.filter(e => e.num && !e.dead).map(e => e.dn ? mgFrS(e.v, e.dn) : e.v); },
  link(...vs) { for (const e of foes) if (e.num) e.dead = true; numQueue = []; return numGroup(vs.map(v => v), fieldY(.3), 1).map(e => e.v); },
  give(id) { spawnDrop(P.x, padY() - 30, id); },
  skip() { for (const s of solids) if (s.req || foes.includes(s)) damage(s, 1e4, null); },
  info() { return { scr: scrName, score, roundN, waveN, waveState, foes: foes.length, solids: solids.length, balls: balls.length, shots: shots.length, eshots: eshots.length, hp: round(P.hp), ptc: ptc.length, boss: boss ? round(boss.hp) : null, sector: sector && sector.id }; },
});
