// Check that a touch goes through the same bend as the picture (speed view, black hole lens, shockwave, zoom punch).
// Needs the readable build (npm run dev -> dist/dev.html): it reaches into game internals by name.
//   node tools/warptest.mjs [file] [folder for the screenshot]
// 1. the map: the scene is painted over with a ramp (green = x, then green = y), so the colour of a screen pixel
//    says which scene point is shown there; warpPt() must name the same point, all over the screen;
// 2. the taps: a rescue puzzle under a hard bend. Real touches on the places where a wrong answer, EASIER ONE
//    and the right answer are DRAWN must press exactly those, also where the old flat reading pressed something else.
import path from 'node:path';
import { open } from './harness.mjs';
const t = await open(process.argv[2] || 'dist/dev.html', { w: 393, h: 852, dsf: 2 });
const ev = (f, ...a) => t.page.evaluate(f, ...a);
const fail = m => { console.error(m); process.exit(1); };
await t.sleep(1000);
await ev(() => { NOID.god(); NOID.start(0, 1, 1); });
await t.sleep(800);
const [W, H] = await ev(() => NOID.size);
const still = { fl: 0, ab: 0, crt: 0, tint: [1, 1, 1], shake: 0, sx: 0, sy: 0, zm: 0, fov: 0, fovT: 0, turn: 0, turnT: 0, lens: [], sh: [] };

// ---- 1. the map ----
const probe = (pin, axis, per) => ev(async (pin, axis, per) => {
  NOID.warp(pin);
  const draw0 = SCR.play.draw, pres0 = PFX.present, top = 148;      // the ramp stays under the bloom threshold
  SCR.play.draw = dt => {
    draw0(dt);
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    for (let k = 0; k < per; k++) {
      const a = (axis ? scene.height : scene.width) * k / per, b = (axis ? scene.height : scene.width) * (k + 1) / per;
      const gr = axis ? g.createLinearGradient(0, a, 0, b) : g.createLinearGradient(a, 0, b, 0);
      gr.addColorStop(0, '#000'); gr.addColorStop(1, `rgb(0,${top},0)`);
      g.fillStyle = gr;
      if (axis) g.fillRect(0, a, scene.width, b - a); else g.fillRect(a, 0, b - a, scene.height);
    }
    g.restore();
    gg.save(); gg.setTransform(1, 0, 0, 1, 0, 0); gg.globalAlpha = 1; gg.globalCompositeOperation = 'source-over'; gg.fillStyle = '#000'; gg.fillRect(0, 0, glowCv.width, glowCv.height); gg.restore();
  };
  const px = await new Promise(done => {
    let n = 0;
    PFX.present = () => {
      pres0();
      if (++n < 3) return;
      const c = document.createElement('canvas'); c.width = cv.width; c.height = cv.height;
      const x = c.getContext('2d'); x.drawImage(cv, 0, 0);      // same task as the draw: the WebGL buffer is still there
      done(x.getImageData(0, 0, c.width, c.height));
    };
  });
  SCR.play.draw = draw0; PFX.present = pres0;
  const P = (axis ? H : W) / per;
  // is the hole itself or its bright ring shown here? each lens looks at the point as the bends before it left it
  const onHole = (x, y) => { const L = fxs.lens, S = fxs.sh; let on = false; fxs.sh = []; L.forEach((l, i) => { fxs.lens = L.slice(0, i); const p = warpPt(x, y); if (!l.c && Math.hypot(p.x - l.x, p.y - l.y) < l.r * 1.16 + 6) on = true; }); fxs.lens = L; fxs.sh = S; return on; };
  let n = 0, worst = 0, flat = 0, sum = 0;
  for (let y = 4; y < H - 4; y += 4) for (let x = 4; x < W - 4; x += 4) {
    const i = Math.floor(x / W * cv.width), j = Math.floor(y / H * cv.height), sx = (i + .5) / cv.width * W, sy = (j + .5) / cv.height * H;
    const [wx, wy] = NOID.warpPt(sx, sy), w = axis ? wy : wx, s = axis ? sy : sx;
    if (wx < 2 || wx > W - 2 || wy < 2 || wy > H - 2) continue;                          // off the scene: the edge is smeared
    if (onHole(sx, sy)) continue;
    if (w % P < 2.5 || w % P > P - 2.5) continue;                                         // a seam of the ramp
    const seen = px.data[(j * cv.width + i) * 4 + 1] / top * P, off = v => Math.abs(((seen - v) % P + P * 1.5) % P - P / 2);
    n++; worst = Math.max(worst, off(w)); flat = Math.max(flat, off(s)); sum += Math.abs(w - s);
  }
  NOID.warp(0);
  return { n, worst: +worst.toFixed(2), flat: +flat.toFixed(2), mean: +(sum / n).toFixed(2) };
}, pin, axis, per);
const bends = {
  none: {},
  speed: { fov: .9, fovT: .9, turn: 1, turnT: 1 },
  'speed, the other way': { fov: .5, fovT: .5, turn: -.7, turnT: -.7 },
  'zoom punch': { zx: W * .3, zy: H * .6, zm: .12 },
  'black hole': { lens: [{ x: W * .55, y: H * .45, r: 10, s: 2.2 }] },
  'a hole under a menu': { lens: [{ x: W * .55, y: H * .45, r: 10, s: 2.2, c: 1 }] },      // no disc: every point is compared, the middle too
  shockwave: { sh: [{ x: W * .4, y: H * .5, r: 60, a: 1, s: 0 }] },
  'all at once': { fov: .7, fovT: .7, turn: -1, turnT: -1, zx: W * .6, zy: H * .3, zm: .06, lens: [{ x: W * .3, y: H * .35, r: 8, s: 2.2 }, { x: W * .7, y: H * .7, r: 6, s: 1.6 }], sh: [{ x: W * .5, y: H * .55, r: 45, a: .8, s: 0 }] },
};
for (const k in bends) {
  const pin = { ...still, ...bends[k] };
  for (const axis of [0, 1]) {
    const r = await probe(pin, axis, axis ? 6 : 3);
    console.log(`map, ${k}, ${axis ? 'y' : 'x'}:`, JSON.stringify(r));
    if (r.n < 2000) fail('too few points compared');
    if (r.worst > 1.5) fail(`the touch map and the picture disagree by ${r.worst} px (${k})`);
    if (k != 'none' && !axis && r.flat < 4) fail(`the bend "${k}" moved nothing: the check is blind`);
  }
}

