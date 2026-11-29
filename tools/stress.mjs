// Runs every wave archetype, every boss and every modifier in headless Chrome with a bot at the
// controls and reports page errors. node tools/stress.mjs [seconds per case]
import { open } from './harness.mjs';
const secs = +(process.argv[2] || 2.5);
const t = await open('dist/dev.html', { touch: false });
await t.sleep(600);
const cases = await t.page.evaluate(() => {
  window.__bot = setInterval(() => {
    if (scrName != 'play') return;
    const b = balls.filter(b => !b.stuck && !b.hole && b.vy > 0).sort((a, b) => b.y - a.y)[0];
    if (b) inp.mx = b.x + Math.sin(performance.now() / 250) * 5;
    inp.keys.Space = 1;
  }, 16);
  return { arch: Object.keys(ARCH), mods: MODS.length, bosses: BOSS_MAKERS.length, drops: DROP_IDS };
});
let bad = 0;
const run = async (label, js) => {
  const n0 = t.errors.length;
  await t.page.evaluate(js);
  await t.sleep(secs * 1000);
  const info = await t.page.evaluate(() => JSON.stringify(NOID.info()));
  const errs = [...new Set(t.errors.slice(n0))];
  if (errs.length) { bad++; console.log('FAIL', label, '\n  ' + errs.slice(0, 3).join('\n  ')); }
  else console.log('ok  ', label, info);
};
for (const a of cases.arch) for (const r of [1, 7])
  await run(`wave ${a} r${r}`, `NOID.start(${cases.arch.indexOf(a) % 3},3,${r});NOID.god();NOID.wave('${a}');`);
for (let m = 0; m < cases.mods; m++)
  await run(`mod ${m}`, `startRun();roundN=5;NOID.god();startRound({id:'T-${m}',type:MODS[${m}][1],lvl:5,mods:[[${m},5]],boss:0});`);
for (let b = 0; b < cases.bosses; b++) for (const r of [1, 6])
  await run(`boss ${b} r${r}`, `NOID.start(0,2,${r},${b});NOID.god();NOID.boss(${b});`);
await run('all drops', `NOID.start(2,4,3);NOID.god();${JSON.stringify(cases.drops)}.forEach((d,i)=>setTimeout(()=>{spawnDrop(P.x,padY()-20,d)},i*100));`);
await t.browser.close();
console.log(bad ? `${bad} failing case(s)` : 'stress ok');
process.exit(bad ? 1 : 0);
