// Scripted check of the force barrier: no ball ever leaves through the bottom of the field, so keeping it in play is
// not a job. The ship is parked in a corner and never touches the ball; the hull, the barrels and the ball count must
// stay as they were. A charge of the BARRIER power-up makes the field kick the next ball that touches it.
// Needs the readable build (npm run dev -> dist/dev.html): it reaches into game internals by name.
//   node tools/barriertest.mjs [file] [folder for the screenshot]
import path from 'node:path';
import { open } from './harness.mjs';
const t = await open(process.argv[2] || 'dist/dev.html', { w: 393, h: 852, dsf: 2, touch: false });
const ev = (f, ...a) => t.page.evaluate(f, ...a);
const fail = m => { console.error(m); process.exit(1); };
await t.sleep(1000);
await ev(() => { NOID.start(0, 1, 1); });
if (process.argv[3]) {      // a picture of an ordinary wave: the ship is busy elsewhere, the ball comes back by itself
  await t.sleep(5200);
  await ev(() => { NOID.god(); P.x = W * .7; const s = ballSpeed(), b = balls[0]; b.x = W * .2; b.y = lossY() - 42; b.vx = s * .45; b.vy = s * .9; b.trail.length = 0; });
  await t.sleep(470);
  await t.page.screenshot({ path: path.join(process.argv[3], 'barrier-bounce.png') });
  await ev(() => { NOID.god(false); P.hp = P.max; });
}
await t.sleep(600);
// an empty field, the ship out of the way, and a watch on every ball: how low it got and how often the barrier turned it back
await ev(() => {
  window.__w = { low: 0, turns: 0, min: 99 };
  const bounce = barrierBounce;
  barrierBounce = b => { window.__w.turns++; bounce(b); };
  window.__hold = setInterval(() => {
    for (const e of foes) e.dead = true;
    eshots.length = 0; drops.length = 0;
    P.x = P.w / 2 + 1; P.y = padHigh();
    const w = window.__w;
    w.min = Math.min(w.min, balls.length);
    for (const b of balls) w.low = Math.max(w.low, b.y + b.r - lossY());
  }, 4);
});
const drop = () => ev(() => { const s = ballSpeed(); balls.forEach((b, i) => { b.x = W * (.3 + .1 * i); b.y = lossY() - 30; b.vx = s * .3 * (i % 2 ? -1 : 1); b.vy = s * .95; b.orb = null; b.stuck = false; }); });
const st = () => ev(() => ({ ...window.__w, balls: balls.length, hp: P.hp, max: P.max, barrels: P.barrels, lives: P.perk.revive, shield: P.shield, boost: Math.max(...balls.map(b => b.boost)), scr: NOID.screen, serving: P.serving }));

// 1. one ball, nobody catches it
const a = await st();
await ev(() => { P.barrels = 3; });
for (let i = 0; i < 6; i++) { await drop(); await t.sleep(700); }
let s = await st();
console.log('one ball', JSON.stringify(s));
if (s.turns < 6) fail('the ball should have come back off the barrier every time');
if (s.low > .01) fail('a ball got below the barrier by ' + s.low);
if (s.min < 1 || s.balls != 1) fail('the ball was lost');
if (s.hp != a.hp || s.lives != a.lives) fail('the hull paid for a ball the ship did not catch');
if (s.barrels != 3) fail('a barrel was taken away');
if (s.scr != 'play' || s.serving) fail('the game should simply go on');

// 2. several balls: all of them stay
await ev(() => { splitBalls(); window.__w.turns = 0; window.__w.min = 99; });
const n = (await st()).balls;
if (n != 3) fail('expected three balls after a split, got ' + n);
for (let i = 0; i < 5; i++) { await drop(); await t.sleep(700); }
s = await st();
console.log('three balls', JSON.stringify(s));
if (s.min < 3 || s.balls != 3) fail('an extra ball was lost');
if (s.turns < 15) fail('every ball should bounce off the barrier');

// 3. a charged barrier kicks: the charge is spent and the ball leaves boosted
await ev(() => { while (balls.length > 1) balls.pop(); P.shield = 2; });
await drop();
await t.sleep(500);
s = await st();
console.log('charged', JSON.stringify(s));
if (s.shield >= 2) fail('the charge was not spent');
if (!(s.boost > 0)) fail('a charged barrier should boost the ball');

await t.browser.close();
if (t.errors.length) { console.error([...new Set(t.errors)].join('\n')); process.exit(1); }
console.log('barrier ok');
