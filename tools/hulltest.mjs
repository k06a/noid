// Scripted check of armoured ships: the shape generator, the sealed core, cut-off parts, and a real wave.
// Needs the readable build (npm run dev -> dist/dev.html): it reaches into game internals by name.
//   node tools/hulltest.mjs [file] [lang] [folder for the screenshots]
import path from 'node:path';
import { open } from './harness.mjs';
const t = await open(process.argv[2] || 'dist/dev.html', { w: 393, h: 852, dsf: 2, lang: process.argv[3] || 'en' });
const out = process.argv[4];
const ev = (f, ...a) => t.page.evaluate(f, ...a);
const fail = m => { console.error(m); process.exit(1); };
const shot = async name => out ? t.page.screenshot({ path: path.join(out, name + '.png') }) : t.shot(name);
await t.sleep(1000);

// ---- the generator: every plan is mirrored, hangs together, covers the belly and is the same for the same seed ----
const gen = await ev(() => {
  const bad = [], sizes = {};
  for (let n = 3; n <= 26; n++) for (let s = 1; s <= 60; s++) for (const [wc, hc] of [[2, 2], [3, 2], [3, 3], [4, 2]]) {
    const p = shipGen(n, s * 7919 + n, wc, hc, 3), key = c => c.x + ',' + c.y, set = new Map(p.cells.map(c => [key(c), c]));
    const core = (x, y) => x >= 0 && x < wc && y >= 0 && y < hc, id = n + '/' + s + '/' + wc + 'x' + hc;
    if (p.cells.length < Math.max(n, wc) || p.cells.length > Math.max(n, wc) + 1) bad.push(id + ' count ' + p.cells.length);
    if (p.cells.some(c => core(c.x, c.y))) bad.push(id + ' part inside the core');
    for (const c of p.cells) { const m = set.get((wc - 1 - c.x) + ',' + c.y); if (!m || (m.k != c.k && !(c.k + m.k == 'LR' || c.k + m.k == 'RL'))) bad.push(id + ' not mirrored'); }
    for (let x = 0; x < wc; x++) { if (!set.has(x + ',' + hc)) bad.push(id + ' belly open'); if (set.has(x + ',' + (hc + 3))) bad.push(id + ' belly too deep'); }
    const seen = new Set(), q = p.cells.filter(c => c.adj);
    for (const c of q) seen.add(key(c));
    while (q.length) { const c = q.pop(); for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const o = set.get((c.x + i) + ',' + (c.y + j)); if (o && !seen.has(key(o))) { seen.add(key(o)); q.push(o); } } }
    if (seen.size != p.cells.length) bad.push(id + ' loose from the start');
    if (JSON.stringify(shipGen(n, s * 7919 + n, wc, hc, 3).cells) != JSON.stringify(p.cells)) bad.push(id + ' not repeatable');
    if (Math.max(...p.cells.map(c => Math.abs(c.x - (wc - 1) / 2))) > (wc - 1) / 2 + 3) bad.push(id + ' too wide');
    sizes[shipText(p).join('/')] = 1;
  }
  return { bad: bad.slice(0, 8), shapes: Object.keys(sizes).length, sample: [5, 9, 14, 18].map(n => shipText(shipGen(n, 500 + n))) };
});
console.log('shapes', gen.shapes, '\n' + gen.sample.map(r => r.join('\n')).join('\n\n'));
if (gen.bad.length) fail('generator: ' + gen.bad.join('; '));
if (gen.shapes < 2000) fail('too few different shapes: ' + gen.shapes);

await ev(() => { meta.hullSeen = 9; meta.zeroed = 0; meta.mg = ['d2', 's2', 'a1', 'd3']; saveMeta(); NOID.god(); NOID.start(0, 1, 1); });
await t.sleep(2500);
// every task comes in armour, the numbers that open a run too
const first = await ev(() => foes.filter(e => e.num).map(e => !!e.hull));
if (!first.length || !first.every(Boolean)) fail('the opening numbers of a run should be armoured: ' + first);

