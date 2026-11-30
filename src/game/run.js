// ---------- the run in flight, kept through a reload ----------
// A run used to live in memory only, so anything that reloads the page (UPDATE NOW above all, but also a tab the
// phone threw away) ended it. Now the profile carries a checkpoint of the run beside its other keys ('run', one per
// save slot), and the title flies on from it.
//
// What is kept is the state at a quiet point, never the swarm on screen:
//   st 0  between rounds: the sector choice of round `rn`
//   st 1  the start of wave `wn` of round `rn` (wn > WAVES_PER_ROUND is the boss)
// A reload in the middle of a wave flies that wave again from its start. Score and kills go back to the start of the
// wave (nothing is counted twice); the hull, the spare lives and the rescues go on as they were at the moment the
// page went away (a reload is not a repair).
//
// The checkpoint is written by one build and read by the next, so it is read the way an old save is: every field is
// checked or has a default, `v` says which layout it is (RUN_UP moves an older one up, a newer one than this build
// knows is left alone), and when the wave cannot be rebuilt the run falls back to the sector choice of its round.
const RUN_V = 1;
const RUN_UP = [];                 // RUN_UP[v](c): turns a checkpoint of layout v into layout v + 1
let runCk = null;                  // the checkpoint of the run being flown, as it is in storage

