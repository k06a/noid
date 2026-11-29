// ---------- main loop, screen switching, title screen ----------
const SCR = {};
let scr = null, scrName = '', scrT = 0;
let timeNow = 0, frameDt = 0, gameSpeed = 1, hitStop = 0;
const STEP = 1 / 120;
let stepAcc = 0, lastT = 0;
const VERSION = '__VERSION__';

function setScreen(n, arg) {
  scr = SCR[n]; scrName = n; scrT = 0;
  fireBtns = [];
  if (scr.enter) scr.enter(arg);
}
function frame(t) {
  requestAnimationFrame(frame);
  const dt = min(.05, (t - lastT) / 1000 || 0);
  lastT = t; frameDt = dt; timeNow += dt;
  inputPoll();
  if (scr.frame) scr.frame(dt);
  let sdt = dt;
  if (hitStop > 0) { hitStop -= dt; sdt = 0; }
  stepAcc += sdt * gameSpeed;
  let n = 0;
  while (stepAcc >= STEP && n++ < 10) { if (scr.update) scr.update(STEP); stepAcc -= STEP; }
  if (n > 10) stepAcc = 0;
  scrT += dt;
  fxUpdate(dt);
  bgUpdate(dt);
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  gg.setTransform(1, 0, 0, 1, 0, 0);
  gg.globalCompositeOperation = 'source-over'; gg.globalAlpha = 1;
  gg.fillStyle = '#000'; gg.fillRect(0, 0, W, H);
  gg.globalCompositeOperation = 'lighter';
  fxs.lens.length = 0;
  scr.draw(dt);
  PFX.present();
  inputEnd();
}

// small UI button, returns true when tapped (or its hotkey fired)
function button(x, y, w, h, label, col = K.b, hot = false) {
  const hit = tapped(x, y, w, h) || hot;
  panel(x, y, w, h, col, K['1']);
  text(label, x + w / 2, y + (h - 7) / 2, col, 1);
  if (hit) sfx('click');
  return hit;
}

// ---- logo: geometric letters, chrome gradient, rendered once ----
let logoCv = null;
function makeLogo() {
  const lh = 36, sw = 9, lw = 30, gap = 6;
  const w = lw * 3 + sw + gap * 3;
  const c = mkCanvas(w + 6, lh + 8), x = c.getContext('2d');
  x.translate(3, 2);
  x.fillStyle = x.strokeStyle = '#fff';
  x.lineWidth = sw; x.lineJoin = 'round';
  // N
  x.fillRect(0, 0, sw, lh); x.fillRect(lw - sw, 0, sw, lh);
  x.beginPath(); x.moveTo(0, 0); x.lineTo(sw, 0); x.lineTo(lw, lh); x.lineTo(lw - sw, lh); x.fill();
  // O
  let ox = lw + gap;
  {
    const l = ox + sw / 2, t = sw / 2, r = l + lw - sw, b = t + lh - sw, q = 10;
    x.beginPath(); x.moveTo(l + q, t); x.arcTo(r, t, r, b, q); x.arcTo(r, b, l, b, q); x.arcTo(l, b, l, t, q); x.arcTo(l, t, r, t, q); x.closePath(); x.stroke();
  }
  // I
  ox += lw + gap;
  x.fillRect(ox, 0, sw, lh);
  // D
  ox += sw + gap;
  x.fillRect(ox, 0, sw, lh);
  x.beginPath();
  x.moveTo(ox + sw / 2, sw / 2); x.lineTo(ox + lw - 15, sw / 2);
  x.arcTo(ox + lw - sw / 2, sw / 2, ox + lw - sw / 2, lh / 2, 12);
  x.arcTo(ox + lw - sw / 2, lh - sw / 2, ox + lw - 15, lh - sw / 2, 12);
  x.lineTo(ox + sw / 2, lh - sw / 2); x.stroke();
  // threshold to hard pixels, then paint chrome
  const cw = c.width, ch = c.height, img = x.getImageData(0, 0, cw, ch), d = img.data;
  const m = new Uint8Array(cw * ch);
  for (let i = 0; i < cw * ch; i++) m[i] = d[i * 4 + 3] > 120 ? 1 : 0;
  const top = 'vffeeddc', bot = 'ghhiimmnno';
  const at = (X, Y) => X >= 0 && Y >= 0 && X < cw && Y < ch && m[Y * cw + X];
  for (let Y = 0; Y < ch; Y++) for (let X = 0; X < cw; X++) {
    const o = (Y * cw + X) * 4;
    let col = null;
    if (m[Y * cw + X]) {
      const t = (Y - 2) / lh, dz = (bayer(X, Y) - .5) * .9;
      if (abs(t - .5) < .03) col = '7';
      else if (t < .5) col = top[clamp(floor(t * 2 * top.length + dz), 0, top.length - 1)];
      else col = bot[clamp(floor((t - .5) * 2 * bot.length + dz), 0, bot.length - 1)];
    } else if (at(X - 1, Y) || at(X + 1, Y) || at(X, Y - 1) || at(X, Y + 1)) col = '1';
    else if (at(X - 1, Y - 2) || at(X, Y - 3) || at(X - 2, Y - 3)) col = '4';
    if (col) { const q = PRGB[PCH.indexOf(col)]; d[o] = q[0]; d[o + 1] = q[1]; d[o + 2] = q[2]; d[o + 3] = 255; } else d[o + 3] = 0;
  }
  x.putImageData(img, 0, 0);
  return c;
}

