// ---------- deep-space backdrop: parallax stars + per-sector dithered nebula ----------
const bgStars = [];
let bgWarp = 0, bgWarpT = 0, bgScroll = 0, nebCv = null;
const NEB_H = 360, NEB_TW = 400, NEB_W = NEB_TW / 2, NEB_HH = NEB_H / 2;   // one tile, rendered at half size and drawn 2x
for (let i = 0; i < 520; i++)
  bgStars.push({ fx: random(), y: rnd(MAXH), z: pick([.2, .2, .2, .45, .45, 1]), c: pick(['t', 't', 'u', '6', 'f', 'v', 'e', 'j']), tw: rnd(TAU), big: chance(.04) });

const speedLines = [];
for (let i = 0; i < 44; i++) speedLines.push({ a: rnd(TAU), r: rnd(260), z: rnd(.6, 1.5) });

function bgNebula(seed) {
  const r = mulberry(seed);
  nebCv = nebCv || mkCanvas(NEB_W, NEB_HH);
  const c = nebCv.getContext('2d'), img = c.createImageData(NEB_W, NEB_HH), d = img.data;
  const sch = r.pick([['1', '2', '3'], ['1', 'c', '8'], ['1', '2', 'g'], ['1', '8', 'p'], ['1', '2', '4'], ['1', 'c', '3'], ['1', 'g', 'k']])
    .map((ch, i) => PRGB[PCH.indexOf(ch)].map((v, j) => round(lerp(PRGB[0][j], v, [.8, .55, .5][i]))));
  const s = r.i(1, 99999), f = .028 + r() * .016, rho = NEB_HH * f / TAU;
  for (let y = 0; y < NEB_HH; y++) {
    const th = y / NEB_HH * TAU, cy = cos(th) * rho, cz = sin(th) * rho;
    for (let x = 0; x < NEB_W; x++) {
      const v = fbm3(x * f, cy, cz, s, 4) + (bayer(x, y) - .5) * .05;
      const l = v < .53 ? -1 : v < .6 ? 0 : v < .69 ? 1 : 2;
      if (l < 0) continue;
      const o = (y * NEB_W + x) * 4, q = sch[l];
      d[o] = q[0]; d[o + 1] = q[1]; d[o + 2] = q[2]; d[o + 3] = 255;
    }
  }
  c.putImageData(img, 0, 0);
}
const starCount = () => clamp(round(W * H / 440), 120, bgStars.length);      // same density on a phone and on an ultrawide
function bgUpdate(dt) {
  bgWarp += (bgWarpT - bgWarp) * min(1, dt * 3);
  bgScroll += dt * (5 + bgWarp * 260);
  const sp = 9 + bgWarp * 520;
  const f = fxs.fov, tn = fxs.turn * f, ns = starCount();
  for (let i = 0; i < ns; i++) {
    const s = bgStars[i];
    s.y += s.z * sp * dt; s.tw += dt * 3;
    if (tn) { s.fx -= tn * s.z * .5 * dt; if (s.fx < 0) s.fx += 1; else if (s.fx >= 1) s.fx -= 1; }
    if (s.y > H + 3) { s.y -= H + 6; s.fx = random(); }
  }
  if (f > .03) for (const l of speedLines) {
    l.r += (26 + l.r * 2.8) * l.z * f * 1.6 * dt;
    if (l.r > hypot(W, H) * .55 + 20) { l.r = rnd(3, 24); l.a = rnd(TAU); }
  }
}
function bgDraw() {
  g.fillStyle = K['0']; g.fillRect(0, 0, W, H);
  if (nebCv) {
    const o = floor(bgScroll) % NEB_H;
    // tiles down the screen; across it every other tile is mirrored, so there is no seam at any width
    for (let x = 0, k = 0; x < W; x += NEB_TW, k++) for (let y = o - NEB_H; y < H; y += NEB_H) {
      if (k & 1) { g.save(); g.translate(x + NEB_TW, 0); g.scale(-1, 1); g.drawImage(nebCv, 0, y, NEB_TW, NEB_H); g.restore(); }
      else g.drawImage(nebCv, x, y, NEB_TW, NEB_H);
    }
  }
  for (let i = 0, ns = starCount(); i < ns; i++) {
    const s = bgStars[i], x = s.fx * W | 0, y = s.y | 0;
    if (bgWarp > .03) {
      const len = 1 + ceil(s.z * bgWarp * 26), c = K[s.z < .3 ? '4' : s.c];
      if (abs(fxs.turn) > .06) line(x, y, x + fxs.turn * len * .7, y + len, c);     // streaks lean into the turn
      else { g.fillStyle = c; g.fillRect(x, y, 1, len); }
      continue;
    }
    if (s.z < .3) { g.fillStyle = K[sin(s.tw) > .6 ? 't' : '4']; g.fillRect(x, y, 1, 1); continue; }
    g.fillStyle = K[s.c]; g.fillRect(x, y, 1, 1);
    if (s.big && sin(s.tw * .7) > 0) { g.fillStyle = K['5']; g.fillRect(x - 1, y, 3, 1); g.fillRect(x, y - 1, 1, 3); g.fillStyle = K.v; g.fillRect(x, y, 1, 1); }
  }
  const f = fxs.fov;
  if (f > .03) {                           // speed view: lines radiate from a vanishing point that slides into the turn
    const vx = W / 2 + fxs.turn * W * .34, vy = (H - 14) * .5;
    for (const l of speedLines) {
      const cx = cos(l.a), sy = sin(l.a), len = (2 + l.r * .24) * f;
      line(vx + cx * l.r, vy + sy * l.r, vx + cx * (l.r + len), vy + sy * (l.r + len), K[l.r < 50 ? '3' : l.r < 120 ? '4' : l.z > 1.2 ? 'f' : '5']);
    }
  }
}
