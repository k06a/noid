// ---------- screens: play, sector choice, round summary, game over ----------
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
  for (let i = 0; i < solids.length; i++) { const s = solids[i]; if (!s.body && !s.dead) s.T.draw(s); }
  if (boss) boss.draw();
  drawDrops(); drawShots(); drawEshots(); drawBeam(); drawBalls(); drawPaddle();
  fxDraw();
  drawFog();
  g.restore(); gg.restore();
}
function dim(a = .72) { g.globalAlpha = a; g.fillStyle = K['0']; g.fillRect(0, 0, W, H); g.globalAlpha = 1; }

SCR.play = {
  enter() { paused = false; slowMo = 1; if (typeof musicMode == 'function') musicMode(waveN > WAVES_PER_ROUND ? 'boss' : 'game'); },
  frame(dt) {
    if (!P.dead && (inp.pause || tapped(W - 20, 0, 20, 13) || (inp.blur && !paused))) { paused = inp.blur ? true : !paused; sfx('click'); }
    if (paused) { gameSpeed = 1; return; }
    gameSpeed = slowMo * (P.slow > 0 ? .5 : 1) * (D.flux ? 1 + sin(waveT * .9) * .07 * D.flux : 1);
    const tt = P.slow > 0 ? [.72, .9, 1.2] : [1, 1, 1];
    for (let i = 0; i < 3; i++) fxs.tint[i] += (tt[i] - fxs.tint[i]) * min(1, dt * 6);
    paddleFrame(dt);
    if (inp.act || inp.enter) launchAll();
    const gdt = dt * gameSpeed * (hitStop > 0 ? 0 : 1);
    fxStep(gdt);
    ballsFrame();
    beamFrame(gdt);
    windFx(dt);
  },
  update(dt) { if (!paused) worldStep(dt); },
  draw(dt) {
    drawWorld();
    drawHud();
    popsDraw();
    drawBanner(paused ? 0 : dt);
    if (!paused && !P.dead && balls.length && balls.every(b => b.stuck) && floor(timeNow * 2.5) % 2) textS(T(inp.touch ? 'launch' : 'launchKb'), W / 2, padY() - 24, K.o, 1);
    if (paused) {
      dim();
      textS(T('pause'), W / 2, H * .3, K.o, 1, 2);
      const bw = 96, x = (W - bw) / 2, y = round(H * .3) + 30;
      if (button(x, y, bw, 15, T('resume'), K.b, inp.enter)) paused = false;
      if (button(x, y + 20, bw, 15, T('sound') + ' ' + T(muted ? 'off' : 'on'), K.e)) setMute(!muted);
      if (button(x, y + 40, bw, 15, T('quit'), K.i)) { fxs.tint = [1, 1, 1]; setScreen('title'); }
      text(sector.id + '  ' + T(TYPE_KEY[sector.type]), W / 2, y + 66, K[TYPE_COL[sector.type]], 1);
      sector.mods.forEach(([mi, t], j) => text(modName(mi, t), W / 2, y + 77 + j * 9, K.u, 1));
    }
  },
};

// ---- pick 1 of 3 sectors ----
let offers = null, chosen = -1, chooseT = 0;
SCR.choose = {
  enter() { offers = offerSectors(roundN); chosen = -1; bgWarpT = .2; fxs.tint = [1, 1, 1]; if (typeof musicMode == 'function') musicMode('menu'); },
  draw() {
    bgDraw();
    textS(T('round') + ' ' + roundN, W / 2, 5, K.o, 1, 2);
    text(T('choose'), W / 2, 23, K.u, 1);
    const y0 = 34, ch = min(76, floor((H - y0 - 20) / 3) - 4), cw = min(W - 16, 196), x0 = round((W - cw) / 2);
    for (let i = 0; i < 3; i++) {
      const o = offers[i], y = y0 + i * (ch + 4), col = K[TYPE_COL[o.type]];
      const ap = clamp(scrT * 4 - i * .5, 0, 1), x = x0 + round((1 - smooth(ap)) * W);
      const sel = chosen == i;
      if (chosen >= 0 && !sel) g.globalAlpha = .35;
      panel(x, y, cw, ch, sel && floor(scrT * 20) % 2 ? K['7'] : col, K['1']);
      g.fillStyle = col; g.fillRect(x + 2, y + 2, cw - 4, 11);
      text(T(TYPE_KEY[o.type]), x + 5, y + 4, K['0']);
      text(o.id, x + cw - 5, y + 4, K['0'], 2);
      o.mods.forEach(([mi, t], j) => {
        const my = y + 17 + j * 10;
        text(MODS[mi][2 + LANG], x + 6, my, K.v);
        for (let k = 0; k < 5; k++) { g.fillStyle = k < t ? col : K['3']; g.fillRect(x + cw - 30 + k * 5, my + 1, 3, 5); }
      });
      if (ch > 60) text(T(['dA', 'dF', 'dX'][o.type]), x + 6, y + ch - 21, K['4']);
      const fy = y + ch - 11;
      text('☠'.repeat(ceil(o.lvl / 3)), x + 6, fy, K.i);
      text(T('bs' + o.boss), x + cw / 2 + 6, fy, K.t, 1);
      text('×' + (1 + o.lvl * .12).toFixed(2), x + cw - 6, fy, K.n, 2);
      g.globalAlpha = 1;
      if (chosen < 0 && ap >= 1 && (tapped(x, y, cw, ch) || inp.num == i + 1)) { chosen = i; chooseT = scrT; sfx('select'); flash(.25, [1, 1, 1]); }
    }
    spr('i_repair', x0 + 3, H - 9);
    bar(x0 + 9, H - 11, 50, 4, P.hp / P.max, K.b);
    text(score, x0 + cw, H - 12, K.v, 2);
    if (chosen >= 0 && scrT - chooseT > .5) startRound(offers[chosen]);
  },
};

