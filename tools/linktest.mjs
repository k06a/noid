// Scripted check of linked numbers and the smart round: one shot lands on every linked number, a shot one of them
// refuses is spent on all, groups are no slower than their numbers apart, the smart round's budget is honest,
// it can be retried and skipped, and it pays once.
// Needs the readable build (npm run dev -> dist/dev.html): it reaches into game internals by name.
import { open } from './harness.mjs';
const t = await open(process.argv[2] || 'dist/dev.html', { w: 393, h: 852, dsf: 2, lang: process.argv[3] || 'en' });
const ev = (f, ...a) => t.page.evaluate(f, ...a);
const fail = m => { console.error(m); process.exit(1); };
await t.sleep(1000);
const model = await ev(() => {
  const q = id => mgDef(id), ids = ['s1', 'neg', 'd2', 'd3', 'd5'], bad = [];
  const out = { ok: mgLink([12, 18], q('d2')), no: mgLink([12, 18], q('d5'), [], bad), bad, half: mgLink([12, 9], q('d2')), gone: mgLink([0, 9], q('d3')),
    clock: mgLink([3, 9], q('s4'), [12, 0]), path: mgSolve([12, 18], ids), mixed: mgSolve([6, 18], ids, [12, 0]), worse: 0, unsolved: 0, n: 0, ms: 0 };
  const t0 = performance.now();
  for (const [lvl, k, l, c] of [[2, 2, ['s1', 'neg', 'd2'], 0], [4, 2, ['s1', 'neg', 'd2', 's2', 'a1', 'd3'], 1], [7, 3, ['s1', 'neg', 'd2', 'd3', 's4', 'm2'], 1], [10, 3, ['s1', 'neg', 'd3', 'd5', 'm3', 'a2'], 1]])
    for (let i = 0; i < 150; i++) {
      const g = mgGroup(lvl, k, l, c && i % 3 == 0);
      out.n++; if (!g.path || !g.par) { out.unsolved++; continue; } if (g.par > g.solo) out.worse++;
      let vs = g.vs; for (const id of g.path) vs = vs && mgLink(vs, q(id), g.ms);      // replay the answer: it must really end at zero
      if (!vs || vs.some(v => v)) out.unsolved++;
    }
  out.ms = (performance.now() - t0) / out.n;
  return out;
});
console.log('model', JSON.stringify(model));
if (model.ok.join() != '6,9' || model.no !== null || model.bad.join() != '0,1' || model.half !== null || model.gone.join() != '0,3') fail('link arithmetic broken');
if (model.clock.join() != '11,5' || model.path.length != 5 || !model.mixed) fail('link search broken');
if (model.unsolved || model.worse > model.n * .03) fail('group generator: unsolved ' + model.unsolved + ', slower than apart ' + model.worse);

// ---- in a wave: whatever is on the field arrives linked ----
await ev(() => { meta.zeroed = 60; meta.mg = ['d2', 'd3', 'd5', 's2']; meta.lk = 0; saveMeta(); NOID.god(); NOID.start(0, 1, 1); });
await t.sleep(2600);
// rings and fractions fly alone: deal the wave again until it opens with a linked pair
await ev(() => { meta.sk.link.n = 1; rplan = { theme: 'clock' };      // linked numbers are met already, so they come in every wave
  for (let k = 0; k < 40 && !foes.some(e => e.lk && !e.dead); k++) { for (const e of foes) if (e.num) e.dead = true; spawnNums(); } });
const field = await ev(() => ({ v: NOID.nums(), lk: foes.filter(e => e.num && !e.dead).map(e => e.lk), left: numsLeft(), q: numQueue.map(g => g.length), pops: pops.map(p => p.txt) }));
console.log('wave', JSON.stringify(field));
if (field.v.length != 2 || !field.lk[0] || field.lk[0] != field.lk[1] || field.left != 2 + field.q.reduce((a, b) => a + b, 0)) fail('the wave did not open with a linked pair');
await t.shot('link-wave');
const guns = await ev(() => mguns.map(s => s.q.id));
const fire = id => ev(i => { const e = foes.find(e => e.num && !e.dead); if (e) P.x = e.x; for (const s of mguns) { s.ammo = s.cap; s.cd = 0; } NOID.press(i); }, guns.indexOf(id));
const press = async (id, ms = 1400) => { await fire(id); await t.sleep(ms); return ev(() => ({ v: NOID.nums(), pops: pops.map(p => p.txt) })); };
await ev(() => { for (const e of foes) if (!e.num) e.dead = true; packT = 1e9; NOID.link(12, 18); });
await t.sleep(400);
let r = await press('d2');
console.log('÷2 on 12, 18', JSON.stringify(r));
if (r.v.join() != '6,9') fail('one shot should halve both');
await fire('d2');
for (let k = 0; k < 100 && !(await ev(() => pops.some(p => p.txt.endsWith('×')))); k++) await t.sleep(15);
await t.sleep(60);
await t.shot('link-refused');
await t.sleep(600);
r = await ev(() => ({ v: NOID.nums(), pops: pops.map(p => p.txt) }));
console.log('÷2 on 6, 9', JSON.stringify(r));
if (r.v.join() != '6,9' || !r.pops.some(p => p.startsWith('9 ÷ 2'))) fail('a shot one number refuses must change nothing');
r = await press('d3');
if (r.v.join() != '2,3') fail('÷3 should land on both');
const z0 = await ev(() => meta.zeroed);
r = await press('s2');
console.log('-2 on 2, 3', JSON.stringify(r));
if (r.v.join() != '1' || await ev(() => meta.zeroed) != z0 + 1) fail('the survivor should stay, the zeroed one should pay');
r = await press('s2');
if (r.v.join() != '1') fail('1 - 2 must be refused');
// the next group waits until the field is empty
await ev(() => { numQueue = [[4, 6]]; numT = .1; });
await t.sleep(700);
if ((await ev(() => NOID.nums())).length != 1) fail('the next group came before the field was empty');
await press('s1'); await t.sleep(1500);
r = await ev(() => NOID.nums());
console.log('next group', r);
if (r.join() != '4,6') fail('the next group did not arrive');

