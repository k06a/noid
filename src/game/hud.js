// ---------- HUD: score, hull, weapon, fire buttons, banners, fog ----------
const TYPE_COL = ['i', 'n', '6'], TYPE_KEY = ['tA', 'tF', 'tX'];
let fogCv = null;

function bar(x, y, w, h, fr, col, back = K['2']) {
  g.fillStyle = back; g.fillRect(x, y, w, h);
  g.fillStyle = col; g.fillRect(x, y, round(w * clamp(fr, 0, 1)), h);
}
function drawHud() {
  // top strip
  g.fillStyle = K['0']; g.fillRect(0, 0, W, 11);
  g.fillStyle = K['3']; g.fillRect(0, 11, W, 1);
  text(score, 3, 2, K.v);
  const tc = K[TYPE_COL[sector.type]];
  // where the round stands: its number, then a pip for each wave and a taller one for the boss
  {
    const rw = textW(roundN), x0 = round(W / 2 - (rw + 4 + WAVES_PER_ROUND * 6 + 5) / 2);
    text(roundN, x0, 2, tc);
    for (let i = 0; i <= WAVES_PER_ROUND; i++) {
      const last = i == WAVES_PER_ROUND, now = i == waveN - 1, done = i < waveN - 1 || now && waveState == 1;
      g.fillStyle = done ? tc : now ? (floor(timeNow * 3) % 2 ? K['7'] : tc) : K['4'];
      g.fillRect(x0 + rw + 4 + i * 6, last ? 3 : 5, last ? 5 : 4, last ? 5 : 3);
    }
  }
  if (combo > 1) {
    text('×' + combo, 3, 14, K.i);
    bar(3, 22, 18, 1, comboT / 2.8, K.i, K['2']);
  } else if (typeof drawDdHud == 'function') drawDdHud();
  // the wave's maths tasks: solved out of all, and the same as a bar. The wave ends when the bar is full
  if (waveState == 0 && numsLeft()) {
    const all = max(waveTasks, numsLeft()), got = all - numsLeft(), s = got + '/' + all;
    text(s, W / 2, 14, K.o, 1);
    bar(round(W / 2) - 14, 22, 28, 1, got / all, K.o, K['3']);
  }
  // lives: the ship in hand plus the spares
  if (!P.dead) { const n = P.perk.revive + 1, lx = FP3D_ENTRY ? W - 42 : W - 14; if (n > 4) text('♥' + n, lx, 2, K.i, 2); else for (let i = 0; i < n; i++) text('♥', lx - i * 7, 2, K.i, 2); }
  // pause button
  g.fillStyle = K.u; g.fillRect(W - 10, 2, 2, 7); g.fillRect(W - 6, 2, 2, 7);
  if (FP3D_ENTRY && typeof fpEnter == 'function') { panel(W - 37, 1, 18, 10, K.b, K['1']); text('3D', W - 28, 2, K.b, 1); }      // first-person 3D
  // boss bar
  if (boss && boss.max) {
    const fr = max(0, boss.hp) / boss.max;
    text(T('bs' + boss.id), W / 2, 14, K.i, 1);
    bar(20, 23, W - 40, 3, fr, K[fr > .5 ? 'i' : fr > .25 ? 'm' : 'n'], K.g);
    panel(18, 21, W - 36, 7, K['4']);
  }
  // bottom console
  const by = H - 26;
  g.fillStyle = K['0']; g.fillRect(0, by, W, 26);
  g.fillStyle = K['3']; g.fillRect(0, by, W, 1);
  fireBtns = [];                                     // ordinary fire is always automatic: no button, no switch
  // hull
  const hx = max(6, round(W / 2) - 120), hw = W - 2 * hx, fr = P.hp / P.max;
  const low = fr < .3 && floor(timeNow * 6) % 2;
  spr('i_repair', hx + 3, by + 6);
  bar(hx + 9, by + 4, hw - 9, 4, fr, K[low ? '7' : fr > .5 ? 'b' : fr > .25 ? 'n' : 'i']);
  g.fillStyle = K['0']; for (let i = 1; i < 10; i++) g.fillRect(hx + 9 + round((hw - 9) * i / 10), by + 4, 1, 4);
  // weapon
  const w = P.wpn, id = w ? w.id : 'pulse';
  spr('i_' + id, hx + 3, by + 15);
  const wn = T('w_' + id) + (w && w.lvl > 1 ? ' ' + '★'.repeat(w.lvl - 1) : '');
  text(wn, hx + 9, by + 12, K[WPN[id].col]);
  // gun read-out on the right: barrels and fire rate, with what is left of the timed boosts
  let gx = hx + hw;
  const gun = (k, n, t, mx) => {                       // the upgrade's picture and its number, never a maths sign
    const col = GUN_COL[k], pw = gunPicW(k), tw = textW(n) + pw + 2;
    text(n, gx, by + 12, K[col], 2); gunPic(k, gx - tw + pw / 2, by + 15.5, K[col]);
    if (t > 0) bar(gx - tw, by + 10, tw, 1, t / mx, K[col], K['2']);
    gx -= tw + 5;
  };
  if (P.rmulT > 0) gun('rx', P.rmul, P.rmulT, 12);
  const nb = gunBarrels();
  if (nb > 1) gun(P.bmulT > 0 ? 'bx' : 'bp', nb, P.bmulT, 12);
  if (w) bar(hx + 9, by + 20, hw - 9, 2, w.ammo / w.max, K[WPN[id].col]);
  else { g.fillStyle = K['9']; for (let i = 0; i < hw - 9; i += 3) g.fillRect(hx + 9 + i, by + 20, 2, 2); }
  drawMathHud(by);
  drawPowerColumn(by);
  const bx = mathBallX();
  if (balls.length > 1) { spr('ball', bx, by - 6); text('×' + balls.length, bx - 4, by - 9, K.f, 2); }
}
// Left edge, growing upwards from the console: every power-up in effect, with a bar that drains as it runs out.
const pwrMax = {};
function drawPowerColumn(by) {
  let y = by - 12 - mathColH(by);      // above whatever the cross takes of the left edge
  const row = (key, t, col, icon, label) => {
    if (!(t > 0)) { pwrMax[key] = 0; return; }
    const mx = pwrMax[key] = max(pwrMax[key] || 0, t), fr = t / mx;
    if (fr < .18 && floor(timeNow * 8) % 2) { y -= 11; return; }             // about to run out: blink
    g.fillStyle = K['0']; g.fillRect(1, y - 1, 22, 10);
    g.fillStyle = K['2']; g.fillRect(2, y, 2, 8);
    g.fillStyle = K[col]; g.fillRect(2, y + 8 - ceil(8 * fr), 2, ceil(8 * fr));     // the clock: a bar draining downwards
    if (GUN_PIC[icon]) gunPic(icon, 9.5, y + 4, K[col]); else if (icon) spr(icon, 9, y + 4);
    if (label) text(label, icon ? 14 : 6, y + 1, K[col]);
    y -= 11;
  };
  const w = P.wpn;
  if (w) row('wpn', w.ammo, WPN[w.id].col, 'i_' + w.id, w.lvl > 1 ? '★'.repeat(w.lvl - 1) : '');
  row('bmul', P.bmulT, GUN_COL.bx, 'bx', P.bmul);
  row('rmul', P.rmulT, GUN_COL.rx, 'rx', P.rmul);
  row('drone', P.droneT, 'm', 'i_drone');
  row('wide', P.wide, 'b', 'i_wide');
  row('magnet', P.magnet, 'r', 'i_magnet');
  let fire = 0;
  for (const b of balls) fire = max(fire, b.fire);
  row('fire', fire, 'm', 'i_fire');
  row('x2', P.x2, 'n', null, '×' + P.smul);
  row('slow', P.slow, 'e', 'i_slow');
  row('pow', P.pow, 'i', 'i_power');
  row('ghost', P.ghost, 'f', 'i_ghost');
  row('reload', P.reload, 'r', 'i_reload');
  row('heavy', P.heavy, 'n', 'i_heavy');
  row('emp', P.emp, 'e', 'i_emp');
  row('shield', P.shield, 'a', 'i_shield', P.shield > 1 ? '' + P.shield : '');
  row('curse', max(P.shrink, P.fast, P.jam), '6', 'i_skull');
}
function drawBanner(dt) {
  const b = banner;
  if (!b) return;
  b.t += dt;
  if (b.t > b.dur) { banner = null; return; }
  const k = min(1, b.t * 5, (b.dur - b.t) * 4), y = fieldY(.45);
  const h = round(13 * k);
  g.fillStyle = K['0']; g.fillRect(0, y - h, W, h * 2 + (b.sub ? 10 * k : 0));
  g.fillStyle = b.col; g.fillRect(0, y - h, W, 1); g.fillRect(0, y + h + (b.sub ? round(10 * k) : 0) - 1, W, 1);
  if (k < .8) return;
  const blink = b.col == K.i && floor(b.t * 6) % 2;
  if (!blink) textS(b.txt, W / 2, y - 7, b.col, 1, 2);
  if (b.sub) text(b.sub, W / 2, y + 12, K.u, 1);
}
// dark nebula modifier: drifting dithered clouds hide part of the field
function drawFog() {
  if (!D.fog) return;
  if (!fogCv) {
    fogCv = mkCanvas(256, 96);
    const c = fogCv.getContext('2d'), img = c.createImageData(256, 96), d = img.data, col = PRGB[1];
    for (let y = 0; y < 96; y++) for (let x = 0; x < 256; x++) {
      const a = x / 256 * TAU, v = fbm3(cos(a) * 2.2, sin(a) * 2.2, y * .045, 91, 3) * sin(y / 96 * PI);
      if (v > .3 + bayer(x, y) * .16) { const o = (y * 256 + x) * 4; d[o] = col[0]; d[o + 1] = col[1]; d[o + 2] = col[2]; d[o + 3] = 255; }
    }
    c.putImageData(img, 0, 0);
  }
  const n = 1 + (D.fog > 2) + (D.fog > 4);
  for (let i = 0; i < n; i++) {
    const y = fieldY(.1 + i * .38), o = floor(timeNow * (9 + i * 5) * (i % 2 ? -1 : 1)) % 256;
    for (let x = ((o % 256) + 256) % 256 - 256; x < W; x += 256) g.drawImage(fogCv, x, y);
  }
}
// ion wind: streaks so the push on the ball is visible
function windFx(dt) {
  if (!windX || !chance(dt * 30)) return;
  const s = sign(windX);
  part(s > 0 ? -2 : W + 2, rnd(TOPY, H - 60), s * rnd(90, 150), 0, 1.6, '5443', chance(.3) ? 2 : 1, 0, 0);
}
