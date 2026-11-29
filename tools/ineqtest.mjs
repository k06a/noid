// Scripted check of the inequality enemy: the band, the shield that opens inside it, the pull home, the kill by
// ordinary fire. Needs the readable build (npm run dev -> dist/dev.html): it reaches into game internals by name.
import { open } from './harness.mjs';
const t = await open(process.argv[2] || 'dist/dev.html', { w: 393, h: 852, dsf: 2, lang: process.argv[3] || 'en' });
const ev = (f, ...a) => t.page.evaluate(f, ...a);
const fail = m => { console.error(m); process.exit(1); };
await t.sleep(1000);
const model = await ev(() => {
  const q = id => MG.find(g => g.id == id), c = (lo, hi, ls, hs) => ({ lo, hi, ls, hs });
  const ins = (b, lo, hi) => { const o = []; for (let v = lo; v <= hi; v++) if (iqIn(b, v)) o.push(v); return o.join(); };
  const base = ['s1', 'neg', 'd2'], made = [];
  for (const z of [12, 20, 60]) for (let lvl = 1; lvl <= 12; lvl++) for (let i = 0; i < 40; i++) {
    meta.zeroed = z;
    const ids = i % 2 ? base : ['s1', 'neg', 'd2', 'a1', 'm2', 'd3'], it = iqMake(lvl, ids), p = iqPar(it.v, it.iq, ids);
    made.push({ p, in: iqIn(it.iq, it.v), two: it.iq.lo !== null && it.iq.hi !== null && it.iq.lo != 0, z, w: iqB(it.iq) - iqA(it.iq) + 1, s: iqStr(it.iq) + ' from ' + it.v });
  }
  return {
    str: [iqStr(c(5, 9, true, true)), iqStr(c(5, 9, false, false)), iqStr(c(20, null, true)), iqStr(c(20, null, false)), iqStr(c(null, -6, false, true)), iqStr(c(null, 8, false, false)), iqStr(c(5, 9, true, false), 7)],
    ins: [ins(c(5, 9, true, true), 0, 12), ins(c(5, 9, false, false), 0, 12), ins(c(5, 9, true, false), 0, 12), ins(c(20, null, true), 18, 23), ins(c(null, -6, false, false), -8, -4)],
    line: [iqApply(2, q('s4')), iqApply(1, q('s1')), iqApply(0, q('a1')), iqApply(7, q('d2')), iqApply(0, q('d2')), iqApply(6, q('neg')), iqApply(500, q('m2')), mgApply(2, q('s4'))],
    par: [iqPar(24, c(5, 9, true, true), base), iqPar(6, c(5, 9, true, true), base), iqPar(24, c(null, 8, false, true), base), iqPar(5, c(6, null, false), base), iqPar(5, c(6, null, false), ['s1', 'neg', 'a1'])],
    bad: made.filter(m => m.in || m.p < 1 || m.p > 10).length, one: made.filter(m => m.p == 1).length, n: made.length,
    early: made.filter(m => m.z == 12 && m.two).length, twos: made.filter(m => m.two).length, minw: Math.min(...made.filter(m => m.two).map(m => m.w)), maxw: Math.max(...made.filter(m => m.two).map(m => m.w)),
    sample: made.filter((m, i) => i % 97 == 0).map(m => m.s + ' par ' + m.p), fontW: Math.max(...Object.values(GLY).map(g => g.x + g.w)), fontCap: FONT.width,
  };
});
console.log('model', JSON.stringify(model, null, 1));
if (model.str.join('|') != '5<x<9|5≤x≤9|x>20|x≥20|x<-6|x≤8|5<7≤9') fail('inequality strings broken');
if (model.ins.join('|') != '6,7,8|5,6,7,8,9|6,7,8,9|21,22,23|-8,-7,-6') fail('strict / non-strict bounds broken');
if (JSON.stringify(model.line) != '[-2,0,1,null,null,-6,null,null]') fail('arithmetic on the line broken');
if (model.par.join() != '2,0,1,3,1') fail('par broken: ' + model.par);
if (model.bad || model.early || !model.twos || model.one > model.n * .05 || model.fontW > model.fontCap) fail('generator broken');
await ev(() => { meta.zeroed = 60; meta.mg = ['d2', 'a1', 'm2', 'd3']; saveMeta(); NOID.god(); NOID.start(0, 1, 1); });
await t.sleep(2500);
const lone = (...a) => ev((...a) => { numQueue = []; for (const e of foes) e.dead = true; const e = NOID.ineq(...a); e.ey = 0; e.cd = 99; e.amp = 0; e.cx = W / 2; P.x = 20; }, ...a);
const st = () => ev(() => { const e = foes.find(e => e.iq); return e && !e.dead ? { v: e.v, open: e.open, hp: e.hp, max: e.max, left: numsLeft() } : { dead: true, left: numsLeft(), state: waveState }; });
const guns = await ev(() => mguns.map(s => s.q.id));
// nothing else may stand in the round's way: the wave that follows a kill brings armoured ships and sometimes a black hole
const fire = id => ev(i => { const e = foes.find(e => e.iq && !e.dead), x = P.x; if (e) P.x = e.x;
  numQueue = []; for (const o of foes) if (o.num && !o.iq) o.dead = true;
  for (const b of bodies) b.dead = true;
  for (const s of mguns) { s.ammo = s.cap; s.cd = 0; } NOID.press(i); P.x = x; }, guns.indexOf(id));
