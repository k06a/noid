// ---------- canvases, palette, sprite atlas, pixel primitives ----------
// logical size of the play field in art pixels: never less than 180 x 300, and it grows in either
// direction to fill whatever screen it is given (the 960 cap only guards against absurd strips)
let W = 180, H = 320, SCALE = 3;
// HR: real pixels per art pixel in the scene canvas. 1 for the pixel font; 2..4 while a language written with the
// system font is on (or the language list is open), so its letters have the pixels they need. All drawing still
// happens in art pixels: frame() sets the scale once, and a sprite or a rectangle simply covers HR x HR real pixels.
let HR = 1, hiRes = () => false;
// MIR: the layout is mirrored (right-to-left languages). See mirOn().
let MIR = false;
const MINW = 180, MINH = 300, MAXW = 960, MAXH = 960;
const cv = document.getElementById('c');
function mkCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
const scene = mkCanvas(W, H), glowCv = mkCanvas(W, H);
let g = scene.getContext('2d'), gg = glowCv.getContext('2d');

// 33-colour retro-futurist palette; sprites reference colours by one character
const PCH = '0123456789abcdefghijklmnopqrstuvw';
const K = {}, PRGB = [];
[
  '05040c', '0e0b1f', '1b1436', '2e2157', '4a3380', '7b4fc9', 'b388ff', 'f4ecff', // 0-7 void .. violet .. white
  '0b3b4a', '0f6b78', '17b3a8', '5ff2d6',                                         // 8-b teal
  '12305e', '2463c9', '49b6ff', 'c9f1ff',                                         // c-f blue
  '5a1238', 'a31a52', 'ff2e7a', 'ff8fb8',                                         // g-j pink
  '6b2a12', 'c9501a', 'ff8a1f', 'ffd23f', 'fff4b8',                               // k-o orange .. cream
  '1d4a22', '3c9a3a', '9be04a',                                                   // p-r green
  '3a3550', '6e6a8a', 'a9a6c4', 'e3e0f2',                                         // s-v steel .. hull white
  '000000',                                                                       // w
].forEach((h, i) => {
  K[PCH[i]] = '#' + h;
  PRGB.push([parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4), 16)]);
});

function resize() {
  const cs = getComputedStyle(document.body);
  const vw = max(50, innerWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight));
  const vh = max(50, innerHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom));
  // one art pixel = k css pixels, chosen so that the field is at least MINW x MINH and fills the screen
  const k = min(vw / MINW, vh / MINH);
  const w = clamp(floor(vw / k + .01), MINW, MAXW), h = clamp(floor(vh / k + .01), MINH, MAXH);
  SCALE = min(vw / w, vh / h);
  const dpr = min(devicePixelRatio || 1, 2, sqrt(2.4e6 / (w * h * SCALE * SCALE)));
  cv.style.width = round(w * SCALE) + 'px';
  cv.style.height = round(h * SCALE) + 'px';
  const bw = round(w * SCALE * dpr), bh = round(h * SCALE * dpr);
  if (cv.width != bw || cv.height != bh) { cv.width = bw; cv.height = bh; }
  const hr = hiRes() ? clamp(ceil(SCALE * dpr - .3), 2, 4) : 1;
  if (w != W || h != H || hr != HR || scene.width != w * hr || scene.height != h * hr) {
    const dw = w - W;
    W = w; H = h; HR = hr;
    scene.width = w * hr; scene.height = h * hr;
    glowCv.width = w; glowCv.height = h;
    g.setTransform(hr, 0, 0, hr, 0, 0);
    if (dw && typeof worldShift == 'function') worldShift(dw / 2);
  }
  g.imageSmoothingEnabled = gg.imageSmoothingEnabled = false;
  if (typeof PFX != 'undefined') PFX.resize();
}

