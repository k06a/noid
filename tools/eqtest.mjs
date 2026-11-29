// Scripted check of the Equation: the model (both sides stay equal), generated equations, a boss fight shot by
// shot, the loot, a loot capsule in a wave, the 3D cockpit. Needs the readable build (npm run dev -> dist/dev.html).
//   node tools/eqtest.mjs [dist/dev.html] [en|ru]
import { open } from './harness.mjs';
const t = await open(process.argv[2] || 'dist/dev.html', { w: 390, h: 844, dsf: 2, lang: process.argv[3] || 'en' });
const ev = (f, ...a) => t.page.evaluate(f, ...a);
const die = m => { console.error('FAIL: ' + m); process.exitCode = 1; };
await t.sleep(1000);
// 1. the model
const m = await ev(() => {
  const q = id => MG.find(g => g.id == id), out = {};
  const run = (L, x, ids) => { const R = [eqVal(L, x), 1], s = () => eqStr({ L, R, atom: 'X' }); return [s(), ...ids.map(id => (eqShot(L, q(id), R) ? s() : 'MAX') + (Math.abs(eqVal(L, x) - R[0] / R[1]) > 1e-9 ? ' UNEQUAL' : ''))]; };
  out.peel = run([['+', 4], ['*', 3], ['+', -2], ['*', 2]], 3, ['d2', 'a2', 'd3', 's4']);          // the intended way in
  out.mess = run([['+', 4], ['*', 3]], 2, ['s1', 'd2', 'm2', 'neg', 'a1', 'neg', 'd3']);              // anything goes, and it shows
  out.dist = run([['*', 2], ['+', 4]], 5, ['d2', 's2']);                                             // (2x+4) ÷2 is x+2
  out.frac = run([['+', 1]], 2, ['d3', 'm3', 's1']);
  const G = ids => ids.map(id => ({ q: q(id) }));
  out.rank = [eqRank([['+', 5]], q('s4')), eqRank([['+', 5]], q('neg'), G(['s1', 'neg'])), eqRank([['+', -5]], q('neg'), G(['s1', 'neg'])), eqRank([['+', -5]], q('neg'), G(['s1', 'neg', 'a1'])),
    eqRank([['+', -5]], q('a2')), eqRank([['+', -5]], q('s1')), eqRank([['*', 6]], q('d3')), eqRank([['*', 6]], q('m2')), eqRank([['~']], q('s1')), eqRank([['~']], q('neg')), eqRank([['/', 3]], q('m3'))];
  // unstable layers: a fraction, and a factor no gun on board can divide off; they crumble and the sides stay equal
  { const L = [['+', 1]], R = [3, 1]; eqShot(L, q('m3'), R); eqGuard(L, ['s1', 'neg', 'd2']); const v = !!L[1].v; let n = 0; while (!eqTick(L, .5, R) && n++ < 99); out.vol = [v, n, eqStr({ L, R, atom: 'X' })]; }
  // 2. every generated equation comes apart with the guns it was made for, through whole numbers, and ends on x
  out.bad = []; out.samples = [];
  const sets = [['s1', 'neg'], ['s1', 'neg', 'd2'], ['s1', 'neg', 'd2', 'a1', 'd3', 'm2'], ['s1', 'neg', 'a2', 's4', 's8', 'd7'], ['s1', 'neg', 'd5', 'd7', 'm3', 'a2'], ['s1', 'neg', 's2', 'a1', 'a2', 'd2']];
  for (const ids of sets) for (let d = 1; d <= 6; d++) for (let k = 0; k < 300; k++) {
    const x = 1 + k % 5, E = eqBuild(d, ids, x), R = [eqVal(E, x), 1], s0 = eqStr({ L: E, R, atom: 'X' }), c0 = eqCost(E, ids);
    if (k < 2 && d > 1) out.samples.push(s0);
    let n = 0, whole = Math.abs(R[0]) <= 999;
    for (; E.length && n < 99; n++) {
      let best = null, br = 1e9;
      for (const id of ids) { const r = eqRank(E, q(id), G(ids)); if (r !== null && r < br) { br = r; best = q(id); } }
      if (!best || !eqShot(E, best, R)) break;
      if (R[1] != 1) whole = false;
    }
    if (E.length || !whole || R[0] != x || n > c0 + 6) out.bad.push([ids.join(), s0, eqStr({ L: E, R, atom: 'X' }), n, c0]);
  }
  return out;
});
console.log(JSON.stringify(m));
const eq = (name, exp) => { if (m[name].join(' | ') != exp) die(name + ': ' + m[name].join(' | ')); };
eq('peel', '2(3(X+4)-2)=38 | 3(X+4)-2=19 | 3(X+4)=21 | X+4=7 | X=3');
eq('mess', '3(X+4)=18 | 3(X+4)-1=17 | (3(X+4)-1)/2=17/2 | 3(X+4)-1=17 | -3(X+4)+1=-17 | -3(X+4)+2=-16 | 3(X+4)-2=16 | (3(X+4)-2)/3=16/3');
eq('dist', '2X+4=14 | X+2=7 | X=5');
eq('frac', 'X+1=3 | (X+1)/3=1 | X+1=3 | X=2');
if (JSON.stringify(m.rank) != '[1,null,5,null,3,null,2,null,null,0,1]') die('rank ' + JSON.stringify(m.rank));
if (JSON.stringify(m.vol) != '[true,13,"X+1=3"]') die('vol ' + JSON.stringify(m.vol));
if (m.bad.length) die('unsolvable: ' + JSON.stringify(m.bad.slice(0, 5)));
// 3. a boss fight: 2(3([+]+4)-2) = 38, the loot is a '+' plate worth 3
await ev(() => { NOID.god(); meta.zeroed = 99; meta.mg = ['d2', 'd3', 'a2', 's4']; NOID.start(0, 1, 3, 5); });
await t.sleep(600);
await ev(() => NOID.eq([['+', 4], ['*', 3], ['+', -2], ['*', 2]], { id: 'bp3', fam: 'bp', x: 3 }));
for (let k = 0; k < 80 && await ev(() => boss.intro); k++) await t.sleep(100);
const st = () => ev(() => ({ s: boss && boss.core.eq.L.length ? eqStr(boss.core.eq) : null, hp: boss && boss.hp, max: boss && boss.max, lives: P.perk.revive, barrels: P.barrels, scr: scrName }));
const fire = async (lab, ms = 6000) => {
  const s0 = (await st()).s;
  await ev(lab => { const i = mguns.findIndex(s => mgLabel(s.q) == lab); boss.grow = 0; P.x = boss.core.x; mguns[i].ammo = 3; mguns[i].cd = 0; NOID.press(i); }, lab);
  for (let k = 0; k < ms / 100; k++) { await t.sleep(100); const r = await st(); if (r.s != s0) return r; }
  return st();
};
const b0 = (await st()).barrels;
console.log('start', JSON.stringify(await st()), await ev(() => mguns.map(s => mgLabel(s.q))));
await t.shot('eq-boss');
let r = await fire('-1'); if (r.s != '2(3(+(+4)-2)-1=37'.replace('+(+4)', '++4') && r.s != '2(3(++4)-2)-1=37') die('-1 should write a new tail: ' + r.s);
await t.shot('eq-worse');
r = await fire('-1'); r = await fire('+2'); if (r.s != '2(3(++4)-2)=38') die('back: ' + r.s);
r = await fire('÷2'); await t.sleep(250); await t.shot('eq-brackets'); if (r.s != '3(++4)-2=19') die('÷2: ' + r.s);
r = await fire('+2'); if (r.s != '3(++4)=21') die('+2: ' + r.s);
r = await fire('÷3'); if (r.s != '++4=7') die('÷3: ' + r.s);
await t.shot('eq-last');
r = await fire('-4'); await t.sleep(300); await t.shot('eq-free');
for (let k = 0; k < 150 && (await st()).scr == 'play'; k++) await t.sleep(100);
r = await st(); console.log('end', JSON.stringify(r));
if (r.barrels != b0 + 3) die('the + plate should pay +3 barrels: ' + b0 + ' -> ' + r.barrels);
if (r.scr == 'play') die('round did not end');
// 4. a loot capsule in a wave: optional, opened with one shot, drops what was inside
await ev(() => { NOID.start(0, 1, 1); });
await t.sleep(2500);
await ev(() => { for (const e of foes) if (!e.num) e.dead = true; NOID.eqFoe([['+', 1]], { id: 'shield', fam: null, x: 2 }); });
const cap = () => ev(() => { const e = foes.find(e => e.eq && !e.dead); return { s: e ? eqStr(e.eq) : null, left: numsLeft(), drops: drops.map(d => d.id) }; });
console.log('capsule', JSON.stringify(await cap()));
await t.sleep(600); await t.shot('eq-capsule');
if ((await cap()).s != '★+1=3') die('capsule: ' + (await cap()).s);
await ev(() => { for (const e of foes) if (e.num && !e.eq) e.dead = true; });
for (let k = 0; k < 60 && (await cap()).s; k++) { await ev(() => { const e = foes.find(e => e.eq && !e.dead); if (e) { e.ey = 0; P.x = e.x; if (!mshots.length) { mguns[0].ammo = 3; mguns[0].cd = 0; NOID.press(0); } } }); await t.sleep(150); }
r = await cap(); console.log('capsule open', JSON.stringify(r));
if (r.s || r.drops.filter(d => d == 'shield').length != 2) die('capsule should drop two shields');
// 5. generated bosses by round, and one stripped from the 3D cockpit
for (const rn of [1, 2, 4, 7, 10]) {
  await ev(rn => { NOID.start(1, 3, rn, 5); NOID.boss(5); }, rn); await t.sleep(3600);
  console.log('round', rn, JSON.stringify(await st())); await t.shot('eq-round' + rn);
}
await ev(() => { NOID.fp(); }); await t.sleep(1500);
const s0 = (await st()).s;
await ev(() => { for (let i = 0; i < 60; i++) later(i * .3, () => { if (boss && !boss.core.dead) { for (const s of mguns) { s.ammo = 3; s.cd = 0; } boss.core._nc = 0; fpHit(boss.core, 1); } }); });
await t.sleep(2500); await t.shot('eq-3d');
for (let k = 0; k < 300 && (await st()).s; k++) await t.sleep(100);
r = await st(); console.log('3d', s0, '->', JSON.stringify(r));
if (r.s) die('3D auto-pick did not strip the shield');
await t.browser.close();
if (t.errors.length) { console.error([...new Set(t.errors)].join('\n')); process.exitCode = 1; }
console.log(process.exitCode ? 'eq FAILED' : 'eq ok');
