// README screenshots at iPhone and iPad screen sizes, staged through the debug hooks of the dev build.
//   node tools/build.mjs --dev && node tools/screens.mjs
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { open, root } from './harness.mjs';

const out = path.join(root, 'assets', 'screens');
fs.mkdirSync(out, { recursive: true });

const BOT = `window.__bot = window.__bot || setInterval(() => {
  if (scrName != 'play' || paused || window.__pin) return;
  const b = balls.filter(b => !b.stuck && b.vy > 0).sort((a, b) => b.y - a.y)[0];
  if (b) inp.mx = b.x + Math.sin(performance.now() / 250) * 5;
}, 16);`;
const DEMO_ARTS = `meta.cleared = 6; meta.arts = []; meta.eq = [];
  for (const r of [0, 1, 1, 2, 3, 0, 2, 4, 1, 3, 2, 0]) addArtifact(genArtifact(r));
  shipSlots(0)[0] = meta.arts[4].id; shipSlots(0)[1] = meta.arts[6].id;`;

// a laser caught by a black hole's photon ring: it winds round three times and cuts the squadrons on those orbits
// (two extra squadrons and tougher hulls, so the cut is still in progress when the shutter clicks)
const HOLE_SCENE = (off, barrels) => `NOID.start(2, 3, 5); NOID.god(); NOID.wave('hole');
  for (let i = 0; i < 3; i++) giveWeapon('laser');
  P.barrels = ${barrels}; autoFire = true;
  { const h = bodies.find(b => b.kind == 'hole'); mkSquad(h, 41, 8, squadKinds(), .5); mkSquad(h, 27, 5, squadKinds(), -.7); }
  for (const e of solids) if (e.hp && !e.inv) e.hp = e.max = (e.max || e.hp) * 9;
  window.__pin = setInterval(() => { const h = bodies.find(b => b.kind == 'hole'); if (h) inp.mx = h.x + ${off}; if (P.wpn) P.wpn.ammo = P.wpn.max; P.inv = 0; }, 16);`;

// [file, script to run in the page, seconds to wait before the shot]
const PHONE = [
  ['iphone-title', ``, 1.4],
  ['iphone-hangar', `${DEMO_ARTS} setScreen('hangar');`, 1],
  ['iphone-blackhole', `${HOLE_SCENE(16, 2)}`, 1.7],
  ['iphone-dyson', `NOID.start(1, 3, 6); NOID.god(); NOID.wave('dyson'); giveWeapon('swarm'); P.barrels = 3; P.droneT = 20;`, 4.5],
  ['iphone-boss', `NOID.start(0, 2, 2, 0); NOID.god(); NOID.boss(0); giveWeapon('swarm'); P.barrels = 4;`, 9],
  ['iphone-loot', `NOID.start(0, 3, 4); NOID.god(); NOID.loot([1, 3, 4]); setTimeout(() => { inp.enter = true; }, 700); setTimeout(() => { inp.enter = true; }, 3200);`, 6.3],
];
const PAD_WIDE = [
  ['ipad-blackhole', HOLE_SCENE(20, 4), 1.7],
  ['ipad-station', `NOID.start(1, 4, 6); NOID.god(); NOID.wave('station'); for (const st of stations) for (const p of st.parts) if (p.K.core) p.hp = p.max = 60; giveWeapon('rocket'); P.barrels = 3;`, 3.4],
  ['ipad-sectors', `startRun(); roundN = 7; setScreen('choose');`, 1.6],
];
const PAD_TALL = [
  ['ipad-planet', `NOID.start(2, 4, 6); NOID.god(); NOID.wave('planet'); giveWeapon('arrow'); P.barrels = 5;`, 4.2],
];

const only = process.argv[2];      // optional: retake just the shots whose name contains this
async function shoot(list, w, h, dsf) {
  list = only ? list.filter(q => q[0].includes(only)) : list;
  if (!list.length) return;
  const t = await open('dist/dev.html', { touch: false, w, h, dsf, lang: 'en' });
  await t.sleep(700);
  await t.page.evaluate(BOT);
  for (const [name, js, secs] of list) {
    await t.page.evaluate(`{ godMode = false; clearInterval(window.__pin); window.__pin = 0; ${js} }`);
    await t.sleep(secs * 1000);
    // wait for a calm frame: no banner, no flash / zoom / aberration burst in progress
    for (let i = 0; i < 60; i++) {
      if (await t.page.evaluate(() => scrName != 'play' || (fxs.ab < .15 && fxs.zm < .005 && fxs.fl < .03 && fxs.fov < .08 && fxs.shake < .3 && !banner))) break;
      await t.sleep(80);
    }
    await t.page.screenshot({ path: path.join(out, name + '.png') });
    console.log(name, `${w * dsf}x${h * dsf}`);
  }
  await t.browser.close();
  if (t.errors.length) { console.error([...new Set(t.errors)].join('\n')); process.exit(1); }
}
await shoot(PHONE, 393, 852, 2);          // iPhone 15 / 16
await shoot(PAD_WIDE, 1194, 834, 1);      // iPad Pro 11", landscape
await shoot(PAD_TALL, 834, 1194, 1);      // iPad Pro 11", portrait

for (const f of fs.readdirSync(out).filter(f => f.endsWith('.png') && (!only || f.includes(only)))) {
  const p = path.join(out, f), before = fs.statSync(p).size;
  try { execFileSync('zopflipng', ['-y', p, p], { stdio: 'ignore' }); } catch { /* not installed: keep as is */ }
  console.log(f.padEnd(22), String(before).padStart(8), '->', String(fs.statSync(p).size).padStart(8));
}
