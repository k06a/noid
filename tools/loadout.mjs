// Scripted check of the hangar: one ordered list of artifacts and one of math guns, the ship takes the first N,
// rows are dragged with a finger, old saves migrate, and no ship is better than another in everything.
// Needs the readable build (npm run dev -> dist/dev.html): it reaches into game internals by name.
//   node tools/loadout.mjs [file] [lang] [where to save the phone screenshot]
import fs from 'node:fs';
import { open } from './harness.mjs';
const t = await open(process.argv[2] || 'dist/dev.html', { w: 393, h: 852, dsf: 2, lang: process.argv[3] || 'en' });
const ev = (f, ...a) => t.page.evaluate(f, ...a);
const fail = m => { console.error('FAIL: ' + m); process.exitCode = 1; };
await t.sleep(1000);

// 1. balance: nobody is at least as good as somebody else in hull, rate, damage, barrels and slots all at once
const dom = await ev(() => {
  const ks = ['hull', 'rate', 'dmg', 'barrels', 'slots'], out = [];
  for (const a of SHIPS) for (const b of SHIPS) if (a != b && ks.every(k => a[k] >= b[k])) out.push(a.n[0] + ' >= ' + b.n[0]);
  return out;
});
console.log('slots', await ev(() => SHIPS.map(s => s.n[0] + ' ' + s.slots).join(', ')));
if (dom.length) fail('a ship is better in everything: ' + dom.join('; '));

// 2. a new player: one ship, three guns, no artifacts; nothing to sort, START works
await ev(() => setScreen('hangar'));
await t.sleep(400);
const fresh = await ev(() => ({ ships: shipsShown(), guns: mgLoadout(), arts: meta.arts.length, st: loadoutStats() }));
console.log('fresh', JSON.stringify(fresh));
await t.shot('loadout-fresh');
if (fresh.guns.join() != 's1,neg,d2' || fresh.arts) fail('fresh profile is not empty');

// 3. the list model: the ship takes the first N, a find lands right under the line, the hold keeps what rides
const model = await ev(() => {
  meta.cleared = 9; meta.ship = 0; meta.arts = [];
  for (const r of [0, 1, 2, 3, 4]) addArtifact(genArtifact(r));
  const order5 = meta.arts.map(a => a.r).join('');                        // 3 slots: 0 1 2 ride, later finds queue under the line, newest first
  const sum = n => meta.arts.slice(0, n).reduce((s, a) => s + (a.s.hull || 0), 0);
  const hull = [0, 2, 3].map(si => loadoutStats(si).hull - SHIPS[si].hull - sum(SHIPS[si].slots));      // each ship counts exactly its first N
  while (meta.arts.length < ART_CAP) addArtifact(genArtifact(1));
  const top3 = meta.arts.slice(0, 3).map(a => a.id).join();
  const kept = addArtifact(genArtifact(8)), top3b = meta.arts.slice(0, 3).map(a => a.id).join(), lost = addArtifact(genArtifact(0));
  return { order5, hull, n: meta.arts.length, kept, same: top3 == top3b, at: meta.arts.findIndex(a => a.r == 8), lost };
});
console.log('model', JSON.stringify(model));
if (model.order5 != '01243' || model.hull.some(v => v) || model.n != 27 || !model.kept || !model.same || model.at != 3 || model.lost) fail('list model');

// 4. guns: every earned gun is in the order, the fixed two and the first four go along, a new one joins at the end
const guns = await ev(() => {
  meta.zeroed = 20; meta.mg = ['d3', 'bogus', 'd3'];
  const a = mgLoadout().join(), o = mgOrder().join();
  meta.zeroed = 28; const b = mgOrder().join(), c = mgLoadout().join();
  return { a, o, b, c };
});
console.log('guns', JSON.stringify(guns));
if (guns.o != 'd3,d2,s2,a1,m2,s4' || guns.a != 's1,neg,d3,d2,s2,a1' || guns.b != 'd3,d2,s2,a1,m2,s4,s3,a2' || guns.c != guns.a) fail('gun order');