// ---- round summary ----
let clearInfo = null;
SCR.clear = {
  enter() {
    const heal = min(P.max - P.hp, 30), bonus = round(500 * roundN * D.score / 10) * 10;
    P.hp += heal; score += bonus;
    clearInfo = { heal: round(heal), bonus, kills: kills - roundStats.kills, combo: maxCombo, gain: score - roundStats.score, t: roundStats.t };
    fxs.tint = [1, 1, 1]; slowMo = 1; gameSpeed = 1;
    if (score > store.get('best', 0)) store.set('best', score);
    if (typeof musicMode == 'function') musicMode('menu');
  },
  draw() {
    drawWorld(); dim(.8);
    const c = clearInfo, y = round(H * .2);
    textS(T('clear'), W / 2, y, K.b, 1, 2);
    text(T('round') + ' ' + roundN + '  ' + sector.id, W / 2, y + 20, K[TYPE_COL[sector.type]], 1);
    const rows = [[T('kills'), c.kills], [T('maxCombo'), '×' + c.combo], [T('bonus'), '+' + c.bonus], [T('repaired'), '+' + c.heal + '%'], [T('score'), score]];
    rows.forEach((r, i) => {
      if (scrT < .3 + i * .22) return;
      const ry = y + 40 + i * 13;
      text(r[0], W / 2 - 60, ry, K.u); text(r[1], W / 2 + 60, ry, i == 4 ? K.n : K.v, 2);
    });
    if (scrT > 1.5 && button((W - 96) / 2, y + 116, 96, 16, T('next'), K.b, inp.enter || (inp.tap && scrT > 2))) { roundN++; setScreen('choose'); }
  },
};

let overInfo = null;
SCR.over = {
  enter() {
    const best = store.get('best', 0);
    overInfo = { best: max(best, score), isNew: score > best && score > 0 };
    if (overInfo.isNew) store.set('best', score);
    fxs.tint = [1, 1, 1]; slowMo = 1; gameSpeed = 1;
    sfx('over');
  },
  draw() {
    drawWorld(); dim(.78);
    const y = round(H * .22);
    textS(T('over'), W / 2, y, K.i, 1, 2);
    text(T('score'), W / 2, y + 28, K.u, 1);
    textS(score, W / 2, y + 38, K.o, 1, 2);
    if (overInfo.isNew) { if (floor(scrT * 4) % 2) text(T('newBest'), W / 2, y + 58, K.n, 1); }
    else text(T('best') + ' ' + overInfo.best, W / 2, y + 58, K.t, 1);
    text(T('reached') + ': ' + T('round') + ' ' + roundN + (sector ? '  ' + sector.id : ''), W / 2, y + 72, K['6'], 1);
    if (scrT < .8) return;
    if (button((W - 100) / 2, y + 92, 100, 16, T('again'), K.b, inp.enter)) startRun();
    else if (button((W - 100) / 2, y + 113, 100, 16, T('menu'), K.e)) { clearWorld(); setScreen('title'); }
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
  god(v = true) { godMode = v; },
  give(id) { spawnDrop(P.x, padY() - 30, id); },
  skip() { for (const s of solids) if (s.req || foes.includes(s)) damage(s, 1e4, null); },
  info() { return { scr: scrName, score, roundN, waveN, waveState, foes: foes.length, solids: solids.length, balls: balls.length, shots: shots.length, eshots: eshots.length, hp: round(P.hp), ptc: ptc.length, boss: boss ? round(boss.hp) : null, sector: sector && sector.id }; },
});
