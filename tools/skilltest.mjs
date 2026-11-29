// Scripted check of the skill model and the round's structure (src/game/skill.js): how an answer is scored, that
// the level of a kind follows it both ways and reaches the generators, that a round is a warm-up, a theme and a
// mix, and that a kind never met is introduced alone, as the theme of wave 2.
// Needs the readable build (npm run dev -> dist/dev.html): it reaches into game internals by name.
//   node tools/skilltest.mjs [dist/dev.html] [lang] [shots dir]
import path from 'node:path';
import { open } from './harness.mjs';
const lang = process.argv[3] || 'en', out = process.argv[4];
const t = await open(process.argv[2] || 'dist/dev.html', { w: 393, h: 852, dsf: 2, lang });
const ev = (f, ...a) => t.page.evaluate(f, ...a);
const fail = m => { console.error(m); process.exit(1); };
const shot = async name => { if (out) await t.page.screenshot({ path: path.join(out, name + '.png') }); };
await t.sleep(1000);

// ---- the model ----
const m = await ev(() => ({
  up: skStep(1), flat: skStep(SK_Q0), down: skStep(0),
  q: [skQ({ ok: 5, bad: 0, par: 5 }), skQ({ ok: 10, bad: 0, par: 5 }), skQ({ ok: 5, bad: 5, par: 5 }), skQ({ ok: 7, bad: 3, par: 5 })],
  fresh: JSON.stringify(meta.sk), plan: skPlan(),
}));
console.log('model', JSON.stringify(m));
if (m.up != .14 || m.flat != 0 || m.down != -.18) fail('skStep is off');
if (m.q[0] != 1 || m.q[1] != .5 || m.q[2] != .5 || Math.abs(m.q[3] - .5) > 1e-9) fail('skQ is off');
if (m.plan.theme != 'link' || !m.plan.fresh) fail('a new pilot should meet linked numbers first');

// ---- a new pilot's first round: wave 1 is plain numbers one by one, wave 2 brings the link ----
const w1 = await ev(() => {
  NOID.start(0, 1, 1); NOID.god();
  const kinds = [...foes.filter(e => e.num).map(e => [e]), ...numQueue].map(grp => grp.length > 1 ? 'link' : grp[0].sk ? grp[0].sk.k : typeof grp[0] == 'number' ? 'num' : 'other');
  return { kinds, plan: rplan, tasks: waveTasks };
});
console.log('wave 1', JSON.stringify(w1));
if (w1.kinds.some(k => k != 'num') || w1.tasks != w1.kinds.length) fail('the warm-up of a first round should be plain numbers');
const w2 = await ev(() => {
  for (const e of foes) e.dead = true; foes = []; solids = []; numQueue = [];
  nextWave();
  return { linked: foes.filter(e => e.num && e.lk).length, sub: banner.sub, par: foes.find(e => e.lk).sk.par };
});
console.log('wave 2', JSON.stringify(w2));
if (w2.linked < 2 || !w2.par) fail('the theme wave should open with its theme');
await t.sleep(900); await shot('wave-theme');

// ---- answers: the shortest way lifts the level, a clumsy one lowers it, a linked group is one task ----
const play = await ev(() => {
  const hit = (e, id) => numStruck(e, { q: mgDef(id), x: e.x, y: e.y });
  const one = () => foes.find(e => e.num && !e.dead);
  const best = e => { const ids = mgAboard(); return ids.map(id => [id, mgApply(e.v, mgDef(id))]).filter(p => p[1] !== null).sort((a, b) => mgPar(a[1], ids) - mgPar(b[1], ids))[0][0]; };
  const res = {};
  Object.assign(meta.sk, { num: { s: 2, n: 3 }, link: { s: 2, n: 3 } });
  let task = NOID.task(12)[0];
  res.par = task.par;
  for (let e = one(), i = 0; e && i < 20; e = one(), i++) hit(e, best(e));
  res.clean = meta.sk.num.s;
  NOID.task(7);
  for (let i = 0; i < 3; i++) hit(one(), 'd2');                       // 7 ÷ 2, three times over
  for (let e = one(), i = 0; e && i < 20; e = one(), i++) hit(e, 's1');
  res.clumsy = meta.sk.num.s;
  task = NOID.task(12, 18)[0];
  res.linkPar = task.par;
  for (const id of mgSolve([12, 18], mgAboard())) hit(one(), id);
  res.link = meta.sk.link; res.left = foes.filter(e => e.num && !e.dead).length;
  res.round = skRound;
  return res;
});
console.log('answers', JSON.stringify(play));
if (play.par != 5 || Math.abs(play.clean - 2.14) > 1e-9) fail('a perfect answer should add SK_UP');
if (!(play.clumsy < play.clean)) fail('a clumsy answer should take the level down');
if (play.left || play.link.n != 4 || Math.abs(play.link.s - 2.14) > 1e-9) fail('a linked group should count as one task, solved by its shortest way');
if (play.round.n != 3 || play.round.best != 2 || play.round.bad != 3) fail('the round tally is off: ' + JSON.stringify(play.round));