// 5. the screen, with a finger. Six artifacts of known rarity, ship 0 (3 slots).
await ev(() => { meta.arts = []; for (const r of [5, 4, 3, 2, 1, 0]) meta.arts.push(genArtifact(r)); meta.coins = 30; saveMeta(); setScreen('hangar'); });
await t.sleep(400);
// find a row on screen by dragging nothing: rows are laid out top-down, so read the layout from a probe frame
const rowY = async (sec, k) => ev((sec, k) => {
  const top = 87, n = sec == 'g' ? k + MG_FIXED.length : k;
  let y = top + 2 - Math.round(hg.sc) + 17 + 10;      // the pilot row, then the guns header
  const ord = mgOrder(), gunRows = MG_FIXED.length + ord.length;
  if (sec == 'g') return y + n * 20 + (n >= MG_SLOTS ? 10 : 0) + 9;
  y += gunRows * 20 + (gunRows > MG_SLOTS ? 10 : 0) + Math.min(2, MG.filter(q => !mgOpen(q)).length) * 20 + 3 + 10;
  return y + n * 23 + (n >= SHIPS[hg.ship].slots ? 10 : 0) + 10;
}, sec, k);
const scrollTo = async sc => { await ev(sc => { hg.sc = sc; }, sc); await t.sleep(120); };
const drag = async (x0, y0, x1, y1, steps = 12) => {
  const [ax, ay] = await t.toView(x0, y0), [bx, by] = await t.toView(x1, y1);
  await t.page.touchscreen.touchStart(ax, ay); await t.sleep(60);
  for (let i = 1; i <= steps; i++) { await t.page.touchscreen.touchMove(ax + (bx - ax) * i / steps, ay + (by - ay) * i / steps); await t.sleep(30); }
  await t.sleep(80);
  return async () => { await t.page.touchscreen.touchEnd(); await t.sleep(150); };
};
const ox = await ev(() => Math.round((W - 172) / 2));
const order = () => ev(() => meta.arts.map(a => a.r).join(''));
await scrollTo(1e4);                       // the artifacts are at the bottom of the list
{
  // drag the last artifact (rarity 0) by its tile up to the first place
  const y5 = await rowY('a', 5), y0 = await rowY('a', 0);
  const drop = await drag(ox + 14, y5, ox + 14, y0 - 4);
  const mid = await ev(() => ({ drag: !!hg.drag, sc: hg.sc }));
  if (process.argv[4]) { fs.mkdirSync(new URL('.', 'file://' + process.argv[4]).pathname, { recursive: true }); await t.page.screenshot({ path: process.argv[4].replace(/\.png$/, '-drag.png') }); }
  await t.shot('loadout-drag');
  await drop();
  const o = await order(), saved = await ev(() => store.get('meta').arts.map(a => a.r).join(''));
  console.log('drag last -> first', o, 'saved', saved, JSON.stringify(mid));
  if (o != '054321' || saved != o || !mid.drag) fail('dragging an artifact');
  if (await ev(() => !!hg.drag)) fail('drag did not end');
}
{
  // a finger outside the handle scrolls the list and moves nothing
  const sc0 = await ev(() => hg.sc), y3 = await rowY('a', 3);
  await (await drag(ox + 110, y3, ox + 110, y3 + 60))();
  const sc1 = await ev(() => hg.sc), o = await order();
  console.log('scroll', sc0, '->', sc1, o);
  if (!(sc1 < sc0) || o != '054321') fail('scrolling the list');
  await scrollTo(1e4);
}
{
  // a tap sends a row across the line: the 5th comes aboard as the last of three, the one it replaces is first at home
  await t.tap(ox + 100, await rowY('a', 4)); await t.sleep(150);
  const a = await order();
  await t.tap(ox + 100, await rowY('a', 0)); await t.sleep(150);
  const b = await order();
  console.log('tap in', a, 'tap out', b);
  if (a != '052431' || b != '524031') fail('tapping an artifact');
}
{
  // the ship strip: taking the two-slot ship moves the line, the list stays as it is
  const before = await order();
  const tile = await ev(() => { const sw = shipsShown() * 36 - 2, ox = Math.round((W - 172) / 2); return [ox + Math.max(0, Math.round((172 - sw) / 2)) - Math.round(hg.sx) + 2 * 36 + 17, 35]; });
  await t.tap(...tile); await t.sleep(150);
  const r = await ev(() => ({ ship: hg.ship, taken: artsTaken(hg.ship).map(a => a.r).join(''), hull: loadoutStats(hg.ship).hull }));
  console.log('ship', JSON.stringify(r), await order());
  if (r.ship != 2 || r.taken != '52' || (await order()) != before) fail('changing ship');
  // and the strip slides under a finger
  const sx0 = await ev(() => hg.sx);
  await (await drag(ox + 150, 35, ox + 40, 35))();
  const sx1 = await ev(() => ({ sx: hg.sx, ship: hg.ship }));
  console.log('strip', sx0, '->', JSON.stringify(sx1));
  if (!(sx1.sx > sx0) || sx1.ship != 2) fail('sliding the strip');
  await ev(() => { hg.ship = 0; hg.sx = 0; });
}
{
  // guns: eight earned, six go along; drag the one left at home to the top of the movable ones
  await ev(() => { meta.zeroed = 28; meta.mg = []; mgOrder(); saveMeta(); });
  await scrollTo(0);
  const o0 = await ev(() => mgOrder().join());
  const yl = await rowY('g', 4), yf = await rowY('g', 0);
  await (await drag(ox + 14, yl, ox + 14, yf - 3))();
  const o1 = await ev(() => ({ o: mgOrder().join(), lo: mgLoadout().join(), saved: store.get('meta').mg.join() }));
  console.log('guns', o0, '->', JSON.stringify(o1));
  if (o0 != 'd2,s2,a1,d3,m2,s4,s3,a2' || o1.o != 'm2,d2,s2,a1,d3,s4,s3,a2' || o1.lo != 's1,neg,m2,d2,s2,a1' || o1.saved != o1.o) fail('dragging a gun');
  // the magazine button still sells, and does not move the row
  const c0 = await ev(() => meta.coins);
  await t.tap(ox + 172 - 20, await rowY('g', 0)); await t.sleep(150);
  const c1 = await ev(() => ({ coins: meta.coins, o: mgOrder().join() }));
  console.log('buy', c0, '->', JSON.stringify(c1));
  if (!(c1.coins < c0) || c1.o != o1.o) fail('buying a magazine');
}
// 6. the picture for the phone, then START takes the ship and its first N into the run
await ev(() => {
  meta.cleared = 6; meta.zeroed = 28; meta.coins = 30; meta.arts = []; meta.mg = [];
  for (const r of [4, 3, 2, 2, 1, 0]) meta.arts.push(genArtifact(r));
  saveMeta(); setScreen('hangar');
});
await t.sleep(300);
await scrollTo(155);
await t.sleep(300);
await t.shot('loadout-phone');
if (process.argv[4]) await t.page.screenshot({ path: process.argv[4] });
const want = await ev(() => { hg.ship = 3; return { hull: SHIPS[3].hull + meta.arts.slice(0, 5).reduce((s, a) => s + (a.s.hull || 0), 0) }; });
{ const [w, h] = await ev(() => NOID.size); await t.tap(w / 2 + 32, h - 12); }
await t.sleep(600);
const run = await ev(() => ({ scr: scrName, ship: meta.ship, max: P.max }));
console.log('start', JSON.stringify(run), JSON.stringify(want));
if (run.scr != 'choose' || run.ship != 3 || run.max != want.hull) fail('start');