// ---- the smart round ----
let s = await ev(() => { score = 0; meta.coins = 0; return NOID.smart([12, 18]); });
console.log('smart', JSON.stringify(s));
if (s.par != 4 || s.budget != 6 || s.left != 6) fail('budget should be the best answer plus two');
await t.sleep(1200);
const sfire = async (id, ms = 1300) => { await ev(i => { for (const s of mguns) s.cd = 0; mathPress(i); }, guns.indexOf(id)); await t.sleep(ms); return ev(() => NOID.smInfo()); };
s = await sfire('d2'); s = await sfire('d5');
await t.shot('smart-play');
console.log('after ÷2 and a refused ÷5', JSON.stringify({ nums: s.nums, left: s.left }));
if (s.nums.join() != '6,9' || s.left != 4) fail('a refused shot must still be spent');
for (let i = 0; i < 4; i++) s = await sfire('s1');
await t.sleep(900);
s = await ev(() => NOID.smInfo());
if (s.st != 2 || await ev(() => meta.coins) != 0) fail('out of shots should stop the puzzle and pay nothing, got ' + JSON.stringify(s));
await t.shot('smart-out');
// eyes and a key: RETRY is the hot button
await ev(() => { inp.enter = true; }); await t.sleep(600);
s = await ev(() => NOID.smInfo());
console.log('retry', JSON.stringify({ nums: s.nums, left: s.left, tries: s.tries }));
if (s.st != 0 || s.left != 6 || s.tries != 1 || s.nums.join() != '12,18') fail('retry should bring the same puzzle back');
await t.sleep(700);
const z1 = await ev(() => meta.zeroed);
for (const id of s.path) s = await sfire(id);
await t.sleep(1800);
s = await ev(() => ({ ...NOID.smInfo(), coins: meta.coins, zeroed: meta.zeroed, score }));
console.log('solved', JSON.stringify(s));
await t.shot('smart-won');
if (s.st != 1 || s.pay.stars != 3 || s.coins != 10 || s.zeroed != z1 + 2 || s.score != 300) fail('the shortest answer should pay three stars');
await ev(() => { inp.enter = true; }); await t.sleep(500);
if (await ev(() => scrName) != 'choose' || await ev(() => roundN) != 2) fail('CONTINUE should lead to the next round');
// generated puzzles: the stored answer fits the budget; skip costs nothing; the summary leads here on odd rounds
const gen = await ev(() => { const out = []; for (const r of [1, 3, 5, 9]) for (let i = 0; i < 40; i++) { const g = smMake(r); out.push([g.par, g.solo, g.items.length]); } return out; });
console.log('generated par', Math.min(...gen.map(g => g[0])), '..', Math.max(...gen.map(g => g[0])), 'of', gen.length);
if (gen.some(g => g[0] < 2 || g[0] > 12)) fail('generated puzzle out of range');
const summary = async r => { await ev(r => { roundN = r; setScreen('clear'); }, r); for (let k = 0; k < 200 && await ev(() => scrName == 'clear'); k++) { await ev(() => { if (scrT > 1.6) inp.enter = true; }); await t.sleep(50); } await t.sleep(900); };
await summary(1);
if (await ev(() => scrName) != 'smart') fail('round 1 should end in a smart round, got ' + await ev(() => scrName + ' ' + roundN + ' ' + scrT) + t.errors.join());
await t.shot('smart-generated');
const c0 = await ev(() => meta.coins);
{ const b = await ev(() => [3 + 10, 14 + 6]); await t.tap(b[0], b[1]); await t.sleep(500); }
if (await ev(() => scrName) != 'choose' || await ev(() => meta.coins) != c0) fail('SKIP should cost nothing and move on');
await summary(2);
if (await ev(() => scrName) != 'choose') fail('round 2 should not have a smart round');
await t.browser.close();
if (t.errors.length) { console.error([...new Set(t.errors)].join('\n')); process.exit(1); }
console.log('linktest ok');
