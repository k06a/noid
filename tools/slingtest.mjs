// Scripted check of the gravity assist: a black hole whirls a ship round itself, then eats it or throws it clear.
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
// one still hole in mid-field and a ring of grunts dropped on its edge; `fate` forces the outcome (null = let the pass decide)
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
  if (fate !== null) window.__fate = setInterval(() => { for (const e of window.__f) { if (e.st == 7) e.gf = fate; if (fate) e.sh = 1e6; e.md = Math.max(e.md || 0, Math.hypot(e.x - h.x, e.y - h.y)); } }, 10);      // shielded: the ship's own fire must not decide the test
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

await ev(() => clearInterval(window.__fate));
await stage(5, false);
await until(s => s.every(e => e.st == 7));
s = await until(s => s.every(e => e.dead));
console.log('eaten', s.length);
if (t.errors.length) fail(t.errors.join('\n'));
await t.browser.close();
console.log('slingtest ok');