// one ship alone, standing still above the player
const lone = (v, n, seed) => ev((v, n, seed) => {
  numQueue = []; packT = 1e9; reinfLeft = 0; for (const s of solids) s.dead = true;
  const e = window.__e = NOID.hull(v, n, seed); e.ey = 0; e.cd = 99; e.amp = 0; e.cx = e.x = W / 2; e.cy = fieldY(.3); P.x = e.x;
  for (const p of e.hull.parts) p.cd = 1e9;
  window.__h = e.hull;
  return { parts: e.hull.parts.length, plan: shipText({ cells: e.hull.parts.map(p => ({ x: p.cx, y: p.cy, k: p.kind })), wc: e.hull.wc, hc: e.hull.hc }) };
}, v, n, seed);
const state = () => ev(() => { const e = window.__e, h = window.__h; return { v: e.dead ? 'dead' : e.v, open: h.open, parts: h.parts.length, loose: looseParts.length, pops: pops.map(p => p.txt), rounds: mshots.length }; });
const fire = id => ev(id => { const e = window.__e; P.x = e.x; for (const b of bodies) b.dead = true;      // a black hole from the next wave would bend the round
  for (const s of mguns) { s.ammo = s.cap; s.cd = 0; } NOID.press(mguns.findIndex(s => s.q.id == id)); }, id);
const quiet = () => ev(() => { shots.length = 0; balls.length = 0; });      // the ship's own gun keeps firing: clear what it threw
const until = async (f, ms = 6000) => { for (let i = 0; i < ms / 20; i++) { const s = await state(); if (f(s)) return s; await t.sleep(20); } fail('timed out waiting, last: ' + JSON.stringify(await state())); };

let info = await lone(12, 10, 77);
console.log('ship of 10\n' + info.plan.join('\n'));
await ev(() => { window.__hold = setInterval(() => { P.x = 20; shots.length = 0; balls.length = 0; }, 8); });      // keep the autofire and the ball away
await t.sleep(200);
// sealed: a round from below stops on the belly and the number stays
await ev(() => { clearInterval(window.__hold); });
await quiet(); await fire('d2');
let s = await until(s => !s.rounds);
console.log('sealed', JSON.stringify(s));
if (s.v != 12 || s.open) fail('a round at a sealed ship should be stopped by the armour');
if (!s.pops.includes(await ev(() => T('armour')))) fail('the blocked round should say why');
// ordinary fire opens it: the autofire chews through the belly on its own
s = await until(s => s.open, 15000);
console.log('opened by autofire', JSON.stringify(s));
if (s.v != 12) fail('ordinary bullets must not change the number');
if (!s.pops.includes(await ev(() => T('coreOpen')))) fail('opening should be announced');
// make sure the way in from below is clear, then solve the core: 12 ÷ 2 ÷ 2 - 1 - 1 - 1
await ev(() => { const h = window.__h; for (const p of h.parts.slice()) if (p.cx >= 0 && p.cx < h.wc && p.cy >= h.hc) damage(p, 99, null); });
await t.sleep(600);
await shot('hull-open');
for (const id of ['d2', 'd2', 's1', 's1', 's1']) { await fire(id); await t.sleep(650); }
s = await until(s => s.v == 'dead');
console.log('solved', JSON.stringify(s));
if (!s.loose && s.parts) fail('what is left of the ship should fly apart when the core is zeroed');

// a part cut off from the core breaks away: take out the cell that carries a wing
info = await lone(9, 16, 4242);
console.log('ship of 16\n' + info.plan.join('\n'));
const cut = await ev(() => {
  const h = window.__h, before = h.parts.length;
  // the part whose loss strands the most others
  let best = null, bn = 0;
  for (const p of h.parts) {
    const seen = new Set(), q = h.parts.filter(o => o != p && o.adj);
    for (const o of q) seen.add(o);
    while (q.length) { const c = q.pop(); for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const o = h.map.get(hullKey(c.cx + i, c.cy + j)); if (o && o != p && !seen.has(o)) { seen.add(o); q.push(o); } } }
    const n = before - 1 - seen.size;
    if (n > bn) { bn = n; best = p; }
  }
  if (!best) return null;
  damage(best, 99, P);
  return { expect: bn, loose: looseParts.length, left: h.parts.length, before };
});
console.log('joint', JSON.stringify(cut));
if (!cut || cut.loose != cut.expect || cut.left != cut.before - 1 - cut.expect) fail('cutting a joint should drop exactly the parts behind it');

// engines carry the ship; guns do its shooting
const jobs = await ev(() => {
  for (const s of solids) s.dead = true;
  let e, tries = 0;
  do { if (e) { for (const p of e.hull.parts) p.dead = true; e.dead = true; } e = NOID.hull(8, 18, 900 + tries); } while ((!e.hull.guns || !e.hull.engs) && ++tries < 40);
  const h = e.hull, full = hullSpeed(h), guns = h.guns;
  for (const p of h.parts.slice()) if (p.K.eng) damage(p, 99, null);
  const slow = hullSpeed(h);
  for (const p of h.parts.slice()) if (p.K.gun) damage(p, 99, null);
  return { full, slow, guns, gunsLeft: h.guns, engs: h.engs };
});
console.log('jobs', JSON.stringify(jobs));
if (!(jobs.slow < jobs.full) || jobs.engs || !jobs.guns || jobs.gunsLeft) fail('lost engines should slow the ship and lost guns should be counted off');

