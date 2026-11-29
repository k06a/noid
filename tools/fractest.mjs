// Scripted check of the fraction enemy: reduce, multiply the denominator away, finish the whole number.
// Needs the readable build (npm run dev -> dist/dev.html): it reaches into game internals by name.
import { open } from './harness.mjs';
const t = await open(process.argv[2] || 'dist/dev.html', { w: 393, h: 852, dsf: 2, lang: process.argv[3] || 'en' });
const ev = (f, ...a) => t.page.evaluate(f, ...a);
const fail = m => { console.error(m); process.exit(1); };
await t.sleep(1000);
const model = await ev(() => {
  const q = id => MG.find(g => g.id == id), f = (v, d, id) => mgFormula(v, q(id), 0, d).txt, all = MG.map(g => g.id), L = ['s1', 'neg', 'd2', 'm2', 'm3', 'a1'];
  const gen = [];
  for (let l = 1; l < 12; l++) for (let i = 0; i < 40; i++) gen.push(mgFraction(l, L));
  return {
    txt: [f(3, 4, 'm2'), f(3, 2, 'm2'), f(3, 4, 'd3'), f(3, 4, 'm3'), f(3, 4, 's1'), f(7, 4, 's1'), f(3, 4, 'd2'), f(3, 4, 'neg'), f(-7, 4, 'a1'), f(9, 2, 's2'), f(5, 6, 'm3'), f(5, 6, 'm2'), f(2, 9, 'd2'), f(1, 2, 'm2')],
    mid: mgFormula(3, q('m2'), 0, 4).mid, nomid: mgFormula(3, q('m3'), 0, 4).mid === undefined,
    par: mgPar(3, ['s1', 'neg', 'd2', 'm2'], 0, 4), stuck: mgPar(3, ['s1', 'neg', 'd2'], 0, 4), third: mgPar(1, ['s1', 'neg', 'm2'], 0, 3), whole: mgPar(12, all), clock: mgPar(1, ['s5'], 12),
    none: mgFraction(5, ['s1', 'neg', 'd2']),
    bad: gen.filter(x => !x || x[1] < 2 || x[1] > 18 || !x[0] || mgGcd(x[0], x[1]) > 1 || mgPar(x[0], L, 0, x[1]) < 0).length,
    dens: [...new Set(gen.map(x => x[1]))].sort((a, b) => a - b), n: gen.length,
  };
});
console.log('model', JSON.stringify(model));
const want = '3/4 × 2 = 6/4 = 3/2|3/2 × 2 = 6/2 = 3|3/4 ÷ 3 = 1/4|3/4 × 3 = 9/4|3/4 - 1|7/4 - 4/4 = 3/4|3/4 ÷ 2|3/4 × -1 = -3/4|-7/4 + 4/4 = -3/4|9/2 - 4/2 = 5/2|5/6 × 3 = 15/6 = 5/2|5/6 × 2 = 10/6 = 5/3|2/9 ÷ 2 = 1/9|1/2 × 2 = 2/2 = 1';
if (model.txt.join('|') != want) fail('fraction formulas broken:\n' + model.txt.join('|') + '\n' + want);
if (model.par != 4 || model.stuck != -1 || model.third != -1 || model.whole < 1 || model.clock != 5 || (model.mid || []).join() != '6,4' || !model.nomid) fail('fraction par broken');
if (model.none !== null || model.bad) fail('fraction generator broken');
await ev(() => { meta.zeroed = 60; meta.mg = ['d2', 'm2', 'm3', 'd3']; saveMeta(); NOID.god(); NOID.start(0, 1, 1); });
await t.sleep(2500);
const lone = (v, d) => ev((v, d) => { numQueue = []; for (const e of foes) e.dead = true; NOID.frac(v, d); const e = foes.find(e => e.num && !e.dead); e.mine = 1; e.lk = 0; e.ey = 0; e.cd = 99; P.x = e.x; }, v, d);
await lone(6, 8);                                      // never shown unreduced: 6/8 arrives as 3/4
await t.sleep(300);
const guns = await ev(() => mguns.map(s => s.q.id));
console.log('guns', guns);
const state = () => ev(() => { const L = foes.filter(e => e.mine && !e.dead); return { v: L.map(e => e.dn ? mgFrS(e.v, e.dn) : e.v), pops: pops.map(p => p.txt), shown: L.map(e => { const f = numFr(e); return f ? f[0] + '/' + f[1] : '' + e.v; }) }; });
const fire = id => ev(i => { numQueue = []; for (const o of foes) if (o.num && !o.mine) o.dead = true; const e = foes.find(e => e.mine && !e.dead); if (e) P.x = e.x; for (const s of mguns) { s.ammo = s.cap; s.cd = 0; } NOID.press(i); }, guns.indexOf(id));
const press = async (id, ms = 1500) => { await fire(id); await t.sleep(ms); return state(); };
const first = await state();
if (first.v[0] != '3/4') fail('6/8 should arrive as 3/4 and got ' + first.v);
// Anton's walk, from 3/4: minus refused, ×2 (6/4, then 3/2), ×2 (6/2, then 3), then 3 as an ordinary number: -1, ÷2, -1
const seen = [(await press('s1')).v.join()];
await fire('m2');
for (let k = 0; k < 100 && (await state()).v[0] == '3/4'; k++) await t.sleep(15);
const beat = await state();
console.log('beat', JSON.stringify(beat));
if (beat.shown[0] != '6/4' || beat.v[0] != '3/2' || !beat.pops.includes('3/4 × 2 = 6/4 = 3/2')) fail('the unreduced 6/4 should stay up for a beat');
// four frames of the beat: the products, the two fractions, 2/2 turned into 1, what is left
const at = u => ev(u => { const e = foes.find(e => e.mine && !e.dead); e.midT = FRAC_BEAT - u; for (const p of pops) p.l = p.m; }, u);
await at(.2); await t.sleep(60); await t.shot('frac-1-products');
await at(.6); await t.sleep(60); await t.shot('frac-2-two-fractions');
await at(.95); await t.sleep(60); await t.shot('frac-3-one');
await t.sleep(1000);
const after = await state();
if (after.shown[0] != '3/2') fail('6/4 should settle to 3/2 and shows ' + after.shown);
await t.shot('frac-4-settled');
seen.push(after.v.join());
for (const id of ['m2', 's1', 'd2', 's1']) { const r = await press(id); seen.push(r.v.length ? r.v.join() : 'dead'); console.log(id, JSON.stringify(r)); }
if (seen.join(' ') != '3/4 3/2 3 2 1 dead') fail('3/4 should go 3/4 (minus refused), 3/2, 3, 2, 1, 0 and got ' + seen.join(' '));
// the short way: 3/4 × 2 = 3/2, - 1 = 1/2, × 2 = 1, - 1 = 0
await lone(3, 4);
await t.sleep(300);
const short = [];
for (const id of ['m2', 's1', 'm2', 's1']) { const r = await press(id); short.push(r.v.length ? r.v.join() : 'dead'); console.log(id, JSON.stringify(r)); }
if (short.join(' ') != '3/2 1/2 1 dead') fail('the short way should go 3/2, 1/2, 1, 0 and got ' + short.join(' '));
// a row of fractions next to plain numbers and a clock, for the picture
await ev(() => {
  numQueue = []; for (const e of foes) e.dead = true;
  const put = (e, k, fy) => { e.ey = 0; e.amp = 0; e.cx = W * k; e.cy = fieldY(fy); e.cd = 99; e.lk = 0; };
  [[3, 4], [1, 2], [-5, 12], [14, 9]].forEach(([v, d], i) => put(mkFrac(v, d, 0, 0), (i + .5) / 4, .24));
  [[45, 16], [121, 18], [331, 4]].forEach(([v, d], i) => put(mkFrac(v, d, 0, 0), (i + .6) / 3.2, .42));
  put(mkNum(7, 0, 0), .2, .58); put(mkClock(5, 0, 0), .5, .58); put(mkNum(48, 0, 0), .8, .58);
});
await t.sleep(600);
await t.shot('frac-row');
await t.browser.close();
if (t.errors.length) fail([...new Set(t.errors)].join('\n'));
console.log('fractest ok');