// ---- 2. the taps ----
const hard = { ...still, crt: 1, fov: .9, fovT: .9, turn: 1, turnT: 1, lens: [{ x: W * .5, y: H * .52, r: 7, s: 2.2 }] };
// where on the glass is the scene point (x, y) shown? the bend is smooth, so stepping back by the miss gets there
const shown = (x, y) => ev((x, y) => { let sx = x, sy = y; for (let i = 0; i < 60; i++) { const [wx, wy] = NOID.warpPt(sx, sy); sx += x - wx; sy += y - wy; } return [sx, sy]; }, x, y);
// what the flat reading (before the fix) would have pressed with the finger on (x, y): an answer's index, 'go', 'quit' or -1
const flatHit = (x, y) => ev((x, y) => {
  const ox = round((W - PZ_W) / 2), oy = pzOy(pz), inR = r => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
  if (pz.st > 1) { const [go, quit] = pzBtns(pz, ox, oy); return inR(go) ? 'go' : inR(quit) ? 'quit' : -1; }
  return pz.rects.findIndex(r => inR({ ...r, x: ox + r.x, y: oy + r.y }));
}, x, y);
const press = async (what, [x, y]) => {
  const [sx, sy] = await shown(x, y), old = await flatHit(sx, sy);
  console.log(`${what}: drawn ${Math.hypot(sx - x, sy - y).toFixed(1)} px away from its box; the flat reading would press`, old);
  await t.tap(sx, sy);
  await t.sleep(250);
  return [old, [sx, sy]];
};
await ev(pin => { paused = false; NOID.warp(pin); }, hard);
let missed = 0, shotAt = null;
for (let round = 0; round < 4; round++) {
  let info = await ev(() => NOID.pz('', 3));
  await t.sleep(900);
  const wrong = (info.a + 1) % info.at.length;
  let [old, at] = await press('a wrong answer', info.at[wrong]);
  if (old !== wrong) missed++;
  if (process.argv[3] && !round) shotAt = at;
  info = await ev(() => NOID.pzInfo());
  if (info.st != 3 || await ev(() => pz.pick) != wrong) fail('the wrong answer under the finger was not the one pressed: ' + JSON.stringify(info));
  await t.sleep(500);
  [old] = await press('EASIER ONE', info.btn[0]);
  if (old !== 'go') missed++;
  info = await ev(() => NOID.pzInfo());
  if (info.st != 0 || info.help != 1) fail('EASIER ONE under the finger was not pressed: ' + JSON.stringify(info));
  await t.sleep(900);
  [old] = await press('the right answer', info.at[info.a]);
  if (old !== info.a) missed++;
  info = await ev(() => NOID.pzInfo());
  if (info.st != 1) fail('the right answer under the finger was not pressed: ' + JSON.stringify(info));
}
console.log(`taps: 12 of 12 pressed what was drawn under them; the flat reading would have missed ${missed}`);
if (!missed) fail('the bend never moved a button out from under the finger: the check is blind');