// linked ships: each number has its own slimmer hull, and a round that reaches one open core lands on the whole group
const link = await ev(() => {
  for (const s of solids) s.dead = true; numQueue = []; looseParts.length = 0;
  waveState = 5; banner = null;                        // nobody directs the wave from here on
  const grp = window.__grp = numGroup([12, 18], fieldY(.3), 1);
  for (const e of grp) { e.cd = 99; e.amp = 0; e.cx = e.x; for (const p of e.hull.parts) p.cd = 1e9; }
  const [a] = grp, h = a.hull;
  for (const p of h.parts.slice()) if (p.cx >= 0 && p.cx < h.wc && p.cy >= h.hc) damage(p, 99, null);      // open the first one from below
  window.__e = a; window.__h = h;
  window.__hold = setInterval(() => { shots.length = 0; balls.length = 0; }, 8);      // the other stays sealed
  return { hulls: grp.map(e => !!e.hull), open: grp.map(e => e.hull.open), wide: grp.map(e => e.hull.mw) };
});
console.log('linked', JSON.stringify(link));
if (link.hulls.join() != 'true,true' || link.open.join() != 'true,false') fail('a linked pair should be two ships, one opened');
if (Math.max(...link.wide) > 3.5 * 7 + 4) fail('linked ships should be slim: ' + link.wide);
await t.sleep(300);
await fire('d2');
await until(s => !s.rounds);
const lv = await ev(() => { clearInterval(window.__hold); return window.__grp.map(e => e.v); });
console.log('linked after ÷2', lv.join());
if (lv.join() != '6,9') fail('a round into the open ship of a linked pair should land on both: ' + lv);
await shot('hull-linked');

