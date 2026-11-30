// Scripted check of the pay of a maths task (src/game/pay.js): the fewest rounds keep the whole row of coins, every
// round over that costs one coin, never the last; the coins that are left are what is paid and they reach the purse.
// Needs the readable build (npm run dev -> dist/dev.html).
//   node tools/paytest.mjs [dist/dev.html] [lang] [shots dir]
import path from 'node:path';
import { open } from './harness.mjs';
const lang = process.argv[3] || 'en', out = process.argv[4];
const t = await open(process.argv[2] || 'dist/dev.html', { w: 393, h: 852, dsf: 2, lang });
const ev = (f, ...a) => t.page.evaluate(f, ...a);
const fail = m => { console.error(m); process.exit(1); };
const shot = async name => { if (out) await t.page.screenshot({ path: path.join(out, name + '.png') }); };
await t.sleep(1000);
const r = await ev(() => {
  NOID.start(0, 1, 1); NOID.god();
  const hit = (e, id) => numStruck(e, { q: mgDef(id), x: e.x, y: e.y });
  const one = () => foes.find(e => e.num && !e.dead);
  const best = e => { const ids = mgAboard(); return ids.map(id => [id, mgApply(e.v, mgDef(id))]).filter(p => p[1] !== null).sort((a, b) => mgPar(a[1], ids) - mgPar(b[1], ids))[0][0]; };
  const res = {};
  // the model
  const e0 = { v0: 60, sk: { par: 3, ok: 0, bad: 0 } };
  res.base = payBase(e0); res.slots = paySlots(e0);
  res.by = [3, 4, 5, 6, 9, 30].map(n => { e0.sk.ok = n; return payNow(e0); });
  // the shortest way pays in full
  NOID.task(60); let c0 = meta.coins, e = one(); const full = payBase(e);
  for (let i = 0; e && !e.dead && i < 20; i++) hit(e, best(e));
  res.clean = [meta.coins - c0, full];
  // two refused rounds first: two coins fewer on the row
  NOID.task(60); c0 = meta.coins; e = one();
  hit(e, 'd7'); hit(e, 'd7');
  res.keptAfter2 = [payKept(e), paySlots(e)];
  const want = payNow(e);
  for (let i = 0; !e.dead && i < 20; i++) hit(e, best(e));
  res.clumsy = [meta.coins - c0, want, full];
  res.flying = payHeld();
  return res;
});
console.log(JSON.stringify(r));
if (r.base != 6 || r.slots != 5) fail('payBase / paySlots are off');
if (r.by.join() != '6,4,3,2,1,1') fail('payNow should fall a coin a step and stop at one: ' + r.by);
if (r.clean[0] != r.clean[1]) fail('the shortest way should pay in full');
if (r.keptAfter2[0] != r.keptAfter2[1] - 2) fail('two extra rounds should cost two coins of the row');
if (r.clumsy[0] != r.clumsy[1] || r.clumsy[0] >= r.clumsy[2]) fail('extra rounds should pay less');
if (!r.flying) fail('the coins should fly to the purse');
await t.sleep(1500);
if (await ev(() => payHeld())) fail('the coins should have landed');
// a picture: one row whole, one with a coin just knocked off, one down to its last coin
await ev(() => {
  for (const e of foes) e.dead = true; foes = foes.filter(e => !e.num); numQueue = []; pops.length = 0;
  const mk = v => numGroup([v], fieldY(.3), 0, true)[0], a = mk(48), b = mk(60), c = mk(36);
  const put = () => [a, b, c].forEach((e, i) => { e.cx = e.x = W * (.2 + .3 * i); e.cy = fieldY(.25) + (i == 1 ? 30 : 0); e.amp = 0; e.ey = 0; e.cd = 9; });
  const hit = (e, id) => numStruck(e, { q: mgDef(id), x: e.x, y: e.y });
  window.__p = { b, c, hit, put };
  put(); for (let i = 0; i < 6; i++) hit(c, 'd7');
});
await t.sleep(1300);
await ev(() => { pops.length = 0; __p.put(); __p.hit(__p.b, 'd7'); });
await t.sleep(120);
await ev(() => { __p.put(); __p.hit(__p.b, 'd7'); });
await t.sleep(130);
await ev(() => __p.put());
await shot('step-reward-iphone');
if (t.errors.length) fail(t.errors.join('\n'));
console.log('pay ok');
await t.browser.close();