const press = async id => { await fire(id); for (let i = 0; i < 600 && await ev(() => mshots.length); i++) await t.sleep(40); await t.sleep(80); return st(); };
console.log('guns', guns);
// 24 into 5 < x < 9: ÷2 is 12 and still shut, ÷2 again is 6 and the shield opens; ordinary fire did nothing before
await lone(24, 5, 9, true, true);
await ev(() => { const e = foes.find(e => e.iq); e.pT = e.pt = 3; P.x = e.x; });
await t.sleep(1200);
let s = await st();
console.log('shut, under fire', JSON.stringify(s));
if (s.open || s.hp != s.max) fail('a shut inequality must shrug off ordinary fire');
await ev(() => { P.x = 20; });
s = await press('d2');
if (s.v != 12 || s.open) fail('24 ÷ 2 should be 12 and shut: ' + JSON.stringify(s));
s = await press('d2');
console.log('inside', JSON.stringify(s));
if (s.v != 6 || !s.open) fail('12 ÷ 2 should be 6 and open');
// the pull home: 6, 7, 8 and out at 9. The wait is for the game's own clock, which runs slow on a busy machine,
// and nothing else on the field may kill the open enemy meanwhile
await ev(() => { const e = foes.find(e => e.iq); e.pT = e.pt = .8; e.hp = e.max = 1e6; });
const seen = [];
for (let i = 0; i < 1500; i++) { await t.sleep(60); const r = await ev(() => { const e = foes.find(e => e.iq); if (e.v >= 9) e.pT = e.pt = 99; return { v: e.v, open: e.open }; }); if (r.v != seen[seen.length - 1]) seen.push(r.v + (r.open ? '' : '!')); if (r.v == 9) break; }
console.log('pull', seen.join(' '));
if (seen.join() != '6,7,8,9!') fail('the pull home should walk 6, 7, 8 and shut at 9');
// back in, and a round against the pull holds it there; then the ordinary guns finish it
s = await press('s1');
if (s.v != 8 || !s.open) fail('9 - 1 should reopen it');
await ev(() => { const e = foes.find(e => e.iq); e.pT = e.pt = 99; e.hp = e.max = 6; P.x = e.x; });
for (let i = 0; i < 480 && !(s = await st()).dead; i++) await t.sleep(250);
console.log('killed', JSON.stringify(s), await ev(() => meta.zeroed));
if (!s.dead || await ev(() => meta.zeroed) != 61) fail('an open inequality should die to ordinary fire and count as a solved task');
// the line has no wall at zero: 2 - 1 - 1 - 1 = -1 enters x < 0, and × -1 mirrors
await lone(2, null, 0, false, true);
await ev(() => { const e = foes.find(e => e.iq); e.pT = e.pt = 99; e.hp = e.max = 1e6; });
const walk = [(await press('s1')).v, (await press('s1')).v, (await press('s1'))];
console.log('across zero', JSON.stringify(walk));
if (walk[0] != 1 || walk[1] != 0 || walk[2].v != -1 || !walk[2].open) fail('minus should step across zero on the line');
if ((await press('d2')).v != -1) fail('-1 ÷ 2 must be refused');
// 3D: a hit spends the gun that brings the number nearest its band, never one that takes it further; once open, hits are ordinary damage
await lone(24, 5, 9, true, true);
const auto = await ev(() => {
  const e = foes.find(e => e.iq && !e.dead), o = []; e.pT = e.pt = 99;
  for (let i = 0; i < 4; i++) { e._nc = 0; for (const s of mguns) { s.ammo = s.cap; s.cd = 0; } fpHit(e, 1); o.push(e.v + ':' + e.hp); }
  return o.join();
});
console.log('3D auto-pick', auto);
if (auto != '8:6,8:5,8:4,8:3') fail('3D should take 24 ÷ 3 = 8 and then hurt it');
// the picture: shut and open, strict and not, one-sided, beside a plain number and a clock
await ev(() => {
  numQueue = []; for (const e of foes) e.dead = true; P.x = W / 2;
  const put = (e, kx, ky) => { e.ey = 0; e.amp = 0; e.cx = W * kx; e.cy = fieldY(ky); e.cd = 99; e.ph = 0; e.t = 0; if (e.iq) { e.pT = e.pt = 99; iqSync(e); e.gap = e.open ? 1 : 0; } return e; };
  put(NOID.ineq(24, 5, 9, true, true), .27, .16); put(NOID.ineq(7, 5, 9, true, false), .73, .16);
  put(NOID.ineq(12, 20, null, true), .27, .42); put(NOID.ineq(-9, null, -6, false, false), .73, .42).hp = 3;
  put(mkNum(48, W / 2, 0), .2, .66); put(mkFrac(6, 8, W / 2, 0), .5, .66); put(mkClock(5, W / 2, 0), .8, .66);
  for (const b of bodies) b.dead = true; pops.length = 0;
  const e = foes.find(e => e.iq && e.v == 12); e.pT = 3; e.pt = 1.2; e.v = 14;
});
await t.sleep(700);
console.log(await t.shot('ineq-row'));
await t.browser.close();
if (t.errors.length) fail([...new Set(t.errors)].join('\n'));
console.log('ineqtest ok');