// Right-to-left languages: the layout is drawn mirrored, so what was on the left is on the right. Between mirOn()
// and mirOff() every shape, sprite and hit test is flipped about the middle of the screen; text() keeps its letters
// the right way round and swaps left and right alignment. The game world is never drawn mirrored, and neither is
// anything mathematical (number lines, graphs, formulas): only menus, the HUD and the order of the controls.
function mirOn() {
  if (!RTL || MIR) return;
  MIR = true;
  g.save(); g.translate(W, 0); g.scale(-1, 1);
  gg.save(); gg.translate(W, 0); gg.scale(-1, 1);
}
// where a thing at x, w wide, goes on a screen that is not drawn mirrored but should still follow the language
const mx = (x, w = 0) => RTL ? W - x - w : x;
function mirOff() { if (MIR) { MIR = false; g.restore(); gg.restore(); } }
// a canvas for things drawn once and blitted later: as fine as the scene, so system-font text on it stays sharp.
// Draw it with g.drawImage(c, x, y, w, h).
function mkCanvasHR(w, h) { const c = mkCanvas(w * HR, h * HR), x = c.getContext('2d'); x.scale(HR, HR); x.imageSmoothingEnabled = false; return c; }

// ---- sprite atlas ----
const ATLAS = mkCanvas(512, 512), ATLASW = mkCanvas(512, 512);
const AG = ATLAS.getContext('2d'), AWG = ATLASW.getContext('2d');
let atX = 0, atY = 0, atRow = 0;
const SP = {}, SPSRC = {};

function addSprite(name, frames) {
  const h = frames[0].length, w = frames[0][0].length, n = frames.length;
  if (atX + w * n > 512) { atX = 0; atY += atRow + 1; atRow = 0; }
  const img = AG.createImageData(w * n, h), d = img.data;
  const wh = AWG.createImageData(w * n, h), dw = wh.data;
  for (let f = 0; f < n; f++) for (let y = 0; y < h; y++) {
    const row = frames[f][y];
    for (let x = 0; x < w; x++) {
      const ci = PCH.indexOf(row[x]);
      if (ci < 0) continue;
      const o = (y * w * n + f * w + x) * 4, c = PRGB[ci];
      d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255;
      dw[o] = dw[o + 1] = dw[o + 2] = dw[o + 3] = 255;
    }
  }
  AG.putImageData(img, atX, atY);
  AWG.putImageData(wh, atX, atY);
  SP[name] = { x: atX, y: atY, w, h, n };
  SPSRC[name] = frames;
  atX += w * n + 1; atRow = max(atRow, h);
}

// Sprite sheet text format:
//   #name [mode]      mode: m = mirror (shared centre column), M = mirror, q/Q = same but both axes
//   rows…             several frames side by side, separated by a space
function defSprites(src) {
  let name = null, mode = '', rows = [];
  const mir = (s, shared) => s + [...s].reverse().slice(shared ? 1 : 0).join('');
  const flush = () => {
    if (!name) return;
    const nf = rows[0].split(' ').length, frames = [];
    if (rows.some(r => r.length != rows[0].length)) console.warn('sprite ' + name + ': ragged rows');
    for (let f = 0; f < nf; f++) {
      let fr = rows.map(r => r.split(' ')[f]);
      if (mode == 'm' || mode == 'q') fr = fr.map(s => mir(s, true));
      if (mode == 'M' || mode == 'Q') fr = fr.map(s => mir(s, false));
      if (mode == 'q') fr = fr.concat(fr.slice(0, -1).reverse());
      if (mode == 'Q') fr = fr.concat(fr.slice().reverse());
      frames.push(fr);
    }
    addSprite(name, frames);
    name = null; rows = [];
  };
  for (const ln of src.split('\n')) {
    const t = ln.trim();
    if (t[0] == '#') { flush(); const p = t.slice(1).split(/\s+/); name = p[0]; mode = p[1] || ''; }
    else if (t) rows.push(t);
  }
  flush();
}
// palette-swapped copy: recolor('eGruntP','eGrunt','9g ah bi')
function recolor(name, from, map) {
  const m = {};
  for (const p of map.split(' ')) m[p[0]] = p[1];
  addSprite(name, SPSRC[from].map(fr => fr.map(r => [...r].map(c => m[c] || c).join(''))));
}
function transposed(name, from) {
  addSprite(name, SPSRC[from].map(fr => [...fr[0]].map((_, x) => fr.map(r => r[x]).join(''))));
}

