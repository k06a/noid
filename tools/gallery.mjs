// Screenshots of a list of scenes in one browser session: node tools/gallery.mjs [filter] [lang]
import { open } from './harness.mjs';
const filter = process.argv[2] || '', lang = process.argv[3] || 'en';
const scenes = {
  station: ["NOID.start(1,3,4);NOID.god();NOID.wave('station')", 5],
  dyson: ["NOID.start(1,3,5);NOID.god();NOID.wave('dyson')", 6],
  hole: ["NOID.start(2,3,3);NOID.god();NOID.wave('hole')", 6],
  binary: ["NOID.start(2,3,3);NOID.god();NOID.wave('binary')", 6],
  planet: ["NOID.start(2,3,6);NOID.god();NOID.wave('planet')", 5],
  lens: ["NOID.start(2,3,6);NOID.god();NOID.wave('lens');giveWeapon('laser')", 5],
  inv: ["NOID.start(0,6,8);NOID.god();NOID.wave('inv');giveWeapon('spread');splitBalls()", 5],
  boss0: ["NOID.start(0,2,2,0);NOID.god();NOID.boss(0);giveWeapon('twin')", 9],
  boss1: ["NOID.start(1,2,2,1);NOID.god();NOID.boss(1);giveWeapon('missile')", 7],
  boss2: ["NOID.start(2,2,2,2);NOID.god();NOID.boss(2);giveWeapon('arc')", 7],
  boss3: ["NOID.start(1,2,2,3);NOID.god();NOID.boss(3);giveWeapon('rail')", 8],
  boss4: ["NOID.start(0,2,2,4);NOID.god();NOID.boss(4);giveWeapon('plasma')", 7],
  choose: ["startRun();roundN=7;setScreen('choose')", 1.5],
  over: ["NOID.start(0,2,2);P.hp=1;hurtPlayer(50)", 4],
  pause: ["NOID.start(2,9,9);NOID.wave('belt');setTimeout(()=>{paused=true},2500)", 3.2],
  nova: ["NOID.start(0,5,6);NOID.god();NOID.wave('pincer');giveWeapon('nova')", 4.2],
};
const t = await open('dist/dev.html', { touch: false, lang, w: +(process.env.VW || 360), h: +(process.env.VH || 640), dsf: +(process.env.DSF || 2) });
await t.sleep(600);
await t.page.evaluate(() => {
  window.__bot = setInterval(() => {
    if (scrName != 'play' || paused) return;
    const b = balls.filter(b => !b.stuck && !b.hole && b.vy > 0).sort((a, b) => b.y - a.y)[0];
    if (b) inp.mx = b.x + Math.sin(performance.now() / 250) * 5;
    inp.keys.Space = 1;
  }, 16);
});
for (const [name, [js, secs]] of Object.entries(scenes)) {
  if (filter && !filter.split(',').includes(name)) continue;
  const n0 = t.errors.length;
  await t.page.evaluate(js);
  await t.sleep(secs * 1000);
  await t.shot('g-' + name);
  console.log(name, JSON.stringify(await t.page.evaluate(() => NOID.info())), [...new Set(t.errors.slice(n0))].slice(0, 2).join(' | '));
}
await t.browser.close();