// timed boosts and their multipliers, each with the most it may be: they come back as they were when the wave began
const RUN_TM = { wide: 40, wk: 2.3, magnet: 16, slow: 7, x2: 40, smul: 8, bmul: 10, bmulT: 30, rmul: 8, rmulT: 30, droneT: 45, pow: 24, ghost: 15, reload: 24, heavy: 30, emp: 12 };
const runP = () => ({ tm: Object.fromEntries(Object.keys(RUN_TM).map(k => [k, P[k]])), hp: P.hp, max: P.max, shield: P.shield, barrels: P.barrels, saves: P.saves, perk: { ...P.perk }, wpn: P.wpn && { id: P.wpn.id, lvl: P.wpn.lvl, ammo: P.wpn.ammo, max: P.wpn.max }, st: { ...P.st } });
function runSave(st, rn = roundN) {
  runCk = { v: RUN_V, ver: VERSION, st, rn, wn: st ? waveN : 0, score, kills, runT, mc: maxCombo, dm: dropMeter, da: dropAt, P: runP() };
  if (st) Object.assign(runCk, { sec: sector, ua: usedArch.slice(), rs: { ...roundStats }, sk: skRound && { ...skRound } });
  store.set('run', runCk);
}
function runDrop() { runCk = null; store.del('run'); }
function runEnd() { if (runCk) runDrop(); }      // the run in memory is over (lost, or left for the title)
// the page is going away (or only hiding: a hidden tab may never come back). go: fly on by itself after the reload
function runTouch(go) {
  if (!runCk) return false;
  if (!runCk.st) runSave(0, runCk.rn);                                          // nothing is being fought: what the run has now is what it has
  else if (!P.dead && P.hp > 0) Object.assign(runCk.P, { hp: P.hp, saves: P.saves }).perk.revive = P.perk.revive;
  if (go) runCk.go = 1;
  store.set('run', runCk);
  return true;
}
// what the title shows on a save: is a run waiting there, and where
function runPeek(s) {
  let c = store.get('run', null, s);
  if (!c || typeof c != 'object' || !(c.v >= 1) || c.v > RUN_V || !(c.rn >= 1) || !c.P) return null;
  while (c.v < RUN_V) { const up = RUN_UP[c.v]; if (!up) return null; c = up(c) || c; c.v++; }
  return c;
}
const runNum = (v, d, lo, hi) => { v = +v; return v == v ? clamp(v, lo, hi) : d; };
function runPlayer(q) {
  resetPlayer();
  const pk = q.perk && typeof q.perk == 'object' ? q.perk : {}, st = q.st && typeof q.st == 'object' ? q.st : {};
  for (const k in P.perk) P.perk[k] = runNum(pk[k], P.perk[k], 0, 1e6);         // perks this build knows, at the values the run had
  for (const k in P.st) P.st[k] = runNum(st[k], P.st[k], 0, 1e6);
  P.max = runNum(q.max, P.max, 1, 1e6); P.hp = runNum(q.hp, P.max, 1, P.max);
  P.shield = runNum(q.shield, 0, 0, 3) | 0; P.barrels = runNum(q.barrels, P.barrels, 1, MAX_PERM_BARRELS) | 0; P.saves = runNum(q.saves, 0, 0, 1e3) | 0;
  const tm = q.tm && typeof q.tm == 'object' ? q.tm : {};                        // a checkpoint from before v0.45 has none: nothing is running
  for (const k in RUN_TM) P[k] = runNum(tm[k], P[k], k == 'wk' || k.endsWith('mul') ? 1 : 0, RUN_TM[k]);
  const w = q.wpn;
  if (w && WPN[w.id] && w.ammo > 0) P.wpn = { id: w.id, lvl: runNum(w.lvl, 1, 1, 3) | 0, ammo: +w.ammo, max: max(+w.ammo, +w.max || 0) };
}
// the sector as this build can fly it, or null
function runSector(o) {
  if (!o || typeof o != 'object' || !CATALOG[o.type] || !Array.isArray(o.mods)) return null;
  const mods = o.mods.filter(m => Array.isArray(m) && MODS[m[0]] && m[1] >= 1);
  const plan = o.plan && SK_THEMES.includes(o.plan.theme) ? { theme: o.plan.theme, fresh: !!o.plan.fresh } : skPlan();
  return { id: '' + (o.id || '?'), type: o.type, lvl: runNum(o.lvl, 1, 1, LEVELS) | 0, mods, plan, req: (Array.isArray(o.req) ? o.req : []).filter(id => mgDef(id)), boss: o.boss >= 0 && o.boss <= 5 ? o.boss | 0 : BOSS_OF[o.type][0] };
}
// fly on from the checkpoint of the active save; false when there is none that this build can read
function runResume() {
  const c = runPeek();
  if (!c) return false;
  try {
    score = runNum(c.score, 0, 0, 1e12) | 0; kills = runNum(c.kills, 0, 0, 1e9) | 0; runT = runNum(c.runT, 0, 0, 1e9);
    combo = 0; maxCombo = runNum(c.mc, 0, 0, 1e6) | 0; roundN = runNum(c.rn, 1, 1, 1e4) | 0;
    clearWorld(); formations = []; banner = null;
    runPlayer(c.P);
    D = baseD(); dropMeter = runNum(c.dm, .35, 0, 10); dropAt = runNum(c.da, 0, 0, 1e9); mgReq = [];
    if (roundN - 1 > meta.cleared) { meta.cleared = roundN - 1; saveMeta(); }      // the rounds behind this one are cleared, whatever screen the reload cut off
    if (score > store.get('best', 0) && c.st == 0) store.set('best', score);
    const sec = c.st ? runSector(c.sec) : null;
    let done = false;
    if (sec) try {
      const rs = c.rs || {}, sk = c.sk || {}, tally = skTally();
      sector = sec; D = makeD(sec); mgReq = sec.req;
      rplan = sec.plan; skLast = rplan.theme;
      for (const k in tally) tally[k] = runNum(sk[k], tally[k], 0, 1e9);
      skRound = tally;
      usedArch = (Array.isArray(c.ua) ? c.ua : []).filter(k => ARCH[k]);
      roundStats = { score: runNum(rs.score, score, 0, score), kills: runNum(rs.kills, kills, 0, kills), t: runNum(rs.t, 0, 0, 1e9), combo: 0 };
      bgNebula(sec.type * 1000 + sec.lvl * 37 + roundN * 7 + 3);
      waveN = clamp(c.wn | 0, 1, WAVES_PER_ROUND + 1) - 1;
      setScreen('play');
      mathArm();
      nextWave();                                  // builds the wave again and writes the checkpoint anew
      serveBall();
      paused = true;                               // nobody is thrown into a fight: the run waits on its pause screen
      done = true;
    } catch (e) { console.error(e); clearWorld(); formations = []; banner = null; }
    if (!done) setScreen('choose');                // between rounds, or a wave this build cannot rebuild: the round starts from its sector choice
    return true;
  } catch (e) { console.error(e); runDrop(); return false; }
}
addEventListener('pagehide', () => runTouch());
document.addEventListener('visibilitychange', () => { if (document.hidden) runTouch(); });
// test / debug hooks
Object.assign(window.NOID, { run: () => runCk, runResume, runTouch });
