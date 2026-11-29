// One sheet with every gun-upgrade plate: the old maths-sign look next to the new picture. node tools/lootsheet.mjs [en|ru]
import { open } from './harness.mjs';
const lang = process.argv[2] || 'ru';
const t = await open('dist/dev.html', { w: 390, h: 650, lang });
await t.sleep(800);
await t.page.evaluate(ru => {
  const cv = document.createElement('canvas'), S = 3; cv.width = 130 * S; cv.height = 214 * S;
  cv.style.cssText = 'position:fixed;left:0;top:0;width:390px;height:642px;z-index:99;image-rendering:pixelated';
  document.body.appendChild(cv);
  const g0 = g; g = cv.getContext('2d'); g.imageSmoothingEnabled = false; g.scale(S, S);
  g.fillStyle = K['0']; g.fillRect(0, 0, 130, 214);
  const old = { bp: ['+', 'r'], bx: ['×', 'm'], rx: ['»', 'i'] };
  const rows = [['bp', ru ? 'СТВОЛЫ НАВСЕГДА' : 'BARRELS FOR GOOD', [1, 2, 3]], ['bx', ru ? 'СТВОЛЫ, МНОЖИТЕЛЬ' : 'BARRELS MULTIPLIED', [2, 3, 5]], ['rx', ru ? 'ТЕМП ОГНЯ' : 'FIRE RATE', [2, 3, 5]]];
  text(ru ? 'БЫЛО' : 'BEFORE', 34, 4, K.t, 1); text(ru ? 'СТАЛО' : 'NOW', 97, 4, K.t, 1);
  g.fillStyle = K['3']; g.fillRect(65, 2, 1, 202);
  rows.forEach(([k, name, ns], r) => {
    const y = 18 + r * 64, [sg, oc] = old[k];
    text(name, 65, y, K[GUN_COL[k]], 1);
    ns.forEach((n, i) => {                             // drops in the field
      const x = 14 + i * 20;
      panel(x - 8, y + 12, 17, 12, K[oc], K['1']); text(sg + n, x + .5, y + 14, K[oc], 1);
      gunPlate(k, 77 + i * 20, y + 18, n, 0);
    });
    // inside an equation, at the boss's size, then in the HUD
    g.save(); g.translate(8, y + 40); g.scale(2, 2); panel(-2, -6, 13, 12, K[oc], K['1']); text(sg, 4.5, -4, K[oc], 1); g.restore();
    text('+4', 32, y + 30, K.u, 0, 3);
    g.save(); g.translate(79, y + 40); g.scale(2, 2); gunPlate(k, 0, 0, null, 0); g.restore();
    text('+4', 95, y + 30, K.u, 0, 3);
    text(sg + 3, 34, y + 53, K[oc], 1);
    gunPic(k, 91, y + 56.5, K[GUN_COL[k]]); text(3, 96, y + 53, K[GUN_COL[k]]);
  });
  g = g0;
}, lang == 'ru');
await t.sleep(200);
await t.page.screenshot({ path: 'shots/loot-signs-' + lang + '.png', clip: { x: 0, y: 0, width: 390, height: 642 } });
if (t.errors.length) { console.log(t.errors.join('\n')); process.exitCode = 1; }
await t.browser.close();