// 7. guns for a round: the tasks of the round name their guns, the player fills the rest
const plan = await ev(() => {
  const out = {};
  meta.zeroed = 0; meta.mg = []; mgReq = [];
  out.fresh = [...Array(30)].map(() => mgPlan().join()).filter((v, i, a) => a.indexOf(v) == i).sort();      // only what a beginner has or is about to earn
  out.freshAsk = mgChoice();
  meta.zeroed = 28; mgOrder();
  const plans = [...Array(60)].map(() => mgPlan());
  out.bad = plans.filter(r => !r.length || r.length > MG_REQ_MAX || mgDef(r[0]).op != '÷' || r.some(id => MG_FIXED.includes(id)) || new Set(r).size != r.length
    || r.some(id => !mgOpen(mgDef(id)) && !MG.filter(q => !mgOpen(q)).slice(0, MG_LEND).includes(mgDef(id)))).length;
  out.kinds = new Set(plans.flat()).size;
  mgReq = ['d5', 'm3'];                                   // ÷5 is not earned at 28: lent
  out.lo = mgLoadout().join(); out.ask = mgChoice(); out.lent = !mgOpen(mgDef('d5'));
  out.solvable = [...Array(40)].every((_, i) => mgPar(mgNumber(2 + i % 8)) >= 0);
  const f = mgFraction(4); out.frac = !!f && mgPar(f[0], mgLoadout(), 0, f[1]) >= 0;      // with ×3 on board fractions come, and they can be cleared
  mgReq = [];
  return out;
});
console.log('plan', JSON.stringify(plan));
if (plan.fresh.some(r => !/^d2(,(s2|a1))?$/.test(r)) || plan.freshAsk || plan.bad || plan.kinds < 4 || plan.lo != 's1,neg,d5,m3,d2,s2' || !plan.ask || !plan.lent || !plan.solvable || !plan.frac) fail('round plan');
// the stop before a round: a beginner never sees it; later it shows the pinned guns and one tap starts the round
await ev(() => { meta.zeroed = 28; meta.mg = []; meta.coins = 30; saveMeta(); startRun(); });
await t.sleep(900);
await ev(() => { offers[0].req = ['d5', 'm3']; });
if (process.argv[4]) await t.page.screenshot({ path: process.argv[4].replace(/\.png$/, '-sectors.png') });
{ const c = await ev(() => { const land = W > H, cw = Math.min(W - 16, 196); return [W / 2, 34 + 30]; }); await t.tap(...c); }
await t.sleep(1100);
const stop = await ev(() => ({ scr: scrName, rd: !!(hg && hg.rd), req: mgReq.join(), lo: mgLoadout().join() }));
console.log('stop', JSON.stringify(stop));
if (stop.scr != 'hangar' || !stop.rd || stop.req != 'd5,m3' || stop.lo != 's1,neg,d5,m3,d2,s2') fail('the stop before a round');
{
  // rows: 2 fixed, 2 pinned, then the movable ones; drag the 4th movable (÷3) to the top of them
  const gy = k => 38 + 2 + 10 + (4 + k) * 20 + (4 + k >= 6 ? 10 : 0) + 9;
  await (await drag(ox + 14, gy(3), ox + 14, gy(0) - 3))();
  const r = await ev(() => ({ lo: mgLoadout().join(), mg: meta.mg.join() }));
  console.log('round drag', JSON.stringify(r));
  if (r.lo != 's1,neg,d5,m3,d3,d2' || r.mg != 'd3,d2,s2,a1,m2,s4,s3,a2') fail('dragging before a round');
  // a pinned row does not move, and a lent gun sells no magazine
  const c0 = await ev(() => meta.coins);
  await t.tap(ox + 172 - 20, gy(-2)); await t.sleep(120);
  await (await drag(ox + 14, gy(-2), ox + 14, gy(2)))();
  const p = await ev(() => ({ lo: mgLoadout().join(), coins: meta.coins, mag: meta.mag.d5 | 0 }));
  if (p.lo != r.lo || p.coins != c0 || p.mag) fail('a pinned gun moved or was sold a magazine');
  await t.shot('loadout-round');
  if (process.argv[4]) await t.page.screenshot({ path: process.argv[4].replace(/\.png$/, '-round.png') });
}
{ const [w, h] = await ev(() => NOID.size); await t.tap(w / 2 + 32, h - 12); }
await t.sleep(900);
const play = await ev(() => ({ scr: scrName, guns: mguns.map(s => s.q.id).join(), mags: mguns.map(s => s.cap).join(''), ok: numQueue.concat(foes.filter(e => e.num).map(e => e.v)).length > 0 }));
console.log('round', JSON.stringify(play));
if (play.scr != 'play' || play.guns != 's1,neg,d5,m3,d3,d2') fail('the round did not take its guns');
// back in the hangar nothing is pinned any more
await ev(() => { clearWorld(); setScreen('hangar'); });
await t.sleep(200);
if (await ev(() => mgReq.length || hg.rd)) fail('the hangar kept the guns of a round');

// 8. a save from before v0.33: what the current ship wore comes first, the rest by rarity
await ev(() => {
  store.set('meta', { ship: 1, cleared: 3, nid: 9, mg: ['d2'], eq: [[1, 0, 0], [4, 0, 2]],
    arts: [1, 2, 3, 4, 5].map(id => ({ id, r: id == 5 ? 6 : id, k: 'hull', t: 0, s: { hull: id } })) });
  loadMeta();
});
const mig = await ev(() => ({ ids: meta.arts.map(a => a.id).join(''), eq: 'eq' in meta, hull: loadoutStats().hull }));
console.log('migrated', JSON.stringify(mig));
if (mig.ids != '42531' || mig.eq || mig.hull != 70 + 4 + 2 + 5) fail('migration');

await t.browser.close();
if (t.errors.length) { console.error([...new Set(t.errors)].join('\n')); process.exit(1); }
if (process.exitCode) process.exit(1);
console.log('loadout ok');
