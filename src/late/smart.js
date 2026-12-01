// ---------- the smart round: a calm puzzle on a limited number of shots ----------
// After every other boss (rounds 1, 3, 5...) the sky goes quiet: nobody shoots, nothing is timed, the magazines
// do not matter. A linked group of numbers hangs there and has to be zeroed with a handful of rounds: the budget is
// the shortest possible answer (found by search with the guns on board, mgSolve) plus SM_SLACK. Out of rounds is
// not a loss: the same puzzle starts over as often as the player likes, or it can be skipped for nothing. Solving
// it pays coins and score, more for every round left over, and the numbers count towards new guns. Nothing is paid
// per number along the way, so starting over cannot be farmed.
const SM_SLACK = 2;
const SM_COINS = [3, 6, 10];       // by stars: solved, one round left over, two left over (the shortest answer)
let sm = null;
const smDue = () => roundN % 2 == 1;
// a puzzle whose shortest answer takes 3 to 9 rounds, needs more than plain subtraction and is shorter through the link
function smMake(lvl, ids = mgLoadout()) {
  let best = null;
  for (let t = 0; t < 30; t++) {
    const g = mgGroup(lvl * 1.3 + 1 + rnd(1.5), lvl >= 3 && chance(.5) ? 3 : 2, ids, mgClocksOn() && chance(.25));
    if (!g.par) continue;
    if (g.par >= 3 && g.par <= 9 && g.par < g.solo && g.path.some(id => mgDef(id).op != '-')) return g;
    if (!best || abs(g.par - 5) < abs(best.par - 5)) best = g;
  }
  return best;
}
function smOpen(g) {
  sm = { g, budget: g.par + SM_SLACK, tries: 0 };
  smReset();
}
function smReset() {
  for (const e of foes) e.dead = true;
  foes = []; solids = []; mshots = []; pops.length = 0;
  sm.hits = 0; sm.st = 0; sm.t = 0; sm.pay = null;
  const items = sm.g.items.map(it => it.c ? { c: it.c } : it);
  items.par = sm.g.par;
  for (const e of numGroup(items, fieldY(.3), 30, true)) e.cd = 1e9;      // they never fire here
  mguns = mgArm();
  for (const s of mguns) s.cap = s.ammo = 1;          // no magazines: the budget is the only limit
}
const smLeft = () => sm.budget - sm.hits - mshots.length;
function smPress(i) {
  const s = mguns[i];
  if (!sm || sm.st || !s || s.cd > 0) return;
  if (smLeft() <= 0) { sfx('tick', .6, .6); return; }
  s.cd = .2; s.kick = .15;
  mshots.push({ q: s.q, x: P.x, y: padY() - 8, vx: 0, vy: -330, life: 2.6, t: 0, tg: null });
  P.muz = .07; sfx('shot', 1.6 + MG.indexOf(s.q) * .08);
}
function smShot() { if (sm) sm.hits++; }               // a round has landed, taken or refused: it is spent (one that flew wide is not)
function smWin() {
  const left = max(0, sm.budget - sm.hits), stars = 1 + min(2, left), coins = SM_COINS[stars - 1], pts = 100 * roundN * stars;
  sm.st = 1; sm.t = 0; sm.pay = { stars, coins, pts };
  meta.coins += coins; score += pts;
  const got = mgZeroed(sm.g.items.length);
  saveMeta(); runTouch();
  sfx('clear'); flash(.25, [1, 1, .8]);
  for (const u of got) { popup(W / 2, fieldY(.2), T('newGun') + ' ' + mgLabel(u), K[u.c], 1); sfx('select'); }
}
function smDone() { roundN++; setScreen('choose'); }
SCR.smart = {
  enter(g) {
    clearWorld(); formations = []; banner = null;
    fxs.tint = [1, 1, 1]; slowMo = 1; gameSpeed = 1;
    P.x = W / 2; P.y = padLow(); P.beam = null;
    smOpen(g || smMake(skLvl('link') + 1));
    if (typeof musicMode == 'function') musicMode('menu');
  },
  leave() { clearWorld(); sm = null; },
  frame(dt) {
    paddleFrame(dt); fxStep(dt);
    if (inp.num) smPress(inp.num - 1);
  },
  update(dt) {
    runTimers(dt);
    for (let i = 0; i < foes.length; i++) if (!foes[i].dead) foeStep(foes[i], dt);
    paddleStep(dt);
    mathStep(dt);
    prune(foes); prune(solids);
    sm.t += dt;
    if (sm.st) return;
    if (!numsAlive()) smWin();
    else if (sm.hits >= sm.budget && !mshots.length) { sm.st = 2; sm.t = 0; sfx('bad', .8); }
  },
  draw() {
    drawWorld();
    const left = max(0, smLeft()), by = H - 26;
    g.fillStyle = K['0']; g.fillRect(0, 0, W, 11); g.fillRect(0, by, W, 26);
    g.fillStyle = K['3']; g.fillRect(0, 11, W, 1); g.fillRect(0, by, W, 1);
    text(T('smart'), W / 2, 2, K.o, 1);
    text(score, 3, 2, K.v); text(meta.coins + ' ¤', W - 3, 2, K.o, 2);
    // the budget: one pip per round, the spent ones dark
    const n = sm.budget, pw = min(7, floor((W - 110) / n)), px0 = round(W / 2 - n * pw / 2);
    text(T('shots') + ' ' + left, W / 2, 15, K[left > 1 ? 'v' : left ? 'n' : 'i'], 1);
    for (let i = 0; i < n; i++) { g.fillStyle = K[i < left ? (left > 1 ? 'b' : 'n') : '3']; g.fillRect(px0 + i * pw, 25, pw - 2, 4); }
    text(T('smGoal'), W / 2, by + 5, K.v, 1);
    text(T('smMore'), W / 2, by + 15, K.u, 1);
    drawMathHud(by);
    popsDraw();
    const bw = max(textW(T('skip')), textW(T('retry'))) + 10;
    if (!sm.st) {
      if (btn(UI.M, 14, bw, T('skip'), B_QUIET, { h: UI.HS })) return smDone();
      if (btn(W - UI.M - bw, 14, bw, T('retry'), B_PLAIN, { h: UI.HS, off: !sm.hits }) && sm.hits) { sm.tries++; smReset(); }
      return;
    }
    if (sm.t < .7) return;
    mathBtns = [];                                    // nothing under the panel may take a press
    const y = round(H * .3), pw2 = min(W - 16, 150), x = round((W - pw2) / 2);
    dim(.6, x, y, pw2, 92);
    panel(x, y, pw2, 92, sm.st == 1 ? K.b : K.i, K['1']);
    if (sm.st == 1) {
      const p = sm.pay;
      textS(T('smWin'), W / 2, y + 8, K.b, 1, 2);
      for (let i = 0; i < 3; i++) text('★', W / 2 - 16 + i * 16, y + 30, K[i < p.stars && sm.t > .9 + i * .25 ? 'n' : '3'], 1, 2);
      text('+' + p.coins + ' ¤   +' + p.pts, W / 2, y + 52, K.o, 1);
      if (btn(x + UI.M, y + 68, pw2 - 2 * UI.M, T('next'), B_MAIN, { hot: inp.enter })) smDone();
    } else {
      textS(T('smOut'), W / 2, y + 10, K.i, 1);
      text(T('smFree'), W / 2, y + 26, K.u, 1);
      if (btn(x + UI.M, y + 46, pw2 - 2 * UI.M, T('retry'), B_MAIN, { hot: inp.enter })) { sm.tries++; smReset(); }
      else if (btn(x + UI.M, y + 46 + UI.H + UI.G, pw2 - 2 * UI.M, T('skip'), B_QUIET)) smDone();
    }
  },
};
// test / debug hooks: open a smart round (optionally on given numbers, { c: hour } for a clock), read its state
Object.assign(window.NOID, {
  smart(items) {
    let p;
    if (items) { const vs = items.map(it => it.c || it), ms = items.map(it => it.c ? CLOCK_M : 0), path = mgSolve(vs, mgLoadout(), ms); p = { items, vs, ms, path, par: path.length }; }
    setScreen('smart', p);
    return NOID.smInfo();
  },
  smInfo() { return sm && { items: sm.g.items, path: sm.g.path, par: sm.g.par, budget: sm.budget, hits: sm.hits, left: smLeft(), st: sm.st, tries: sm.tries, pay: sm.pay, nums: NOID.nums() }; },
});
