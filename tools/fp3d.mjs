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
  if (opt.touch) r = await ev(() => NOID.fp());      // the button in the top strip is parked (FP3D_ENTRY), so enter through the test hook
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
  // back in again (stale targets used to crash the compass), then dive into a black hole: out the far side, and boost gets away from one
  await t.page.keyboard.press('KeyV'); await t.sleep(400);
  // The dive and the boost escape are measured on one hole pinned in place: holes drift and, in company, chase each
  // other like a three-body system, so an idling ship beside a free one may or may not be caught.
  await ev(() => { NOID.wave('hole'); }); await t.sleep(3200);
  await ev(() => NOID.fpHoleStill());
  await ev(() => NOID.fp()); await t.sleep(400);
  if (await ev(() => NOID.fpHoleAt(2.5, 0, 0))) {
    await t.sleep(600); await t.shot(`fp3d-${name}-hole`);
    let w = null;
    for (let i = 0; i < 30 && !(w = await ev(() => NOID.fpHoleInfo())).warps; i++) await t.sleep(200);
    await ev(() => NOID.fpGravTest('hole', true)); const d0 = await ev(() => NOID.fpDist('hole')); await t.sleep(1200); const d1 = await ev(() => NOID.fpDist('hole'));
    await ev(() => NOID.fpGravTest('hole', false));
    console.log(name, 'hole:', JSON.stringify(w), 'boost', d0, '->', d1);
    if (!w.warps || !(d1 > d0 + 10)) { console.error(name + ': black hole dive or boost escape failed'); failed = true; }
  } else { console.error(name + ': no hole to test'); failed = true; }
  // and the real thing: holes in motion, a pilot who keeps the nose on one at full throttle must still get in
  await t.page.keyboard.press('KeyV'); await t.sleep(400);
  await ev(() => { NOID.wave('hole'); }); await t.sleep(3200);
  await ev(() => NOID.fp()); await t.sleep(400);
  {
    const w0 = (await ev(() => NOID.fpHoleInfo()) || {}).warps || 0, sp = await ev(() => NOID.fpHoles());
    await ev(() => NOID.fpHoleAt(6, 0, 0));
    let w1 = w0, n = 0;
    for (; n < 60 && w1 == w0; n++) { await ev(() => NOID.fpChase()); await t.sleep(100); w1 = (await ev(() => NOID.fpHoleInfo())).warps; }
    console.log(name, 'moving holes, speeds', JSON.stringify(sp), 'dive after', (n * .1).toFixed(1) + 's', 'warps', w0, '->', w1);
    if (sp.length < 2 || !(w1 > w0)) { console.error(name + ': dive into a moving hole failed'); failed = true; }
  }
  await t.page.keyboard.press('KeyV'); await t.sleep(500);
  const back = await ev(() => NOID.screen);
  console.log(name, 'after V:', back);
  await t.browser.close();
  if (t.errors.length) { console.error([...new Set(t.errors)].join('\n')); failed = true; }
  if (r != 'fp' || !info.ok || back != 'play') { console.error(name + ': 3D mode did not run'); failed = true; }
}
if (failed) process.exit(1);
console.log('fp3d ok');
