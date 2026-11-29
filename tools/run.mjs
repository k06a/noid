// A bot plays a real run (no god mode) and logs how it goes: node tools/run.mjs [seconds] [type or -1]
import { open } from './harness.mjs';
const secs = +(process.argv[2] || 90), type = +(process.argv[3] ?? -1);
const t = await open('dist/dev.html' + (process.argv[4] ? '#' + process.argv[4] : ''), { touch: false });
await t.sleep(600);
await t.page.evaluate(type => {
  startRun();
  if (location.hash == '#tank') { P.max = P.hp = 1e5; }
  window.__log = [];
  let lastScr = '';
  setInterval(() => {
    if (scrName != lastScr) { __log.push(Math.round(performance.now() / 100) / 10 + 's ' + scrName + ' r' + roundN + ' hp' + Math.round(P.hp) + ' score' + score + (sector ? ' ' + sector.id : '')); lastScr = scrName; }
    if (scrName == 'choose') { inp.num = type < 0 ? 1 + Math.floor(Math.random() * 3) : offers.findIndex(o => o.type == type) + 1; return; }
    if (scrName == 'loot') { if (Math.random() < .04) inp.enter = true; return; }
    if (scrName == 'clear') { inp.enter = true; return; }
    if (scrName == 'smart') { smDone(); return; }
    if (scrName != 'play') return;
    const b = balls.filter(b => !b.stuck && !b.hole && b.vy > 0).sort((a, b) => b.y - a.y)[0];
    if (b && b.y > H * .45) inp.mx = b.x + Math.sin(performance.now() / 250) * 5; else if (drops.length) inp.mx = drops[0].x;
    inp.keys.Space = 1;
  }, 16);
}, type);
for (let i = 0; i < secs / 15; i++) {
  await t.sleep(15000);
  console.log(JSON.stringify(await t.page.evaluate(() => ({ ...NOID.info(), t: Math.round(runT), w: waveT | 0 }))));
}
console.log((await t.page.evaluate(() => __log)).join('\n'));
await t.shot('run-end');
await t.browser.close();
if (t.errors.length) console.log([...new Set(t.errors)].slice(0, 5).join('\n'));