// ---- 3. a hole under a window ----
// A real hole under a rescue puzzle: it is marked as covered, the panel is drawn whole where the black disc used to be,
// the answer drawn there is the one pressed; a hole far from the panel keeps its disc.
{
  await ev(() => { NOID.warp(0); NOID.wave('hole'); });
  await t.sleep(2500);
  const put = (x, y) => ev((x, y) => { for (const b of bodies) if (b.kind == 'hole') { b.bx = b.x = x; b.by = b.y = y; b.vx = b.vy = 0; } }, x, y);
  // the darkest and the mean brightness of the screen inside the hole's radius
  const disc = (x, y) => ev(async (x, y) => {
    const pres0 = PFX.present;
    const px = await new Promise(done => { PFX.present = () => { pres0(); const c = document.createElement('canvas'); c.width = cv.width; c.height = cv.height; const q = c.getContext('2d'); q.drawImage(cv, 0, 0); done(q.getImageData(0, 0, c.width, c.height)); }; });
    PFX.present = pres0;
    const l = fxs.lens[0], k = cv.width / W; let n = 0, sum = 0, dark = 0;
    for (let j = -l.r; j <= l.r; j += .5) for (let i = -l.r; i <= l.r; i += .5) if (i * i + j * j < (l.r - 1.5) ** 2) {
      const o = ((Math.round((y + j) * k) * cv.width) + Math.round((x + i) * k)) * 4, v = px.data[o] + px.data[o + 1] + px.data[o + 2];
      n++; sum += v; if (v < 60) dark++;
    }
    return { c: +(l.c || 0).toFixed(2), r: +l.r.toFixed(1), mean: +(sum / n).toFixed(1), dark: +(dark / n).toFixed(2) };
  }, x, y);
  await put(W * .5, 30);
  let info = await ev(() => NOID.pz('clock', 3));
  await t.sleep(900);
  const far = await disc(W * .5, 30);
  console.log('a hole away from the panel:', JSON.stringify(far));
  if (far.c || far.dark < .9) fail('a hole beside the panel lost its disc');
  const b = info.at[info.a], flat = await disc(b[0], b[1]);
  console.log('the right answer, no hole near it:', JSON.stringify(flat));
  await put(b[0], b[1]);
  await t.sleep(300);
  const under = await disc(b[0], b[1]);
  console.log('a hole under the right answer:', JSON.stringify(under));
  if (under.c != 1) fail('a hole under the panel is not marked as covered');
  if (under.mean < flat.mean * .6) fail('the hole still cuts a black disc out of the panel');
  if (process.argv[3]) await t.page.screenshot({ path: path.join(process.argv[3], 'hole-under-puzzle-iphone.png') });
  await press('the right answer, a hole under it', b);
  info = await ev(() => NOID.pzInfo());
  if (info.st != 1) fail('the answer under a covered hole was not pressed: ' + JSON.stringify(info));
  await t.sleep(400);
  await ev(() => { pz = null; });
}

// the screenshot: a puzzle over a bent world, a ring where the finger goes, a dashed box where the button used to listen
if (process.argv[3]) {
  await ev(() => { NOID.warp(0); NOID.wave('hole'); });
  await t.sleep(2500);
  await ev(pin => { for (const b of bodies) if (b.kind == 'hole') { b.bx = b.x = W * .5; b.by = b.y = H * .56; b.vx = b.vy = 0; } NOID.warp(pin); }, { fov: .6, fovT: .6, turn: .9, turnT: .9, zm: 0 });
  const info = await ev(() => NOID.pz('clock', 3));
  await t.sleep(1200);
  const b = info.at[info.a], [sx, sy] = await shown(b[0], b[1]);
  const [vx, vy] = await t.toView(sx, sy), [bx, by] = await t.toView(b[0], b[1]);
  const k = (await t.toView(1, 0))[0] - (await t.toView(0, 0))[0];
  const rc = await ev(i => pz.rects[i], info.a);
  await ev((vx, vy, bx, by, w, h) => {
    const add = css => { const d = document.createElement('div'); d.style.cssText = 'position:fixed;pointer-events:none;box-sizing:border-box;' + css; document.body.appendChild(d); };
    add(`left:${bx - w / 2}px;top:${by - h / 2}px;width:${w}px;height:${h}px;border:2px dashed #ff5a7a;border-radius:3px`);
    add(`left:${vx - 24}px;top:${vy - 24}px;width:48px;height:48px;border:2px solid #fff;border-radius:50%;box-shadow:0 0 0 2px #0008,inset 0 0 0 2px #0008`);
  }, vx, vy, bx, by, rc.w * k, rc.h * k);
  await t.sleep(200);
  await t.page.screenshot({ path: path.join(process.argv[3], 'warp-taps-iphone.png') });
  console.log('screenshot: the finger is', Math.hypot(sx - b[0], sy - b[1]).toFixed(1), 'px from the old hit box');
}
if (t.errors.length) fail('page errors:\n' + t.errors.join('\n'));
await t.browser.close();
console.log('ok');