// centred sprite
function spr(n, x, y, f = 0, G = g) {
  const s = SP[n];
  G.drawImage(ATLAS, s.x + (f % s.n) * s.w, s.y, s.w, s.h, round(x - s.w / 2), round(y - s.h / 2), s.w, s.h);
}
// white silhouette (hit flash)
function sprW(n, x, y, f = 0) {
  const s = SP[n];
  g.drawImage(ATLASW, s.x + (f % s.n) * s.w, s.y, s.w, s.h, round(x - s.w / 2), round(y - s.h / 2), s.w, s.h);
}
// top-left anchored
function sprTL(n, x, y, f = 0) {
  const s = SP[n];
  g.drawImage(ATLAS, s.x + (f % s.n) * s.w, s.y, s.w, s.h, round(x), round(y), s.w, s.h);
}

// ---- pixel-perfect primitives (no anti-aliasing anywhere) ----
function rect(x, y, w, h, c) { g.fillStyle = c; g.fillRect(round(x), round(y), w, h); }
function px(x, y, c) { g.fillStyle = c; g.fillRect(round(x), round(y), 1, 1); }
function disc(x, y, r, c, G = g) {
  G.fillStyle = c; x = round(x); y = round(y);
  const ri = floor(r);
  for (let dy = -ri; dy <= ri; dy++) {
    const w = floor(sqrt(r * r - dy * dy) + .35);
    G.fillRect(x - w, y + dy, 2 * w + 1, 1);
  }
}
function circ(x, y, r, c, G = g) {
  G.fillStyle = c; x = round(x); y = round(y); r = round(r);
  if (r < 1) { G.fillRect(x, y, 1, 1); return; }
  let dx = r, dy = 0, e = 1 - r;
  while (dx >= dy) {
    G.fillRect(x + dx, y + dy, 1, 1); G.fillRect(x - dx, y + dy, 1, 1);
    G.fillRect(x + dx, y - dy, 1, 1); G.fillRect(x - dx, y - dy, 1, 1);
    G.fillRect(x + dy, y + dx, 1, 1); G.fillRect(x - dy, y + dx, 1, 1);
    G.fillRect(x + dy, y - dx, 1, 1); G.fillRect(x - dy, y - dx, 1, 1);
    dy++;
    if (e < 0) e += 2 * dy + 1; else { dx--; e += 2 * (dy - dx) + 1; }
  }
}
function line(x0, y0, x1, y1, c, G = g) {
  G.fillStyle = c;
  x0 = round(x0); y0 = round(y0); x1 = round(x1); y1 = round(y1);
  const dx = abs(x1 - x0), dy = -abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let e = dx + dy;
  for (let n = 0; n < 700; n++) {
    G.fillRect(x0, y0, 1, 1);
    if (x0 == x1 && y0 == y1) break;
    const e2 = 2 * e;
    if (e2 >= dy) { e += dy; x0 += sx; }
    if (e2 <= dx) { e += dx; y0 += sy; }
  }
}
// dotted circle (gravity wells, lattices)
function dots(x, y, r, c, n, ph = 0) {
  g.fillStyle = c;
  for (let i = 0; i < n; i++) {
    const a = ph + i * TAU / n;
    g.fillRect(round(x + cos(a) * r), round(y + sin(a) * r), 1, 1);
  }
}
// additive halo on the glow layer (feeds the bloom pass)
function glow(x, y, r, c, a = 1) {
  gg.globalAlpha = a;
  disc(x, y, r, c, gg);
  gg.globalAlpha = 1;
}
function glowRect(x, y, w, h, c, a = 1) {
  gg.globalAlpha = a; gg.fillStyle = c; gg.fillRect(round(x), round(y), w, h); gg.globalAlpha = 1;
}
// UI panel with clipped corners
function panel(x, y, w, h, border, fill) {
  x = round(x); y = round(y);
  if (fill) { g.fillStyle = fill; g.fillRect(x + 1, y + 1, w - 2, h - 2); }
  g.fillStyle = border;
  g.fillRect(x + 2, y, w - 4, 1); g.fillRect(x + 2, y + h - 1, w - 4, 1);
  g.fillRect(x, y + 2, 1, h - 4); g.fillRect(x + w - 1, y + 2, 1, h - 4);
  g.fillRect(x + 1, y + 1, 1, 1); g.fillRect(x + w - 2, y + 1, 1, 1);
  g.fillRect(x + 1, y + h - 2, 1, 1); g.fillRect(x + w - 2, y + h - 2, 1, 1);
}
