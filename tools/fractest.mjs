// Scripted check of the fraction enemy: reduce, multiply the denominator away, finish the whole number.
// Needs the readable build (npm run dev -> dist/dev.html): it reaches into game internals by name.
import { open } from './harness.mjs';
const t = await open(process.argv[2] || 'dist/dev.html', { w: 393, h: 852, dsf: 2, lang: process.argv[3] || 'en' });
const ev = (f, ...a) => t.page.evaluate(f, ...a);
const fail = m => { console.error(m); process.exit(1); };
await t.sleep(1000);
const model = await ev(() => {
  const q = id => MG.find(g => g.id == id), f = (v, d, id) => mgFormula(v, q(id), 0, d).txt, all = MG.map(g => g.id);
  const gen = [];
  for (let l = 1; l < 12; l++) for (let i = 0; i < 40; i++) gen.push(mgFraction(l, ['s1', 'neg', 'd2', 'm2', 'm3', 'a1']));
  return {
    txt: [f(6, 8, 'd2'), f(3, 4, 'm2'), f(3, 2, 'm2'), f(3, 4, 'd3'), f(3, 4, 'm3'), f(3, 4, 's1'), f(7, 4, 's1'), f(3, 4, 'd2'), f(3, 4, 'neg'), f(-7, 4, 'a1'), f(8, 4, 's2'), f(6, 8, 'm2'), f(5, 6, 'm3'), f(6, 9, 'd2')],
    par: mgPar(6, ['s1', 'neg', 'd2', 'm2'], 0, 8), stuck: mgPar(3, ['s1', 'neg', 'd2'], 0, 4), third: mgPar(1, ['s1', 'neg', 'm2'], 0, 3), whole: mgPar(12, all), clock: mgPar(1, ['s5'], 12),
    none: mgFraction(5, ['s1', 'neg', 'd2']),
    bad: gen.filter(x => !x || x[1] < 2 || x[1] > 24 || !x[0] || x[0] % x[1] == 0 || mgPar(x[0], ['s1', 'neg', 'd2', 'm2', 'm3', 'a1'], 0, x[1]) < 0).length,
    dens: [...new Set(gen.map(x => x[1]))].sort((a, b) => a - b), raw: gen.filter(x => mgGcd(x[0], x[1]) > 1).length, n: gen.length,
  };
});
console.log('model', JSON.stringify(model));
const want = '6/8 = 3/4|3/4 × 2 = 3/2|3/2 × 2 = 3|3/4 ÷ 3 = 1/4|3/4 × 3 = 9/4|3/4 - 1|7/4 - 1 = 3/4|3/4 ÷ 2|3/4 × -1 = -3/4|-7/4 + 1 = -3/4|8/4 - 2 = 0|6/8 × 2 = 6/4|5/6 × 3 = 5/2|6/9 ÷ 2 = 3/9';
if (model.txt.join('|') != want) fail('fraction formulas broken:\n' + model.txt.join('|') + '\n' + want);
if (model.par != 4 || model.stuck != -1 || model.third != -1 || model.whole < 1 || model.clock != 5) fail('fraction par broken');
if (model.none !== null || model.bad || !model.raw || model.raw == model.n) fail('fraction generator broken');
await ev(() => { meta.zeroed = 60; meta.mg = ['d2', 'm2', 'm3', 'd3']; saveMeta(); NOID.god(); NOID.start(0, 1, 1); });
await t.sleep(2500);
const lone = (v, d) => ev((v, d) => { numQueue = []; for (const e of foes) e.dead = true; NOID.frac(v, d); const e = foes.find(e => e.num && !e.dead); e.ey = 0; e.cd = 99; P.x = e.x; }, v, d);
await lone(6, 8);
await t.sleep(300);
const guns = await ev(() => mguns.map(s => s.q.id));
console.log('guns', guns);
const state = () => ev(() => ({ v: NOID.nums(), pops: pops.map(p => p.txt) }));
const fire = id => ev(i => { const e = foes.find(e => e.num && !e.dead); if (e) P.x = e.x; for (const s of mguns) { s.ammo = s.cap; s.cd = 0; } NOID.press(i); }, guns.indexOf(id));
const press = async (id, ms = 1100) => { await fire(id); await t.sleep(ms); return state(); };
// Anton's walk: 6/8, ÷2, ×2, ×2, then 3 as an ordinary number: -1, ÷2, -1
const seen = [(await press('s1', 1400)).v.join()];
await fire('d2');
for (let k = 0; k < 100 && (await state()).v[0] == '6/8'; k++) await t.sleep(15);
await t.sleep(150);
await t.shot('frac-reduced');
await t.sleep(900);
seen.push((await state()).v.join());
for (const id of ['m2', 'm2', 's1', 'd2', 's1']) { const r = await press(id, 1400); seen.push(r.v.length ? r.v.join() : 'dead'); console.log(id, JSON.stringify(r)); }
if (seen.join(' ') != '6/8 3/4 3/2 3 2 1 dead') fail('6/8 should go 6/8 (minus refused), 3/4, 3/2, 3, 2, 1, 0 and got ' + seen.join(' '));
// a row of fractions next to plain numbers and a clock, for the picture
await ev(() => {
  numQueue = []; for (const e of foes) e.dead = true;
  const put = (e, k, fy) => { e.ey = 0; e.amp = 0; e.cx = W * k; e.cy = fieldY(fy); e.cd = 99; };
  [[6, 8], [3, 4], [-5, 12], [14, 9]].forEach(([v, d], i) => put(mkFrac(v, d, 0, 0), (i + .5) / 4, .24));
  [[45, 16], [120, 18], [330, 4]].forEach(([v, d], i) => put(mkFrac(v, d, 0, 0), (i + .6) / 3.2, .42));
  put(mkNum(7, 0, 0), .2, .58); put(mkClock(5, 0, 0), .5, .58); put(mkNum(48, 0, 0), .8, .58);
});
await t.sleep(500);
await fire('d2');
for (let k = 0; k < 100 && (await state()).v[0] == '6/8'; k++) await t.sleep(15);
await t.sleep(150);
await t.shot('frac-row');
await t.browser.close();
if (t.errors.length) fail([...new Set(t.errors)].join('\n'));
console.log('fractest ok');
