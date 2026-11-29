// Interface sheets: every menu screen at a phone size, staged through the dev build's hooks.
//   node tools/build.mjs --dev && node tools/uishots.mjs <out dir> [lang] [w] [h] [only]
import fs from 'node:fs';
import path from 'node:path';
import { open } from './harness.mjs';

const out = path.resolve(process.argv[2] || 'shots/ui'), lang = process.argv[3] || 'ru';
const w = +process.argv[4] || 393, h = +process.argv[5] || 852, only = process.argv[6];
fs.mkdirSync(out, { recursive: true });
// three profiles, so the title shows its list
const seed = {
  noid_meta: { ship: 1, cleared: 7, coins: 42, zeroed: 30 }, noid_best: 48210, noid_name: 'ANTON',
  noid_s1_meta: { ship: 0, cleared: 2, coins: 5 }, noid_s1_best: 3900, noid_s1_name: 'MIRA',
  noid_s2_meta: { ship: 2, cleared: 4, coins: 17 }, noid_s2_best: 12050,
  noid_lb: [{ n: 'ANTON', s: 48210, r: 7, t: 1, d: '2026-11-29' }, { n: 'MIRA', s: 3900, r: 2, t: 0, d: '2026-11-29' }],
};
const ARTS = `meta.arts = []; for (const r of [0, 1, 1, 2, 3, 0]) addArtifact(genArtifact(r));`;
// [name, script, seconds to wait]
const LIST = [
  ['title', `setScreen('title')`, 1.2],
  ['title-delete', `setScreen('title'); ttl.del = 1;`, .5],
  ['hangar', `${ARTS} setScreen('hangar')`, .8],
  ['rename', `setScreen('rename')`, .5],
  ['choose', `startRun(); roundN = 3; setScreen('choose')`, 1.4],
  ['pause', `NOID.start(0, 2, 2); NOID.god(); setTimeout(() => { paused = true; }, 900)`, 1.5],
  ['puzzle', `NOID.start(0, 2, 2); NOID.god(); setTimeout(() => NOID.pz(), 700)`, 1.6],
  ['clear', `NOID.start(0, 2, 2); score = 5120; setScreen('clear')`, 2.2],
  ['over', `NOID.start(0, 2, 2); score = 0; setScreen('over')`, 1.4],
  ['board', `setScreen('board')`, .5],
  ['notes', `showNotes(false, 'title')`, .5],
  ['over-name', `NOID.start(0, 2, 2); score = 99999; setScreen('over')`, 1.4],
  ['loot', `NOID.start(0, 3, 4); NOID.god(); NOID.loot([1, 3]); setTimeout(() => { inp.enter = true; }, 700); setTimeout(() => { inp.enter = true; }, 3200);`, 6.3],
  ['title-update', `update = { version: 'V0.40.0', notes: NOTES.slice(0, 2) }; setScreen('title')`, .6],
  ['notes-update', `update = { version: 'V0.40.0', notes: NOTES.slice(0, 2) }; showNotes(true, 'title')`, .5],
  ['smart', `startRun(); NOID.smart([12, 9])`, 1.2],
  ['smart-out', `startRun(); NOID.smart([12, 9]); sm.st = 2; sm.t = 1`, .6],
  ['lang', `setScreen('title'); langOpen()`, .8],
];
if (process.env.FULL) Object.assign(seed, { noid_s3_meta: { ship: 3, cleared: 9, coins: 120 }, noid_s3_name: 'MAXIMILI', noid_s3_best: 990000, noid_s4_meta: { ship: 0, cleared: 1, coins: 0 } });      // all five saves
const t = await open('dist/dev.html', { touch: true, w, h, dsf: 2, lang, seed });
await t.sleep(900);
for (const [name, js, secs] of LIST) {
  if (only && !name.includes(only)) continue;
  await t.page.evaluate(`{ update = null; if (typeof langUp != 'undefined') langUp = false; if (typeof pz != 'undefined') pz = null; paused = false; ${js} }`);
  await t.sleep(secs * 1000);
  await t.page.screenshot({ path: path.join(out, name + '.png') });
  console.log(name);
}
await t.browser.close();
if (t.errors.length) { console.error([...new Set(t.errors)].join('\n')); process.exit(1); }
