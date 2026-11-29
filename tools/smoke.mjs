// Boots a build in headless Chrome with touch input, starts a run, plays a few seconds; fails on any page error.
import { open } from './harness.mjs';
const file = process.argv[2] || 'dist/index.html';
const t = await open(file);
const scr = () => t.page.evaluate(() => window.NOID && window.NOID.screen);
await t.sleep(1200);
await t.shot('smoke-title');
await t.tap(90, 150);
await t.sleep(1800);
console.log('after tap:', await scr());
{ const [w, h] = await t.page.evaluate(() => window.NOID.size); await t.tap(w / 2 + 32, h - 12); }      // hangar: START
await t.sleep(700);
console.log('after start:', await scr());
await t.tap(90, 70);                       // first sector card
await t.sleep(1600);
console.log('after card:', await scr());
await t.tap(90, 150);                      // launch
const [fx, fy] = await t.toView(165, 307); // hold FIRE and swipe
await t.page.touchscreen.touchStart(fx, fy);
for (let i = 0; i < 20; i++) { await t.page.touchscreen.touchMove(fx - i * 6, fy); await t.sleep(60); }
await t.sleep(1500);
await t.page.touchscreen.touchEnd();
await t.shot('smoke-play');
const s = await scr();
await t.browser.close();
if (t.errors.length) { console.error([...new Set(t.errors)].join('\n')); process.exit(1); }
if (s != 'play') { console.error('expected to be playing, got: ' + s); process.exit(1); }
console.log('smoke ok');
