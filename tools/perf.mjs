// Measures JS cost per frame (update + draw, GPU excluded) in a worst-case scene.
import { open } from './harness.mjs';
const t = await open('dist/dev.html', { touch: false, w: 1180, h: 820, dsf: 1 });
await t.sleep(600);
const res = await t.page.evaluate(async () => {
  NOID.start(0, 9, 9); NOID.god(); NOID.wave('pincer');
  mkBody('hole', W / 2, fieldY(.6), 7); mkBody('planet', 60, fieldY(.5), 12, { sub: 1 }); mkBody('star', W - 60, fieldY(.4), 8);
  P.barrels = 7; P.bmul = 5; P.bmulT = 999; P.rmul = 5; P.rmulT = 999; splitBalls(); splitBalls();
  setInterval(() => { const b = balls.filter(b => !b.stuck && b.vy > 0).sort((a, b) => b.y - a.y)[0]; if (b) inp.mx = b.x; }, 16);
  const u0 = SCR.play.update, d0 = SCR.play.draw, f0 = SCR.play.frame;
  let tu = 0, td = 0, nf = 0, mx = 0, cur = 0, maxShots = 0, maxPtc = 0;
  SCR.play.update = dt => { const a = performance.now(); u0(dt); const d = performance.now() - a; tu += d; cur += d; };
  SCR.play.frame = dt => { const a = performance.now(); f0(dt); const d = performance.now() - a; tu += d; cur += d; };
  SCR.play.draw = dt => { const a = performance.now(); d0(dt); const d = performance.now() - a; td += d; cur += d; nf++; if (cur > mx) mx = cur; cur = 0; maxShots = Math.max(maxShots, shots.length); maxPtc = Math.max(maxPtc, ptc.length); };
  await new Promise(r => setTimeout(r, 8000));
  return { frames: nf, updMs: +(tu / nf).toFixed(2), drawMs: +(td / nf).toFixed(2), worstMs: +mx.toFixed(1), maxShots, maxPtc, foes: foes.length, solids: solids.length, bodies: bodies.length };
});
console.log(JSON.stringify(res));
await t.browser.close();
if (t.errors.length) console.log([...new Set(t.errors)].slice(0, 4).join('\n'));
