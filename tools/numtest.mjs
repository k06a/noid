// Scripted check of number enemies and math guns: arithmetic rules, firing, formulas, coins, hangar.
// Needs the readable build (npm run dev -> dist/dev.html): it reaches into game internals by name.
import { open } from './harness.mjs';
const t = await open(process.argv[2] || 'dist/dev.html', { lang: process.argv[3] || 'en' });
const ev = (f, ...a) => t.page.evaluate(f, ...a);
await t.sleep(1000);
const model = await ev(() => {
  const q = id => MG.find(g => g.id == id);
  return { a: mgApply(4, q('d3')), b: mgApply(2, q('s4')), c: mgApply(12, q('d2')), d: mgApply(3, q('s2')), par: mgPar(25, ['s1', 'd2']), neg: mgApply(5, q('neg')), plus: mgApply(-1, q('a2')), fin: mgApply(-1, q('a1')), parNeg: mgPar(-6, ['s1', 'neg', 'd2']), nums: [1, 3, 6, 10].map(l => mgNumber(l, ['s1', 'd2', 'd3'])) };
});
console.log('model', JSON.stringify(model));
if (model.a !== null || model.b !== null || model.c != 6 || model.d != 1 || model.neg != -5 || model.plus !== null || model.fin != 0) { console.error('arithmetic broken'); process.exit(1); }
await ev(() => { NOID.god(); NOID.start(0, 1, 1); });
await t.sleep(2500);
console.log('nums on field', await ev(() => NOID.nums()));
await t.shot('num-play');
// clear the field except one number we control
await ev(() => { for (const e of foes) if (!e.num) { e.dead = true; } numQueue = []; packT = 1e9; NOID.num(12); });
const v0 = await ev(() => foes.filter(e => e.num && !e.dead).map(e => e.v));
await ev(() => { const e = foes.find(e => e.num && !e.dead && e.v == 12); P.x = e.x; for (const o of foes) if (o != e && o.num) { o.dead = true; } e.ey = 0; });
await t.sleep(300);
const press = async (i, ms = 900) => { console.log(await ev(i => { const r = [scrName, paused, P.dead, mguns.map(s => s.ammo + "/" + s.cd.toFixed(2))]; NOID.press(i); return JSON.stringify(r) + " shots " + mshots.length; }, i)); await t.sleep(ms); return ev(() => ({ v: NOID.nums(), pops: pops.map(p => p.txt) })); };
const guns = await ev(() => mguns.map(s => mgLabel(s.q)));
console.log('guns', guns);
const D2 = guns.indexOf('÷2');
console.log('÷2', JSON.stringify(await press(D2)));
await t.shot('num-formula');
console.log('÷2', JSON.stringify(await press(D2)));
console.log('÷2 on 3 (fail)', JSON.stringify(await press(D2, 450)));
await t.shot('num-fail');
await t.sleep(700);
const before = await ev(() => meta.coins);
for (let i = 0; i < 3; i++) console.log('-1', JSON.stringify(await press(0, 1000)));
const after = await ev(() => ({ coins: meta.coins, zeroed: meta.zeroed, ammo: mguns.map(s => s.ammo) }));
if (after.zeroed != 1 || after.coins <= before) { console.error('zeroing did not pay'); process.exit(1); }
console.log('coins', before, '->', JSON.stringify(after));
// a real finger on the side button fires at once and does not launch the ball or toggle auto-fire
{
  const [bx, by, a0, auto0] = await ev(() => { const b = mathBtns.find(b => b.i == 0); return [b.x + b.w / 2, b.y + b.h / 2, mguns[0].ammo, autoFire]; });
  await t.tap(bx, by); await t.sleep(80);
  const [a1, auto1] = await ev(() => [mguns[0].ammo, autoFire]);
  console.log('touch press ammo', a0, '->', a1, 'auto', auto0, auto1);
  if (a1 != a0 - 1 || auto1 != auto0) { console.error('touch press did not fire'); process.exit(1); }
}
// a press on the cross that travels drags it: pull it to the left edge and check it stays whole on the field
{
  const [hx, hy, a0] = await ev(() => [mathHub.x, mathHub.y, mguns.map(s => s.ammo).join()]);
  const [sx, sy] = await t.toView(hx, hy), [ex, ey] = await t.toView(20, hy - 30);
  await t.page.touchscreen.touchStart(sx, sy);
  for (let i = 1; i <= 10; i++) { await t.page.touchscreen.touchMove(sx + (ex - sx) * i / 10, sy + (ey - sy) * i / 10); await t.sleep(30); }
  await t.page.touchscreen.touchEnd(); await t.sleep(200);
  const r = await ev(() => ({ box: mathBox, saved: store.get('cross', null), W, px: P.x, lives: P.perk.revive + 1, top: TOPY }));
  console.log('cross dragged left', JSON.stringify(r));
  await t.shot('num-lefthand');
  if (!r.saved || r.box.x0 < 0 || r.box.x0 > 6 || r.box.x1 > r.W || r.box.y0 < r.top) { console.error('drag broken'); process.exit(1); }
}
// hangar
await ev(() => { meta.coins = 40; meta.zeroed = 11; saveMeta(); setScreen('hangar'); });
await t.sleep(500);
await t.shot('num-hangar');
await t.browser.close();
if (t.errors.length) { console.error([...new Set(t.errors)].join('\n')); process.exit(1); }
console.log('numtest ok');
