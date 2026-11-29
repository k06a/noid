// ---------- deep-space backdrop: parallax stars + per-sector dithered nebula ----------
const bgStars = [];
let bgWarp = 0, bgWarpT = 0, bgScroll = 0, nebCv = null;
const NEB_H = 360, NEB_W = MAXW / 2, NEB_HH = NEB_H / 2;   // rendered at half size, drawn 2x
for (let i = 0; i < 190; i++)
  bgStars.push({ fx: random(), y: rnd(MAXH), z: pick([.2, .2, .2, .45, .45, 1]), c: pick(['t', 't', 'u', '6', 'f', 'v', 'e', 'j']), tw: rnd(TAU), big: chance(.04) });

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
function bgUpdate(dt) {
  bgWarp += (bgWarpT - bgWarp) * min(1, dt * 3);
  bgScroll += dt * (5 + bgWarp * 260);
  const sp = 9 + bgWarp * 520;
  for (const s of bgStars) {
    s.y += s.z * sp * dt; s.tw += dt * 3;
    if (s.y > H + 3) { s.y -= H + 6; s.fx = random(); }
  }
}
function bgDraw() {
  g.fillStyle = K['0']; g.fillRect(0, 0, W, H);
  if (nebCv) {
    const o = floor(bgScroll) % NEB_H;
    for (let y = o - NEB_H; y < H; y += NEB_H) g.drawImage(nebCv, 0, y, MAXW, NEB_H);
  }
  for (const s of bgStars) {
    const x = s.fx * W | 0, y = s.y | 0;
    if (bgWarp > .03) {
      g.fillStyle = K[s.z < .3 ? '4' : s.c];
      g.fillRect(x, y, 1, 1 + ceil(s.z * bgWarp * 26));
      continue;
    }
    if (s.z < .3) { g.fillStyle = K[sin(s.tw) > .6 ? 't' : '4']; g.fillRect(x, y, 1, 1); continue; }
    g.fillStyle = K[s.c]; g.fillRect(x, y, 1, 1);
    if (s.big && sin(s.tw * .7) > 0) { g.fillStyle = K['5']; g.fillRect(x - 1, y, 3, 1); g.fillRect(x, y - 1, 1, 3); g.fillStyle = K.v; g.fillRect(x, y, 1, 1); }
  }
}
