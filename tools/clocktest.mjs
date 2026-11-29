// Scripted check of the clock enemy: arithmetic on a circle of twelve, the trip past twelve, guns that never land.
// Needs the readable build (npm run dev -> dist/dev.html): it reaches into game internals by name.
import { open } from './harness.mjs';
const t = await open(process.argv[2] || 'dist/dev.html', { w: 393, h: 852, dsf: 2, lang: process.argv[3] || 'en' });
const ev = (f, ...a) => t.page.evaluate(f, ...a);
const fail = m => { console.error(m); process.exit(1); };
await t.sleep(1000);
const model = await ev(() => {
  const q = id => MG.find(g => g.id == id), orbit = (v, id) => { const o = []; for (let i = 0; i < 12; i++) o.push(v = mgApply(v, q(id), 12)); return o; };
  const f = (v, id) => mgFormula(v, q(id), 12).txt;
  return {
    wrap: mgApply(3, q('s4'), 12), plain: mgApply(3, q('s4')), div: mgApply(6, q('d2'), 12), nodiv: mgApply(7, q('d2'), 12),
    txt: [f(3, 's4'), f(11, 'a2'), f(4, 'm3'), f(5, 'm3'), f(5, 'neg'), f(8, 's3'), f(7, 'd2')],
    s3: orbit(1, 's3'), s5: orbit(1, 's5'), par3: mgPar(1, ['s3'], 12), par5: mgPar(1, ['s5'], 12), par: mgPar(11, ['s1', 's4', 's5'], 12),
    order: MG.map(g => g.id + ':' + g.need), sorted: MG.every((g, i) => !i || g.need >= MG[i - 1].need), prices: MG.map(g => mgPrice(g)),
  };
});
console.log('model', JSON.stringify(model));
if (model.wrap != 11 || model.plain !== null || model.div != 3 || model.nodiv !== null) fail('clock arithmetic broken');
if (model.txt.join('|') != '3 - 4 + 12 = 11|11 + 2 - 12 = 1|4 × 3 - 12 = 0|5 × 3 - 12 = 3|5 × -1 + 12 = 7|8 - 3 = 5|7 ÷ 2') fail('clock formulas broken');
if (model.s3.includes(0) || !model.s5.includes(0) || model.par3 != -1 || model.par5 != 5 || !model.sorted) fail('-3 / -5 on the clock broken');
await ev(() => { meta.zeroed = 60; meta.mg = ['s3', 's5', 'a2', 'm3']; saveMeta(); NOID.god(); NOID.start(0, 1, 1); });
await t.sleep(2500);
const lone = v => ev(v => { numQueue = []; for (const e of foes) e.dead = true; NOID.clock(v); const e = foes.find(e => e.mod && !e.dead); e.ey = 0; e.cd = 99; P.x = e.x; }, v);
await lone(1);
await t.sleep(300);
const guns = await ev(() => mguns.map(s => s.q.id));
console.log('guns', guns);
const state = () => ev(() => ({ v: foes.filter(e => e.mod && !e.dead).map(e => e.v), pops: pops.map(p => p.txt) }));
const fire = id => ev(i => { const e = foes.find(e => e.mod && !e.dead); if (e) P.x = e.x; for (const s of mguns) { s.ammo = s.cap; s.cd = 0; } NOID.press(i); }, guns.indexOf(id));
const press = async (id, ms = 1500) => { await fire(id); await t.sleep(ms); return state(); };
// catch the hand on its way past twelve
await fire('s3');
for (let k = 0; k < 80 && (await state()).v[0] == 1; k++) await t.sleep(15);
await t.sleep(70);
await t.shot('clock-wrap');
await t.sleep(600);
const seen = [(await state()).v[0]];
for (let i = 0; i < 3; i++) { const r = await press('s3'); seen.push(r.v[0]); console.log('-3', JSON.stringify(r)); }
if (seen.join() != '10,7,4,1') fail('-3 should go 10, 7, 4, 1 and got ' + seen);
const five = [];
for (let i = 0; i < 5; i++) { const r = await press('s5'); five.push(r.v.length ? r.v[0] : 'dead'); console.log('-5', JSON.stringify(r)); }
if (five.join() != '8,3,10,5,dead') fail('-5 should go 8, 3, 10, 5 and land on 0');
// forwards: 11 + 2 goes round to 1, × -1 mirrors it to 11, and 4 × 3 is twelve
await lone(11);
await t.sleep(300);
const fw = [(await press('a2')).v[0], (await press('neg')).v[0]];
console.log('+2, × -1 from 11:', fw.join());
if (fw.join() != '1,11') fail('+2 then × -1 from 11 should give 1, 11');
await lone(4);
await t.sleep(300);
const z = await press('m3');
console.log('4 × 3', JSON.stringify(z));
if (z.v.length) fail('4 × 3 should strike twelve');
// a row of clocks next to plain numbers, for the picture
await ev(() => { numQueue = []; for (const e of foes) e.dead = true; [1, 3, 6, 9, 11].forEach((v, i) => { const x = W * (i + .5) / 5, e = mkClock(v, x, fieldY(.3)); e.ey = 0; e.amp = 0; e.cx = x; e.cd = 99; }); [[7, .2], [48, .5], [-240, .8]].forEach(([v, k]) => { const n = mkNum(v, W * k, fieldY(.45)); n.ey = 0; n.amp = 0; n.cx = W * k; n.cd = 99; }); });
await t.sleep(500);
await t.shot('clock-row');
await ev(() => { setScreen('hangar'); });
await t.sleep(500);
await t.shot('clock-hangar');
await t.browser.close();
if (t.errors.length) fail([...new Set(t.errors)].join('\n'));
console.log('clocktest ok');