// retro sun + perspective grid (title and menus)
function drawSun(cx, cy, r, t) {
  const ramp = 'onnmmmiiihhg';
  for (let dy = -r; dy <= r; dy++) {
    const w = floor(sqrt(r * r - dy * dy));
    if (dy > 2) { const k = (dy + t * 5) % 7; if (k < 1 + dy / r * 3) continue; }
    g.fillStyle = K[ramp[clamp(floor((dy + r) / (2 * r) * ramp.length), 0, ramp.length - 1)]];
    g.fillRect(cx - w, cy + dy, 2 * w + 1, 1);
  }
  glow(cx, cy, r + 6, K.h, .35);
}
function drawGrid(y0, t) {
  g.fillStyle = K['1']; g.fillRect(0, y0, W, H - y0);
  g.fillStyle = K.i; g.fillRect(0, y0, W, 1);
  glowRect(0, y0 - 1, W, 3, K.i, .6);
  const hh = H - y0;
  for (let i = 0; i < 12; i++) {
    const k = (i + (t * .6) % 1) / 12, y = y0 + hh * k * k;
    g.fillStyle = K[k < .25 ? '3' : k < .6 ? '4' : '5'];
    g.fillRect(0, round(y), W, 1);
  }
  for (let i = -16; i <= 16; i++) line(W / 2 + i * 5, y0, W / 2 + i * 34, H, K[abs(i) < 5 ? '4' : '3']);
}

let wantStart = false;
SCR.title = {
  enter() { wantStart = false; bgWarpT = 0; if (!nebCv) bgNebula(7); if (typeof musicMode == 'function') musicMode('menu'); },
  draw() {
    const t = scrT;
    bgDraw();
    const sy = round(H * .36), y0 = round(H * .6);
    drawSun(W / 2, sy, 38, t);
    drawGrid(y0, t);
    if (!logoCv) logoCv = makeLogo();
    const ly = sy - 26 + round(sin(t * 1.4) * 2);
    g.drawImage(logoCv, round((W - logoCv.width) / 2), ly);
    // travelling glint
    const gx = (W - logoCv.width) / 2 + ((t * 60) % 260) - 40;
    if (gx > 26 && gx < W - 30) { rect(gx, ly + 4, 1, 5, K['7']); rect(gx - 2, ly + 6, 5, 1, K['7']); }
    textS(T('sub'), W / 2, ly + 48, K.b, 1);
    const hi = store.get('best', 0);
    if (hi) textS(T('best') + ' ' + hi, W / 2, 6, K.n, 1);
    const ready = __have() >= 2;
    if (wantStart && ready) { wantStart = false; startRun(); return; }
    const kb = !inp.touch;
    if (wantStart) text(T('loading') + '.'.repeat(1 + floor(t * 3) % 3), W / 2, y0 + 22, K.u, 1);
    else if (floor(t * 2.2) % 2 == 0) textS(T(kb ? 'startKb' : 'start'), W / 2, y0 + 22, K.o, 1);
    text(T(kb ? 'h1k' : 'h1'), W / 2, y0 + 44, K['6'], 1);
    text(T(kb ? 'h2k' : 'h2'), W / 2, y0 + 54, K['6'], 1);
    text(T('h3'), W / 2, y0 + 64, K['5'], 1);
    // settings
    const by = H - 18;
    if (button(6, by, 30, 13, LANG ? 'РУС' : 'ENG', K.e)) { LANG ^= 1; store.set('lang', LANG); }
    if (button(W - 60, by, 54, 13, T('sound') + ' ' + T(muted ? 'off' : 'on'), muted ? K.t : K.e)) setMute(!muted);
    text(VERSION, W / 2, by + 3, K['4'], 1);
    if (inp.tap || inp.enter) { wantStart = true; sfx('select'); inp.tap = null; }
  },
};

// debug / test hook (kept tiny on purpose)
window.NOID = { get screen() { return scrName; }, get size() { return [W, H]; } };

addEventListener('resize', resize);
addEventListener('orientationchange', () => setTimeout(resize, 200));
{
  const l = document.getElementById('l');
  if (l) l.remove();
  resize();
  setScreen('title');
  requestAnimationFrame(frame);
}
