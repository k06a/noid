// Scripted check of the gravity assist: a black hole whirls a ship round itself, then throws it clear: no ship is ever eaten,
// and no maths enemy either (numbers, clocks, fractions, rings, inequalities, equations, the boss, bare or armoured).
// Needs the readable build (npm run dev -> dist/dev.html): it reaches into game internals by name.
//   node tools/slingtest.mjs [file] [folder for the screenshot]
import path from 'node:path';
import { open } from './harness.mjs';
const t = await open(process.argv[2] || 'dist/dev.html', { w: 393, h: 852, dsf: 2, touch: false });
const ev = (f, ...a) => t.page.evaluate(f, ...a);
const fail = m => { console.error(m); process.exit(1); };
await t.sleep(1000);
await ev(() => { NOID.god(); NOID.start(1, 2, 3); NOID.wave('hole'); });
await t.sleep(2500);
// one still hole in mid-field and a ring of grunts dropped on its edge; `fate` true shields them from the ship's own fire
const stage = (n, fate) => ev((n, fate) => {
  for (const e of foes) e.dead = true;
  const h = window.__h = bodies.find(b => b.kind == 'hole' && b.free);
  for (const b of bodies) if (b != h) b.dead = true;
  h.bx = W / 2; h.by = fieldY(.45); h.vx = h.vy = 0; h.cr = 0;
  window.__f = [];
  for (let i = 0; i < n; i++) {
    const a = i / n * TAU, e = mkFoe('grunt', h.bx + cos(a) * (h.r + 4), h.by + sin(a) * (h.r + 4), { elite: false });
    e.st = 5; e.tx = e.x; e.ty = e.y; e.tt = 99; e.cd = 99; window.__f.push(e);
  }
  if (fate !== null) window.__fate = setInterval(() => { for (const e of window.__f) { if (fate) e.sh = 1e6; e.md = Math.max(e.md || 0, Math.hypot(e.x - h.x, e.y - h.y)); } }, 10);      // shielded: the ship's own fire must not decide the test
}, n, fate);
const state = () => ev(() => { const h = window.__h; h.vx = h.vy = 0; return window.__f.map(e => ({ st: e.st, dead: e.dead, d: Math.round(e.md || 0), q: +(e.gq || 0).toFixed(1) })); });
const until = async (f, ms = 9000) => { for (let i = 0; i < ms / 30; i++) { const s = await state(); if (f(s)) return s; await t.sleep(30); } fail('timed out: ' + JSON.stringify(await state())); };

await stage(6, true);
let s = await until(s => s.every(e => e.st == 7));
console.log('caught', JSON.stringify(s));
s = await until(s => s.every(e => e.q > 4));
if (s.some(e => e.dead)) fail('eaten before a full turn');
if (process.argv[3]) await t.page.screenshot({ path: path.join(process.argv[3], 'sling-whirl.png') });
s = await until(s => s.every(e => e.st == 8 || e.st == 5));
console.log('thrown', JSON.stringify(s));
if (s.some(e => e.dead)) fail('a thrown ship died');
s = await until(s => s.every(e => e.st == 5));
if (s.some(e => e.dead || e.d < 45)) fail('thrown ships should end up well clear of the hole: ' + JSON.stringify(s));
console.log('clear', JSON.stringify(s));

// ---- maths enemies: every kind is taken round and thrown clear, none is eaten, no plate of its ship is bitten off ----
// The ship's own fire is switched off for this part, and every bite a hole takes out of a maths enemy is counted.
await ev(() => {
  for (const e of foes) e.dead = true;
  clearInterval(window.__fate);
  window.__bites = 0;
  window.__keep = mkNum(1, 10, 0); window.__keep.ey = 1e9;      // one number parked far above the field: the wave is never empty, so the game does not clear it under the test
  const d0 = damage;
  damage = (s, dmg, src) => { if (src) return 0; if (s.num || (s.T == HULL_T && !s.loose)) window.__bites++; return d0(s, dmg, src); };
});
const KINDS = {
  number: () => mkNum(12, W / 2, 0),
  clock: () => mkClock(5, W / 2, 0),
  fraction: () => mkFrac(3, 4, W / 2, 0),
  rings: () => mkRing([3, 4], 1, W / 2, 0),
  inequality: () => mkIneq({ iq: { lo: 5, hi: 9, ls: true, hs: true }, v: 24 }, W / 2, 0),
  'armoured ship': () => NOID.hull(12, 14, 7),
  'ringed ship': () => NOID.shell({ r: [3, 4], v: 1 }),
  'equation capsule in a shell': () => NOID.shell('eq'),
  'equation boss': () => { NOID.eq(undefined, undefined, true); const h = window.__h = mkBody('hole', W / 2, fieldY(.45), 6); h.ey = 0; boss.intro = false; boss.y = 50 + boss.core.hh; return boss.core; },
};
const mstate = () => ev(() => {
  const h = window.__h, e = window.__e, bs = boss && boss.core == e;
  h.vx = h.vy = 0; h.bx = W / 2; h.by = window.__away ? -300 : bs ? boss.y : fieldY(.45);
  for (const b of bodies) if (b != h) b.dead = true;       // the game goes on meanwhile: whatever sky the next wave brings is not part of this test
  if (e.st == 8) window.__away = true;                      // thrown: the hole steps aside, so the way back to its place is free
  const d = Math.hypot(e.x - h.x, e.y - h.y);
  if (e.st == 7) window.__far = Math.max(window.__far, d);
  return { st: e.st, dead: e.dead, far: Math.round(window.__far), off: Math.round(Math.hypot(e.gox || 0, e.goy || 0)), x: Math.round(e.x), y: Math.round(e.y),
    parts: e.hull ? e.hull.parts.filter(p => !p.dead).length : 0, bites: window.__bites, W, top: TOPY };
});
const muntil = async (f, what, ms = 12000) => { for (let i = 0; i < ms / 30; i++) { const s = await mstate(); if (f(s)) return s; await t.sleep(30); } fail('timed out, ' + what + ': ' + JSON.stringify(await mstate())); };
for (const name of Object.keys(KINDS)) {
  await ev(src => {
    for (const e of foes) if (e != window.__keep) e.dead = true;
    numQueue = []; window.__away = false; window.__far = 0;
    const e = window.__e = (0, eval)('(' + src + ')')(), h = window.__h;
    if (e.cy != null && !(boss && boss.core == e)) { e.ey = 0; e.amp = 0; e.cx = W / 2; e.cy = fieldY(.45); }
    h.cr = 0;
  }, KINDS[name].toString());
  const p0 = (await mstate()).parts;
  let m = await muntil(s => s.st == 7, name + ' should be caught');
  if (name == 'armoured ship' && process.argv[3]) { await muntil(s => s.far > 20, name + ' whirl'); await t.page.screenshot({ path: path.join(process.argv[3], 'sling-maths.png') }); }
  m = await muntil(s => s.st == 8 || s.dead, name + ' should be thrown');
  if (m.dead) fail(name + ' was eaten: ' + JSON.stringify(m));
  m = await muntil(s => (s.st == 3 && !s.off) || s.dead, name + ' should glide back to its place');
  if (m.dead || m.bites || m.parts != p0) fail(name + ' was hurt by the hole: ' + JSON.stringify({ ...m, p0 }));
  if (m.x < 0 || m.x > m.W || m.y < m.top) fail(name + ' ended up off the field: ' + JSON.stringify(m));
  console.log(name, JSON.stringify(m));
}

if (t.errors.length) fail(t.errors.join('\n'));
await t.browser.close();
console.log('slingtest ok');
