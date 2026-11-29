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
  inv: ["NOID.start(0,6,8);NOID.god();NOID.wave('inv');giveWeapon('arrow');P.barrels=5;splitBalls()", 5],
  boss0: ["NOID.start(0,2,2,0);NOID.god();NOID.boss(0);giveWeapon('rocket');P.barrels=4", 9],
  boss1: ["NOID.start(1,2,2,1);NOID.god();NOID.boss(1);giveWeapon('swarm');P.barrels=6", 7],
  boss2: ["NOID.start(2,2,2,2);NOID.god();NOID.boss(2);giveWeapon('arc')", 7],
  boss3: ["NOID.start(1,2,2,3);NOID.god();NOID.boss(3);giveWeapon('rail')", 8],
  boss4: ["NOID.start(0,2,2,4);NOID.god();NOID.boss(4);giveWeapon('cluster');P.barrels=6", 7],
  choose: ["startRun();roundN=7;setScreen('choose')", 1.5],
  over: ["NOID.god(false);NOID.start(0,2,2);score=4250;P.hp=1;hurtPlayer(50)", 5],
  over2: ["inp.chars='NEO';inp.enter=true", 1.2],
  board: ["lbAdd('ZED',9120,4,1);lbAdd('KAI',1200,1,2);inp.typing=false;setScreen('board')", 1],
  pause: ["NOID.start(2,9,9);NOID.wave('belt');setTimeout(()=>{paused=true},2500)", 3.2],
  guns: ["NOID.start(0,4,5);NOID.god();NOID.wave('pincer');P.barrels=4;P.bmul=3;P.bmulT=99;P.rmul=3;P.rmulT=99;['bx3','bp2','rx5','arrow','rico','cluster'].forEach((d,i)=>spawnDrop(30+i*24,60,d))", 2.2],
  rico: ["NOID.start(1,4,5);NOID.god();NOID.wave('station');giveWeapon('rico');P.barrels=6", 3.5],
  clash: ["NOID.start(2,3,5);NOID.god();NOID.wave('clash')", 9],
  squad: ["NOID.start(2,3,5);NOID.god();window.__nofire=1;NOID.wave('planet')", 5],
  fov: ["NOID.start(0,4,5);NOID.god();NOID.wave('inv');P.rmul=5;P.rmulT=99;P.barrels=4;window.__sweep=1", 3],
  foes: ["NOID.start(0,6,6);NOID.god();NOID.wave('inv');['seeker','shielder','spinner','thief','charger','healer'].forEach((k,i)=>{const e=mkFoe(k,20+i*28,150,{cy:150});e.st=5;e.tx=20+i*28;e.ty=150;e.tt=99;e.ey=0});autoFire=false", 1.5],
  hangar: ["meta.cleared=4;for(let i=0;i<14;i++)addArtifact(genArtifact(Math.min(4,i%6)));shipSlots(0)[0]=meta.arts[2].id;shipSlots(0)[1]=meta.arts[9].id;setScreen('hangar');hg.sel=meta.arts[10].id", 1.2],
  arc: ["NOID.start(0,6,7);NOID.god();NOID.wave('swarm');giveWeapon('arc');P.barrels=4;window.__arc=1", 3.2],
  nova: ["NOID.start(0,5,6);NOID.god();NOID.wave('pincer');giveWeapon('nova')", 4.2],
};
const t = await open('dist/dev.html', { touch: false, lang, w: +(process.env.VW || 360), h: +(process.env.VH || 640), dsf: +(process.env.DSF || 2) });
await t.sleep(600);
await t.page.evaluate(() => {
  window.__bot = setInterval(() => {
    if (scrName != 'play' || paused) return;
    const b = balls.filter(b => !b.stuck && !b.hole && b.vy > 0).sort((a, b) => b.y - a.y)[0];
    if (window.__sweep) inp.mx = W / 2 + Math.sin(performance.now() / 400) * (W / 2 - 20); else if (b) inp.mx = b.x + Math.sin(performance.now() / 250) * 5;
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