// ---- shells: a ring, an inequality, a capsule and the equation boss are boxed in, and the box bursts when breached ----
await ev(() => { meta.zeroed = 999; waveState = 5; });
const shellOf = (it, L) => ev((it, L) => {
  numQueue = []; packT = 1e9; reinfLeft = 0; for (const s of solids) s.dead = true; for (const b of bodies) b.dead = true; looseParts.length = 0;
  shots.length = 0; balls.length = 0; clearInterval(window.__hold); window.__hold = setInterval(() => { shots.length = 0; balls.length = 0; eshots.length = 0; }, 8);
  const e = window.__e = it == 'boss' ? (NOID.eq(L, undefined, true), boss.core) : NOID.shell(it, L), h = window.__h = e.hull;
  if (!h) return null;
  e.cd = 99; e.amp = 0; e.cx = e.x = W / 2; P.x = e.x;
  for (const p of h.parts) p.cd = 1e9;
  const xs = h.parts.map(p => p.cx), ys = h.parts.map(p => p.cy);
  return { shell: h.shell, need: h.need, parts: h.parts.length, wc: h.wc, hc: h.hc, wide: 2 * h.mw, fits: 2 * h.mw <= W,
    closed: Array.from({ length: h.wc }, (_, x) => h.map.has(hullKey(x, h.hc)) && h.map.has(hullKey(x, -1))).every(Boolean) };
}, it, L);
const task = () => ev(() => { const e = window.__e; return e.eq ? eqStr(e.eq) : e.rings ? e.rings.map(k => k.hp ?? k.left ?? 0).join() + '|' + e.v : e.v; });
for (const [name, it, L, gun] of [['ring', { r: [3, 4], v: 6 }, null, 'd2'], ['inequality', { iq: { lo: 5, hi: 9, ls: true, hs: true }, v: 24 }, null, 'd2'], ['capsule', 'eq', [['+', 1]], 's1'], ['boss', 'boss', [['+', 1], ['*', 2]], 'd2']]) {
  const b = await shellOf(it, L);
  console.log('shell', name, JSON.stringify(b));
  if (!b || !b.shell) fail(name + ' should come in a shell');
  if (!b.closed || !b.fits) fail(name + ': the shell should close over the task and fit the field');
  await t.sleep(name == 'boss' ? 3500 : 300);
  const before = await task();
  await fire(gun);
  let s = await until(s => !s.rounds);
  if (await task() != before || !(await ev(() => !!window.__e.hull))) fail(name + ': a round at a sealed shell should change nothing: ' + before + ' -> ' + await task() + ' ' + JSON.stringify(s));
  if (!s.pops.includes(await ev(() => T('armour')))) fail(name + ': the blocked round should say why');
  // breach it: the plates under the task go one by one, and with the last of them the whole shell comes off
  const left = await ev(() => { const h = window.__h, out = []; for (let i = 0; i < h.need; i++) { damage(h.parts.find(p => !p.dead && p.adj && p.cy == h.hc), 99, null); out.push(!!window.__e.hull); } return out; });
  if (left.slice(0, -1).some(v => !v) || left[left.length - 1]) fail(name + ': the shell should burst with plate ' + b.need + ', got ' + left);
  s = await state();
  if (!s.loose || !s.pops.includes(await ev(() => T('coreOpen')))) fail(name + ': a breached shell should fly apart and say so: ' + JSON.stringify(s));
  await ev(() => { clearInterval(window.__hold); });
  if (name == 'ring') continue;                       // its gate has its own test (ringtest)
  await t.sleep(700); await fire(gun);
  await until(s => !s.rounds);
  await t.sleep(200);
  const after = await task();
  console.log('  ', before, '->', after);
  if (after == before) fail(name + ': with the shell off the task should take a round');
}
// pictures: the boss in its shell, then a ring, an inequality and a capsule side by side
const calm = async () => { for (let i = 0; i < 60 && !(await ev(() => fxs.ab < .15 && fxs.zm < .005 && fxs.fl < .03 && fxs.fov < .08 && fxs.shake < .3 && !banner && !pops.length)); i++) await t.sleep(80); };
await shellOf('boss', [['+', 1], ['*', 2], ['+', -3]]);
await t.sleep(4000); await calm(); await shot('hull-boss');
await ev(() => {
  if (boss) { boss.cleanup && boss.cleanup(); boss = null; }
  for (const s of solids) s.dead = true; looseParts.length = 0; banner = null;
  const put = (e, x, y) => { e.cd = 99; e.amp = 0; e.ph = 0; e.cx = e.x = x; e.cy = y; for (const p of e.hull.parts) p.cd = 1e9; return e; };
  const r = put(NOID.shell({ r: [3, 4], v: 6 }), 0, TOPY + 52); r.cx = r.x = r.hull.mw + 3;
  const q = put(NOID.shell({ iq: { lo: 5, hi: 9, ls: true, hs: true }, v: 24 }), 0, TOPY + 48); q.cx = q.x = W - q.hull.mw - 3;
  put(NOID.shell('eq', [['+', 1], ['*', 2]]), W / 2, TOPY + 140);
  damage(q.hull.parts.find(p => !p.dead && p.adj && p.cy == q.hull.hc), 99, null);      // one plate already shot away
});
await t.sleep(1500); await calm(); await shot('hull-tasks');
await ev(() => { meta.zeroed = 0; });

// the sheet: twelve ships at growing budgets (the number in the core is the budget), then a real wave of round 4
await ev(() => {
  for (const s of solids) s.dead = true; looseParts.length = 0;
  waveState = 5; banner = null; bgWarpT = 0; combo = 0;      // nobody directs the wave while the picture is taken
  window.__hold = setInterval(() => { P.x = W / 2; shots.length = 0; balls.length = 0; eshots.length = 0; }, 8);
  [4, 5, 6, 8, 9, 10, 12, 13, 14, 16, 17, 18].forEach((n, i) => {
    const e = NOID.hull(n, n, 500 + i); e.ey = 0; e.cd = 99; e.amp = 0; e.ph = 0; e.t = 0; e.cx = e.x = W * (.18 + .32 * (i % 3)); e.cy = TOPY + 30 + Math.floor(i / 3) * 62;
    for (const p of e.hull.parts) p.cd = 1e9;
  });
});
await t.sleep(1200);
for (let i = 0; i < 60 && !(await ev(() => fxs.ab < .15 && fxs.zm < .005 && fxs.fl < .03 && fxs.fov < .08 && fxs.shake < .3 && !banner && !pops.length)); i++) await t.sleep(80);
await shot('hull-shapes');
await ev(() => { clearInterval(window.__hold); roundN = 4; waveN = 2; NOID.wave('inv'); spawnNums(); serveBall(); });
await t.sleep(5000);
const wave = await ev(() => ({ ships: foes.filter(e => e.hull).length, parts: solids.filter(s => s.T === HULL_T).length, queued: numQueue.length }));
console.log('wave', JSON.stringify(wave));
if (!wave.ships) fail('a wave of round 4 should bring armoured ships');
await shot('hull-wave');
await t.sleep(4000);
await t.browser.close();
if (t.errors.length) fail([...new Set(t.errors)].join('\n'));
console.log('hulltest ok');
