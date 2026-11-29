// Generates the favicon, home-screen icons and the link preview with the game's own palette and
// renderer (headless Chrome, dev build), then squeezes the PNGs with zopflipng when it is installed.
//   node tools/build.mjs --dev && node tools/assets.mjs
// The results live in assets/ and are committed; tools/build.mjs copies them next to index.html.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { open, root } from './harness.mjs';

const out = path.join(root, 'assets');
fs.mkdirSync(out, { recursive: true });
const t = await open('dist/dev.html', { touch: false, w: 1200, h: 630, dsf: 1 });
await t.sleep(700);

// ---- icon: striped retro sun, the ball, the ship — 16x16, scaled without smoothing ----
const icons = await t.page.evaluate(() => {
  defSprites(`
#appIcon
.00000000000000.
0000nnnnnnnn0000
000nnonnnnnnn000
00nnonnnnnnnnn00
00mmmmmmmmmmmm00
0mmmmmmmmmmmmmm0
0000000000000000
0iiiiiiiiiiiiii0
0000000000000000
00hhhhhhhhhhhh00
0000000000000000
0000000ff0000000
000000b77b000000
0000000000000000
009bffffffffb900
.00899aaaa99800.
`);
  const sp = SP.appIcon, res = {};
  for (const [name, size, scale, solid] of [['favicon', 32, 2, 0], ['icon-180', 180, 10, 1], ['icon-512', 512, 28, 1]]) {
    const c = mkCanvas(size, size), x = c.getContext('2d');
    x.imageSmoothingEnabled = false;
    if (solid) { x.fillStyle = K['0']; x.fillRect(0, 0, size, size); }
    const d = sp.w * scale, o = (size - d) / 2;
    x.drawImage(ATLAS, sp.x, sp.y, sp.w, sp.h, o, o, d, d);
    res[name] = c.toDataURL('image/png').split(',')[1];
  }
  return res;
});
for (const [name, b64] of Object.entries(icons)) fs.writeFileSync(path.join(out, name + '.png'), Buffer.from(b64, 'base64'));

// ---- link preview, 1200x630: a staged battle under the logo ----
await t.page.evaluate(() => {
  NOID.start(2, 3, 6); NOID.god(); NOID.wave('inv');
  for (const s of solids) s.dead = true;
  for (const b of bodies) b.dead = true;
  foes.length = 0; formations.length = 0;
  waveT = -1e9; reinfLeft = 0; seekT = 1e9; banner = null;
  const cx = W / 2;
  const pl = mkBody('planet', 104, 190, 21, { sub: 1, ring: true, ey: 0, free: false });
  mkOrbit(pl, 32, 9, .5, { rock: true });
  mkSquad(pl, 46, 7, ['aimer', 'grunt', 'shielder'], -.5);
  const h = mkBody('hole', W - 112, 172, 8, { ey: 0, free: false });
  mkOrbit(h, 30, 8, -.6, { rock: true });
  mkSquad(h, 58, 9, ['diver', 'tank', 'grunt', 'charger'], .45);
  const st = mkStation(4, cx, 142, { ey: 0, ax: 0 });
  st.ey = 0;
  for (const p of st.parts) p.hp = p.max = 400;      // it has to survive long enough to pose
  mkBody('star', cx + 150, 236, 7, { sub: 0, ey: 0, free: false });
  P.barrels = 5; giveWeapon('rocket'); P.shield = 3; P.wide = 20; P.wk = 1.4;
  for (const [x, y, id] of [[cx - 96, 236, 'bx3'], [cx + 84, 222, 'rx5'], [cx - 150, 252, 'laser'], [cx + 196, 196, 'multi']]) { spawnDrop(x, y, id); drops[drops.length - 1].vy = 0; drops[drops.length - 1].vx = 0; }
  splitBalls();
  setInterval(() => { inp.mx = cx; for (const d of drops) { d.vy = 0; d.vx = 0; } }, 16);
  // the logo and the sun go on top of the sky but under the HUD-less battle
  const sky = bgDraw;
  bgDraw = () => { sky(); drawSun(round(cx), 76, 50, 2.2); };
  SCR.play.draw = () => {
    drawWorld();
    if (!logoCv) logoCv = makeLogo();
    const lw = logoCv.width * 2, lh = logoCv.height * 2;
    g.drawImage(logoCv, round(cx - lw / 2), 22, lw, lh);
    textS(T('sub'), cx, 22 + lh + 3, K.b, 1, 2);
  };
});
await t.sleep(2600);
await t.page.screenshot({ path: path.join(out, 'preview.png') });
await t.browser.close();
if (t.errors.length) { console.error([...new Set(t.errors)].join('\n')); process.exit(1); }

for (const f of fs.readdirSync(out).filter(f => f.endsWith('.png'))) {
  const p = path.join(out, f), before = fs.statSync(p).size;
  try { execFileSync('zopflipng', ['-y', '-m', p, p], { stdio: 'ignore' }); } catch { /* zopflipng not installed: keep as is */ }
  console.log(f.padEnd(14), String(before).padStart(8), '->', String(fs.statSync(p).size).padStart(8), 'bytes');
}
