// Smoke test of the first-person 3D mode: start a round, jump into the cockpit, fly and shoot, come back to 2D.
//   node tools/fp3d.mjs [dist/index.html]
import { open } from './harness.mjs';
const file = process.argv[2] || 'dist/index.html';
let failed = false;
for (const [name, opt] of [['phone', { w: 390, h: 844, touch: true }], ['desktop', { w: 1280, h: 720, dsf: 1, touch: false }]]) {
  const t = await open(file, opt);
  const ev = f => t.page.evaluate(f);
  await t.sleep(1500);
  await ev(() => { NOID.god(true); NOID.start(0, 3, 2); });
  await t.sleep(1500);
  let r;
  if (opt.touch) { const w = await ev(() => NOID.size[0]); await t.tap(w - 28, 5); await t.sleep(300); r = await ev(() => NOID.screen); }      // the 3D button in the top strip
  else { await ev(() => NOID.boss(1)); await t.sleep(2500); r = await ev(() => NOID.fp()); }
  await t.sleep(1200);
  await t.shot(`fp3d-${name}-enter`);
  await ev(() => NOID.fpFire(true));
  for (let i = 0; i < 6; i++) { await t.page.keyboard.down('ArrowLeft'); await t.sleep(250); await t.page.keyboard.up('ArrowLeft'); await t.sleep(250); }
  await t.page.keyboard.press('Digit3'); await t.sleep(900);
  await t.page.keyboard.press('Digit5'); await t.sleep(900);
  await t.page.keyboard.press('Digit4'); await t.sleep(1200);
  await t.shot(`fp3d-${name}-fight`);
  const info = await ev(() => NOID.fpInfo());
  console.log(name, r, JSON.stringify(info), JSON.stringify(await ev(() => NOID.info())));
  await t.page.keyboard.press('KeyV'); await t.sleep(500);
  const back = await ev(() => NOID.screen);
  console.log(name, 'after V:', back);
  await t.browser.close();
  if (t.errors.length) { console.error([...new Set(t.errors)].join('\n')); failed = true; }
  if (r != 'fp' || !info.ok || back != 'play') { console.error(name + ': 3D mode did not run'); failed = true; }
}
if (failed) process.exit(1);
console.log('fp3d ok');
