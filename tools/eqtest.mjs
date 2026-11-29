// Scripted check of the Equation boss: the layer model, generated expressions, a fight shot by shot, the prize.
// Needs the readable build (npm run dev -> dist/dev.html).  node tools/eqtest.mjs [dist/dev.html] [en|ru]
import { open } from './harness.mjs';
const t = await open(process.argv[2] || 'dist/dev.html', { w: 390, h: 844, dsf: 2, lang: process.argv[3] || 'en' });
const ev = (f, ...a) => t.page.evaluate(f, ...a);
const die = m => { console.error('FAIL: ' + m); process.exitCode = 1; };
await t.sleep(1000);
// 1. the model: text, order of operations, pieces, the sign flip
const m = await ev(() => {
  const q = id => MG.find(g => g.id == id), str = L => eqStr({ L, atom: 'X' }), out = {};
  const L = [['+', 4], ['*', 3], ['+', 2], ['*', 2]];
  out.txt = str(L);
  out.wrong = [eqShot(L, q('s2')), eqShot(L, q('d3'))];            // the outer layer is ×2: -2 and ÷3 bounce
  out.steps = ['d2', 's2', 'd3', 's4'].map(id => eqShot(L, q(id)) && str(L));
  const N = [['+', -3]]; out.neg = [str(N), eqShot(N, q('s1')), eqShot(N, q('neg')) && str(N), eqShot(N, q('s2')) && str(N), eqShot(N, q('s1')) && str(N), eqShot(N, q('neg')) && str(N)];
  const M = [['+', 1], ['~'], ['*', 6]]; out.mul = [str(M), eqShot(M, q('d2')) && str(M), eqShot(M, q('neg')) && str(M), eqShot(M, q('neg')) && str(M)];
  const G = ids => ids.map(id => ({ q: q(id) }));
  out.rank = [eqRank([['+', 5]], q('s4')), eqRank([['+', 5]], q('neg'), G(['s1', 'neg'])), eqRank([['+', -5]], q('neg'), G(['s1', 'neg'])), eqRank([['+', -5]], q('neg'), G(['s1', 'neg', 'a1'])),
    eqRank([['+', -5]], q('a2')), eqRank([['+', -5]], q('s1')), eqRank([['*', 6]], q('d3')), eqRank([['*', 6]], q('m2')), eqRank([['~']], q('s1')), eqRank([['~']], q('neg'))];
  const P2 = [['+', -3]]; out.plus = [eqShot(P2, q('a2')) && str(P2), eqShot(P2, q('a2')), eqShot(P2, q('a1')) && str(P2)];      // -3 +2 = -1; -1 +2 would cross zero
  const W2 = [['+', 2]]; out.worse = [eqShot(W2, q('a1')) && str(W2), eqShot(W2, q('m2')) && str(W2), eqShot(W2, q('m3')) && str(W2)];
  // 2. every generated expression comes apart with the guns it was made for (greedy: best-ranked gun each time)
  out.bad = []; out.samples = [];
  const sets = [['s1', 'neg'], ['s1', 'neg', 'd2'], ['s1', 'neg', 'd2', 'a1', 'd3', 'm2'], ['s1', 'neg', 'a2', 's4', 's8', 'd7'], ['s1', 'neg', 'd5', 'd7', 'm3', 'a2'], ['s1', 'neg', 's2', 'a1', 'a2', 'd2']];
  for (const ids of sets) for (let d = 1; d <= 7; d++) for (let k = 0; k < 300; k++) {
    const E = eqMake(d, ids), s0 = str(E), c0 = eqCost(E, ids);
    if (k < 2 && d > 2) out.samples.push(s0);
    let n = 0;
    for (; E.length && n < 99; n++) {
      let best = null, br = 1e9;
      for (const id of ids) { const r = eqRank(E, q(id), G(ids)); if (r !== null && r < br) { br = r; best = q(id); } }
      if (!best || !eqShot(E, best)) break;
    }
    if (E.length || n > c0 + 6) out.bad.push([ids.join(), s0, str(E), n, c0]);
  }
  return out;
});
console.log(JSON.stringify(m, null, 1).slice(0, 2500));
if (m.txt != '2(3(X+4)+2)') die('text ' + m.txt);
if (m.wrong.some(v => v)) die('a wrong gun worked');
if (m.steps.join('|') != '3(X+4)+2|3(X+4)|X+4|X') die('steps ' + m.steps);
if (m.neg.join('|') != 'X-3|true|-X+4|-X+2|-X+1|X-1') die('neg ' + m.neg);
if (m.mul.join('|') != '6(-(X+1))|3(-(X+1))|-3(-(X+1))|3(-(X+1))') die('mul ' + m.mul);
if (JSON.stringify(m.rank) != '[1,null,5,null,3,null,2,null,null,0]') die('rank ' + JSON.stringify(m.rank));
if (m.plus.join('|') != 'X-1|false|X') die('plus ' + m.plus);
if (m.worse.join('|') != 'X+3|2(X+3)|6(X+3)') die('worse ' + m.worse);
if (m.bad.length) die('unsolvable: ' + JSON.stringify(m.bad.slice(0, 5)));
// 3. a fight: a fixed nested expression with a heart inside
await ev(() => { NOID.god(); meta.zeroed = 99; meta.mg = ['d2', 'd3', 'a1']; NOID.start(0, 1, 3, 5); });
await t.sleep(600);
await ev(() => NOID.eq([['+', -2], ['*', 3], ['~'], ['+', 2], ['*', 2]], 'life'));
await t.sleep(3500);
const st = () => ev(() => ({ s: boss && boss.core.eq ? eqStr(boss.core.eq) : null, hp: boss && boss.hp, max: boss && boss.max, lives: P.perk.revive, scr: scrName, pops: pops.map(p => p.txt) }));
const lives0 = (await st()).lives;
console.log('start', JSON.stringify(await st()));
await t.shot('eq-boss');
const fire = async (i, ms = 6000) => {
  const s0 = (await st()).s, n0 = await ev(() => pops.length + mshots.length);
  await ev(lab => { const i = mguns.findIndex(s => mgLabel(s.q) == lab); boss.grow = 0; P.x = boss.core.x; mguns[i].ammo = 3; mguns[i].cd = 0; NOID.press(i); }, i);
  for (let k = 0; k < ms / 100; k++) { await t.sleep(100); const r = await st(); if (r.s != s0 || r.pops.some(p => p.endsWith('×'))) return r; }
  return st();
};
const guns = await ev(() => mguns.map(s => mgLabel(s.q)));
console.log('guns', guns);                                            // -1 ×-1 ÷2 ÷3 +1
await t.sleep(1200); let r = await fire('÷3'); console.log('÷3 (wrong)', JSON.stringify(r)); if (r.s != '2(-3(♥-2)+2)') die('wrong gun changed it');
await t.shot('eq-miss'); await t.sleep(1500);
r = await fire('÷2'); if (r.s != '-3(♥-2)+2') die('÷2: ' + r.s);
r = await fire('-1'); r = await fire('-1'); if (r.s != '-3(♥-2)') die('-1 -1: ' + r.s);
await t.shot('eq-mid');
r = await fire('×-1'); if (r.s != '3(♥-2)') die('×-1: ' + r.s);
r = await fire('÷3'); if (r.s != '♥-2') die('÷3: ' + r.s);
r = await fire('-1'); if (r.s != '♥-3') die('-1 on a minus tail should deepen it: ' + r.s);
for (let i = 0; i < 2; i++) r = await fire('+1');
console.log('one left', JSON.stringify(r)); if (r.s != '♥-1') die('tail: ' + r.s);
r = await fire('+1'); await t.sleep(300); await t.shot('eq-free');
for (let k = 0; k < 150 && (await st()).scr == 'play'; k++) await t.sleep(100);
r = await st(); console.log('end', JSON.stringify(r));
if (r.lives != lives0 + 1) die('no heart: ' + lives0 + ' -> ' + r.lives);
if (r.scr == 'play') die('round did not end');
// 4. generated bosses at several rounds, and one seen from the 3D cockpit
for (const rn of [1, 2, 4, 7]) {
  await ev(rn => { NOID.start(1, 3, rn, 5); NOID.boss(5); }, rn); await t.sleep(3600);
  console.log('round', rn, JSON.stringify(await st())); await t.shot('eq-round' + rn);
}
await ev(() => { NOID.fp(); }); await t.sleep(1500);
const s0 = (await st()).s;
await ev(() => { for (let i = 0; i < 40; i++) later(i * .3, () => { if (boss && !boss.core.dead) { for (const s of mguns) { s.ammo = 3; s.cd = 0; } boss.core._nc = 0; fpHit(boss.core, 1); } }); });
await t.sleep(2500); await t.shot('eq-3d');
for (let k = 0; k < 250 && (await st()).s; k++) await t.sleep(100);
r = await st(); console.log('3d', s0, '->', JSON.stringify(r));
if (r.s) die('3D auto-pick did not strip the shield');
await t.browser.close();
if (t.errors.length) { console.error([...new Set(t.errors)].join('\n')); process.exitCode = 1; }
console.log(process.exitCode ? 'eq FAILED' : 'eq ok');
