// Scripted check of the ringed number enemy: the least common multiple as rings of shield plates.
// Needs the readable build (npm run dev -> dist/dev.html): it reaches into game internals by name.
import { open } from './harness.mjs';
const t = await open(process.argv[2] || 'dist/dev.html', { w: 393, h: 852, dsf: 2, lang: process.argv[3] || 'en' });
const ev = (f, ...a) => t.page.evaluate(f, ...a);
const fail = m => { console.error(m); process.exit(1); };
await t.sleep(1000);
const model = await ev(() => {
  const at = z => { meta.zeroed = z; return ringStage(); };
  return {
    lcm: [[3, 7], [4, 6], [6, 9], [2, 3, 4], [2, 3, 5], [5]].map(ringLcm), stage: [0, 11, 12, 20, 32, 48, 70, 500].map(at),
    ladder: RING_LADDER.every((s, i) => !i || s.need > RING_LADDER[i - 1].need), beat: [6, 12, 21, 30].map(ringBeat),
  };
});
console.log('model', JSON.stringify(model));
if (model.lcm.join() != '21,12,18,12,30,5') fail('lcm broken');
if (model.stage.join() != '0,0,1,2,3,4,5,5' || !model.ladder) fail('ladder broken');
await ev(() => { meta.zeroed = 60; meta.mg = ['d2', 's2', 'a1', 'd3']; saveMeta(); NOID.god(); NOID.start(0, 1, 1); });
await t.sleep(2500);
// one ringed number alone, standing still above the ship, a few beats before its shared window
const lone = (ps, v, T) => ev((ps, v, T) => {
  numQueue = []; for (const e of foes) e.dead = true;
  const e = window.__ring = NOID.ring(ps, v); e.ey = 0; e.cd = 99; e.amp = 0; e.cx = e.x = W / 2; e.B = T; e.bt = 0; e.hold = 3; P.x = e.x;      // a long window: screenshots take their time
  return { L: e.L, beat: e.beat, hold: e.hold, r: e.rings.map(k => [k.p, k.r]) };
}, ps, v, T);
const state = () => ev(() => { const e = window.__ring; return { T: e.B, open: !e.dead && ringOpen(e), v: e.dead ? 'dead' : e.v, pops: pops.map(p => p.txt) }; });
const fire = id => ev(id => { const e = window.__ring; P.x = e.x; numQueue = [];
  for (const b of bodies) b.dead = true;               // the wave that follows may bring a black hole, and a hole bends the round into the plates
  for (const o of foes) if (o.num && o != e) o.dead = true;      // nothing else for the round to lock on to
  for (const s of mguns) { s.ammo = s.cap; s.cd = 0; } NOID.press(mguns.findIndex(s => s.q.id == id)); }, id);
const until = async (f, ms = 20000) => { for (let i = 0; i < ms / 20; i++) { const s = await state(); if (f(s)) return s; await t.sleep(20); } fail('timed out waiting'); };
const info = await lone([3, 7], 1, 15);
console.log('3 and 7', JSON.stringify(info));
if (info.L != 21) fail('3 and 7 should meet every 21');
// a round into the plates: a few beats before 21 the ring of 7 still has a plate facing the ship
await t.sleep(300);
await fire('s1');
await t.sleep(1200);
let s = await state();
console.log('closed', JSON.stringify(s));
if (s.v != 1 || !s.pops.some(p => /\/7 ×$/.test(p))) fail('a round before beat 21 should stop on the ring of 7');
await t.shot('rings-closed');
// the windows open only on beat 21, and never on a beat that is a multiple of one ring alone
const seen = new Set();
for (;;) { s = await state(); if (s.open) { seen.add(s.T); break; } if (s.T < 15) fail('wrapped without opening'); await t.sleep(20); }
if (s.T != 21) fail('opened on beat ' + s.T);
await t.shot('rings-open');
await fire('s1');
s = await until(s => s.v == 'dead' || s.T < 21, 4000);
console.log('open', JSON.stringify(s));
if (s.v != 'dead') fail('a round through the shared window should zero the 1');
// 4 and 6 share a factor: the window comes on 12, not on 24
const b = await lone([4, 6], 2, 10);
console.log('4 and 6', JSON.stringify(b));
if (b.L != 12) fail('4 and 6 should meet every 12');
s = await until(s => s.open);
if (s.T != 12) fail('4 and 6 opened on ' + s.T);
await fire('d2');
await t.sleep(250); await fire('s1');
s = await until(s => s.v == 'dead' || s.T < 12, 5000);
if (s.v != 'dead') fail('two rounds through one window should finish the 2, got ' + JSON.stringify(s));
// three rings, and a row of all the steps of the ladder for the picture
const c = await lone([2, 3, 5], 3, 27);
console.log('2, 3 and 5', JSON.stringify(c));
if (c.L != 30) fail('2, 3 and 5 should meet every 30');
await t.sleep(700);
await t.shot('rings-three');
await ev(() => {
  for (const e of foes) e.dead = true;
  [[[3], 2, .25, .2, 2], [[3, 4], 6, .72, .2, 9], [[3, 7], 4, .27, .42, 12], [[4, 6], 8, .73, .42, 12], [[2, 3, 5], 5, .5, .05, 17]].forEach(([ps, v, fx, fy, T]) => {
    const e = window.__ring = NOID.ring(ps, v); e.ey = 0; e.cd = 99; e.amp = 0; e.cx = e.x = W * fx; e.cy = fieldY(fy); e.B = T; e.bt = .3;
  });
});
await t.sleep(400);
await t.shot('rings-ladder');
// a real wave with rings in the queue runs without errors
await ev(() => { NOID.wave('inv'); });
await t.sleep(3000);
await t.browser.close();
if (t.errors.length) fail([...new Set(t.errors)].join('\n'));
console.log('ringtest ok');