// ---- the level reaches the generators, and they stay solvable ----
const gen = await ev(() => {
  const ids = ['s1', 'neg', 'd2', 's2', 'a1', 'd3', 'm2'], mean = a => a.reduce((s, v) => s + Math.abs(v), 0) / a.length, res = { bad: 0 };
  for (const s of [0, 4, 10]) {
    const ns = [], cl = [];
    for (let i = 0; i < 200; i++) { const v = mgNumber(1 + s, ids); ns.push(v); if (mgPar(v, ids) < 1) res.bad++; const h = mgClock(1 + s, ids); cl.push(mgPar(h, ids, 12)); if (h < 1 || h > 11) res.bad++; }
    res['n' + s] = mean(ns); res['c' + s] = mean(cl);
  }
  return res;
});
console.log('generators', JSON.stringify(gen));
if (gen.bad || !(gen.n0 < gen.n4 && gen.n4 < gen.n10) || !(gen.c0 < gen.c10)) fail('the level should make the tasks bigger');

// ---- a seasoned pilot: one new kind at a time, as the theme; the kinds not met yet stay away ----
const vet = await ev(() => {
  meta.zeroed = 200; mathArm();
  for (const k of SK_KINDS) meta.sk[k] = { s: 5, n: 9 };
  meta.sk.iq.n = 0; meta.sk.ring.n = 0;
  const res = { themes: {}, stray: 0, theme: 0, waves: 0 };
  res.first = skPlan();
  for (let r = 0; r < 40; r++) {
    NOID.start(r % 3, 3, 3);
    res.plan = rplan;
    for (let w = 1; w <= 3; w++) {
      if (w > 1) { for (const e of foes) e.dead = true; foes = []; solids = []; nextWave(); }
      const its = [...foes.filter(e => e.num && !e.eq).map(e => e.sk ? e.sk.k : '?'), ...numQueue.flatMap(q => q.length > 1 ? ['link'] : [q[0].iq ? 'iq' : q[0].r ? 'ring' : q[0].c ? 'clock' : q[0].f ? 'frac' : 'num'])];
      if (its.includes('ring') || w == 1 && its.includes('iq')) res.stray++;
      if (w == 2) { res.waves++; if (its.includes('iq')) res.theme++; }
    }
  }
  meta.sk.iq.n = 2; meta.sk.ring.n = 2; meta.sk.frac.s = 0; skLast = '';
  for (let i = 0; i < 400; i++) { const p = skPlan(); res.themes[p.theme] = (res.themes[p.theme] | 0) + 1; if (p.fresh) res.stray++; }
  return res;
});
console.log('veteran', JSON.stringify(vet));
if (vet.first.theme != 'iq' || !vet.first.fresh || vet.stray || vet.theme != vet.waves) fail('a new kind should come alone, as the theme of wave 2');
if (!(vet.themes.frac > vet.themes.clock * 1.5)) fail('the weakest kind should be the theme most often');

// ---- screens: the sector choice names the theme, the summary shows the maths ----
await ev(() => { meta.sk.iq.n = 0; startRun(); });
await t.sleep(1500); await shot('choose-theme');
await ev(() => {
  NOID.start(0, 3, 3); NOID.god();
  const hit = (e, id) => numStruck(e, { q: mgDef(id), x: e.x, y: e.y });
  for (let n = 0; n < 4; n++) { NOID.task(24 + n * 6); const e = foes.find(e => e.num && !e.dead); if (n == 2) hit(e, 'd5'); for (let i = 0; i < 40 && !e.dead; i++) hit(e, i < 2 + n ? 's1' : mgAboard().map(id => [id, mgApply(e.v, mgDef(id))]).filter(p => p[1] !== null).sort((a, b) => mgPar(a[1]) - mgPar(b[1]))[0][0]); }
  setScreen('clear');
});
await t.sleep(3200); await shot('summary');
const sum = await ev(() => ({ scr: scrName, sk: clearInfo.sk, lvl: clearInfo.lvl }));
console.log('summary', JSON.stringify(sum));
if (sum.scr != 'clear' || sum.sk.n != 4) fail('the summary lost the tally');
await t.browser.close();
if (t.errors.length) fail([...new Set(t.errors)].join('\n'));
console.log('skill ok');
