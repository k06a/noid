// ---------- main loop, screen switching, title screen ----------
const SCR = {};
let scr = null, scrName = '', scrT = 0;
let timeNow = 0, frameDt = 0, gameSpeed = 1, hitStop = 0;
const STEP = 1 / 120;
let stepAcc = 0, lastT = 0;
const VERSION = '__VERSION__';

function setScreen(n, arg) {
  if (scr && scr.leave) scr.leave();
  scr = SCR[n]; scrName = n; scrT = 0;
  fireBtns = []; mathBtns = []; fxs.fovT = fxs.turnT = 0;
  if (scr.enter) scr.enter(arg);
}
function frame(t) {
  requestAnimationFrame(frame);
  const dt = min(.05, (t - lastT) / 1000 || 0);
  lastT = t; frameDt = dt; timeNow += dt;
  inputPoll();
  // the language list is open: the screen under it is drawn but gets no input
  const hold = langUp && { tap: inp.tap, enter: inp.enter, pause: inp.pause };
  if (hold) { inp.tap = null; inp.enter = inp.pause = inp.act = false; inp.num = 0; inp.sy = 0; inp.chars = ''; }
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
  if ((updCheckT -= dt) <= 0) { updCheckT = 180; if (scrName != 'fp' && (scrName != 'play' || paused)) checkUpdate(); }      // look for a new build every few minutes, never mid-fight (a paused run may ask: it survives the update)
  MIR = false;
  g.setTransform(HR, 0, 0, HR, 0, 0);
  g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  gg.setTransform(1, 0, 0, 1, 0, 0);
  gg.globalCompositeOperation = 'source-over'; gg.globalAlpha = 1;
  gg.fillStyle = '#000'; gg.fillRect(0, 0, W, H);
  gg.globalCompositeOperation = 'lighter';
  fxs.lens.length = 0;
  if (scr.mir) mirOn();
  scr.draw(dt);
  mirOff();
  if (hold) { Object.assign(inp, hold); langDraw(); }
  PFX.present();
  inputEnd();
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

// ---- save slots: several profiles on one device. Storage layout and the reasons for it are in util.js ----
// what a slot holds, read straight from storage (the title is drawn before the game chunk and its `meta` exist)
function slotInfo(s) {
  const m = store.get('meta', null, s), b = store.get('best', null, s), n = store.get('name', null, s);
  if (m === null && b === null && n === null) return null;
  const o = m && typeof m == 'object' ? m : {};
  return { ship: o.ship | 0, cleared: o.cleared | 0, coins: o.coins | 0, best: b | 0, name: n ? ('' + n).slice(0, 8) : '', run: typeof runPeek == 'function' ? runPeek(s) : null };
}
// make a slot the active one; the profile in memory always follows the slot
function slotUse(s) { slot = s; store.set('slot', s); if (typeof loadMeta == 'function') loadMeta(); }
function slotWipe(s) { for (const k of SLOT_KEYS) store.del(k, s); }
function slotNew(s) { slotWipe(s); store.set('meta', {}, s); slotUse(s); }
function slotDelete(s) {
  slotWipe(s);
  if (s != slot) return;
  let n = 0;
  while (n < SLOTS && !slotInfo(n)) n++;
  slotUse(n < SLOTS ? n : 0);          // also drops the deleted profile from memory, so nothing can write it back
}
// A save and NEW GAME are the same thing on the title, a way to start flying, so they are the same card: the
// picture at the start side, what it is in the middle, the numbers at the end side. The cross that deletes a save
// is a cell of its own beside the card, never inside it.
const SLOT_H = 21, SLOT_W = UI.W, SLOT_P = SLOT_H + UI.S, SLOT_X = SLOT_H;      // card height, width with the cross, pitch, the cross cell
function cardFrame(x, y, w, on, off) {
  const dn = !off && held(x, y, w, SLOT_H);
  panel(x, y, w, SLOT_H, on ? K['7'] : off ? K['3'] : K['4'], on ? K['2'] : dn ? K['3'] : K['1']);
  if (on) glowRect(x, y, w, SLOT_H, K['5'], .3);
}
function slotCard(s, q, x, y, w, on) {
  const h = SLOT_H;
  cardFrame(x, y, w, on);
  let col = K.b;
  if (typeof SHIPS != 'undefined' && SHIPS[q.ship] && SP.padC) {      // the pilot's ship, once the game chunk is in
    const sh = SHIPS[q.ship], sx = q.ship || '', hw = round(min(18, 14 * sh.wide)), cx = x + 23, py = y + 7;
    const c = SP['padCap' + sx], m = SP['padM' + sx], pc = SP['padC' + sx];
    col = K[sh.c];
    g.drawImage(ATLAS, m.x, m.y, 1, 7, cx - hw + 6, py, 2 * hw - 12, 7);
    g.drawImage(ATLAS, c.x, c.y, 6, 7, cx - hw, py, 6, 7);
    g.drawImage(ATLAS, c.x + 6, c.y, 6, 7, cx + hw - 6, py, 6, 7);
    g.drawImage(ATLAS, pc.x, pc.y, pc.w, pc.h, cx - 4, py - 2, pc.w, pc.h);
    if (on) glow(cx, py + 3, hw, col, .3);
  } else text(s + 1, x + 23, y + 7, K['5'], 1);
  if (on) { g.fillStyle = col; g.fillRect(x + 2, y + 2, 2, h - 4); }
  fit(w - 46 - 44); text(q.name || T('pilot') + ' ' + (s + 1), x + 46, y + 3, col);
  if (q.best) text(q.best, x + w - 5, y + 3, K.n, 2);
  const r = q.run;                    // a run in flight waits in this save: where it stands, instead of the rounds cleared
  fit(w - 46 - 34); text(r ? '► ' + T('round') + ' ' + r.rn + (r.st ? '-' + (r.wn > 3 ? '☠' : r.wn) : '') : T('round') + ' ' + q.cleared, x + 46, y + 12, r ? K.n : on ? K.v : K.u);
  text(q.coins + ' ¤', x + w - 5, y + 12, K.o, 2);
}
// NEW GAME: the same card with a plus where the ship would be, and one pip per save the device can hold
function newCard(x, y, w, used, off) {
  cardFrame(x, y, w, false, off);
  text('+', x + 23, y + 4, off ? K['4'] : K.r, 1, 2);
  fit(w - 46 - 34); text(T('newGame'), x + 46, y + 7, off ? K['4'] : K.v);
  for (let i = 0; i < SLOTS; i++) { g.fillStyle = i < used ? K[off ? '5' : 'u'] : K['3']; g.fillRect(x + w - 5 - (SLOTS - i) * 5 + 2, y + 9, 3, 3); }
}
// the cell that deletes: quiet until touched, and it only ever opens the question
function delCell(x, y) {
  const dn = held(x, y, SLOT_X, SLOT_H);
  panel(x, y, SLOT_X, SLOT_H, K[dn ? 'i' : '3'], K['1']);
  text('×', x + SLOT_X / 2 + .5, y + 7, K[dn ? 'i' : '5'], 1);
}

let wantStart = false, ttl = null;
SCR.title = {
  enter() {
    if (typeof runEnd == 'function') runEnd();      // back at the title from a run: that run is over
    wantStart = false; bgWarpT = 0; if (!nebCv) bgNebula(7); if (typeof musicMode == 'function') musicMode('menu');
    ttl = { del: -1, msg: 0, ui: null };
    if (!slotInfo(slot)) { let n = 0; while (n < SLOTS && !slotInfo(n)) n++; if (n < SLOTS) slotUse(n); }      // never sit on a slot that is gone while another one holds a profile
  },
  frame(dt) { if (ttl.msg > 0) ttl.msg -= dt; },
  draw() {
    const t = scrT, modal = ttl.del >= 0, tap0 = inp.tap;
    if (modal) inp.tap = null;                  // the question on top takes every tap
    bgDraw();
    // from the foot up: the version line, the settings bar, the news of an update, then the cards (NEW GAME on
    // top of the saves that exist). When the list is long or the screen is short the horizon and the sun move up.
    const info = [], shown = [];
    let freeSlot = -1;
    for (let s = 0; s < SLOTS; s++) { info[s] = slotInfo(s); if (info[s]) shown.push(s); else if (freeSlot < 0) freeSlot = s; }
    const by = H - UI.M - 10 - UI.H, uy = by - UI.G - UI.H, bot = (update ? uy : by) - UI.GG;
    const LIST_H = (shown.length + 1) * SLOT_P - UI.S;
    const y0 = min(round(H * .6), bot - LIST_H - UI.GG), sy = min(round(H * .36), y0 - 72);
    const free = bot - y0 - LIST_H, head = free >= 56 ? 44 : free >= 26 ? 20 : 0, by0 = y0 + head + round((free - head) / 2);      // head: room for the start line, and for the controls on a tall screen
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
    if (hi && sy > 60) textS(T('best') + ' ' + hi, W / 2, UI.M, K.n, 1);
    const ready = __have() >= 2;
    if (wantStart && ready) { wantStart = false; if (!runResume()) setScreen('hangar'); return; }      // a save with a run in flight flies on, any other opens the hangar
    if (!wantStart && !modal && ready && info[slot] && info[slot].run && info[slot].run.go) wantStart = true;      // the page was reloaded for an update in the middle of a run: straight back in
    const kb = !inp.touch, go = () => { wantStart = true; sfx('select'); inp.tap = null; };
    const fresh = () => { if (freeSlot >= 0) { slotNew(freeSlot); go(); } else { ttl.msg = 2.2; sfx('bad', 1.3, .5); } };
    const loading = () => T('loading') + '.'.repeat(1 + floor(t * 3) % 3);
    if (head) {
      if (wantStart) text(loading(), W / 2, y0 + 9, K.u, 1);
      else if (floor(t * 2.2) % 2 == 0) textS(T(kb ? 'startKb' : 'start'), W / 2, y0 + 9, K.o, 1);
    }
    if (head > 20) { text(T(kb ? 'h1k' : 'h1'), W / 2, y0 + 24, K['6'], 1); text(T(kb ? 'h2k' : 'h2'), W / 2, y0 + 34, K['6'], 1); }
    mirOn();
    // ---- the cards: NEW GAME makes a profile, a tap on a save flies as that pilot, × beside it deletes it (after a question) ----
    const ox = uiX(), cw = SLOT_W - SLOT_X - UI.S, ui = ttl.ui = { slots: [], del: [], x: ox, y: by0, newGame: [W / 2, by0 + 10] };
    if (!modal && !wantStart && inp.num >= 1 && inp.num <= shown.length) { slotUse(shown[inp.num - 1]); sfx('tick'); }
    if (wantStart && !head) { cardFrame(ox, by0, SLOT_W, false, true); text(loading(), W / 2, by0 + 7, K.u, 1); }
    else if (ttl.msg > 0) { panel(ox, by0, SLOT_W, SLOT_H, K.i, K['1']); fit(SLOT_W - 8); text(T('slotsFull'), W / 2, by0 + 7, K.i, 1); tapped(ox, by0, SLOT_W, SLOT_H); }
    else { newCard(ox, by0, SLOT_W, shown.length, freeSlot < 0); if (!wantStart && tapped(ox, by0, SLOT_W, SLOT_H)) { sfx('click'); fresh(); } }
    shown.forEach((s, i) => {
      const y = by0 + (i + 1) * SLOT_P, dx = ox + cw + UI.S;
      ui.slots[s] = MIR ? [W - ox - 60, y + 10] : [ox + 60, y + 10]; ui.del[s] = MIR ? [W - dx - 10, y + 10] : [dx + 10, y + 10];
      slotCard(s, info[s], ox, y, cw, s == slot);
      delCell(dx, y);
      if (wantStart) return;
      if (tapped(dx, y, SLOT_X, SLOT_H)) { ttl.del = s; sfx('tick'); }
      else if (tapped(ox, y, cw + UI.S, SLOT_H)) { slotUse(s); go(); }
    });
    // ---- the settings bar: three equal quiet buttons, the same place on every start ----
    {
      const w3 = floor((UI.W - 2 * UI.G) / 3), wm = UI.W - 2 * UI.G - 2 * w3;
      if (btn(ox, by, w3, langOf(LID).name, B_QUIET)) { langOpen(); inp.tap = null; }
      if (btn(ox + w3 + UI.G, by, wm, T('top'), B_QUIET)) { mirOff(); setScreen('board'); return; }
      if (btn(ox + w3 + wm + 2 * UI.G, by, w3, T('sound') + ' ' + T(muted ? 'off' : 'on'), B_QUIET)) setMute(!muted);
    }
    if (update && btn(ox, uy, UI.W, T('update') + ' ' + update.version, B_NEWS)) { mirOff(); showNotes(true, 'title'); return; }      // a newer build is on the server
    mirOff();
    if (tapped(round(W / 2) - 34, H - 13, 68, 13)) { sfx('click'); showNotes(false, 'title'); return; }      // the version line opens "what's new"
    const seenVer = store.get('seenVer', null);
    if (seenVer != VERSION) { if (seenVer && semver(seenVer) < semver(VERSION)) { showNotes(false, 'title'); return; } store.set('seenVer', VERSION); }      // first start after an update
    text(VERSION, W / 2, H - UI.M - 7, K['4'], 1);
    if (!modal) { if (inp.tap || inp.enter) { if (info[slot]) go(); else fresh(); } return; }      // anywhere else: carry on as the active pilot (the very first start makes the first profile)
    // ---- deleting a save is the one thing here that cannot be taken back: ask first, and Enter never says yes ----
    inp.tap = tap0;
    dim2(.72);
    mirOn();
    const s = ttl.del, lines = wrapText(T('slotGone'), UI.W - 8), mw = UI.W + 2 * UI.M, mh = 21 + SLOT_H + UI.GG + lines.length * 9 + UI.GG + UI.H + UI.M, px = ox - UI.M, my = round((H - mh) / 2);
    panel(px, my, mw, mh, K.i, K['0']);
    textS(T('slotDel'), W / 2, my + 7, K.i, 1);
    slotCard(s, info[s], ox, my + 21, UI.W, false);
    lines.forEach((ln, i) => text(ln, W / 2, my + 21 + SLOT_H + UI.GG + i * 9, K.u, 1));
    // the safe answer is the wide one at the start side; the one that destroys is small and at the far end
    const yb = my + mh - UI.M - UI.H, dw = 64, cx0 = ox + (UI.W - dw - UI.G) / 2, cx1 = ox + UI.W - dw / 2;
    ui.cancel = [MIR ? W - cx0 : cx0, yb + 8]; ui.ok = [MIR ? W - cx1 : cx1, yb + 8];
    if (btn(ox, yb, UI.W - dw - UI.G, T('cancel'), B_PLAIN, { hot: inp.pause })) ttl.del = -1;
    else if (btn(ox + UI.W - dw, yb, dw, T('del'), B_DANGER)) { slotDelete(s); ttl.del = -1; sfx('brk'); }
    mirOff();
    inp.tap = null;
  },
};

// ---- updates: is there a newer build on the server? what changed? ----
const NOTES = __NOTES__;                 // newest first: [{v, en: [...], ru: [...]}]
const semver = v => { const m = /(\d+)\.(\d+)\.(\d+)/.exec(v || ''); return m ? m[1] * 1e6 + m[2] * 1e3 + +m[3] : 0; };
let update = null, updCheckT = 20, notesArg = null, notesSc = 0, notesH = 0;
// The service worker (src/sw.js) keeps the game in the browser's cache and fetches a new build on request. Without one
// (file://, a browser that has none, a worker that will not start) updates work as they did before it: over the network.
const swReg = /^https?:/.test(location.protocol) && navigator.serviceWorker
  ? Promise.race([navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready), new Promise(r => setTimeout(r, 15e3))]).catch(() => null) : Promise.resolve(null);
// "is build v downloaded and stored?": the worker fetches it first if it has to, so a yes means the update needs no network
const swHas = v => swReg.then(reg => !reg || !reg.active || new Promise(res => {
  const ch = new MessageChannel;
  ch.port1.onmessage = e => res(e.data);
  reg.active.postMessage({ noid: v }, [ch.port2]);
  setTimeout(res, 12e4, false);
}));
// UPDATE is offered only once the new build is on the device: a tap on it then works with no connection at all
function checkUpdate() {
  if (!/^https?:/.test(location.protocol)) return;
  fetch('build.json?t=' + Date.now(), { cache: 'no-store' }).then(r => r.ok ? r.json() : null).then(j => {
    if (j && semver(j.version) > semver(VERSION)) return swHas(j.version).then(ok => {
      if (ok) update = { version: j.version, notes: (j.notes || []).filter(n => semver(n.v) > semver(VERSION)) };
    });
  }).catch(() => { });
}
// reload: the service worker answers with the build it has stored; without one the new query string gets past every cache
function doUpdate() {
  if (typeof runTouch == 'function' && runTouch(1)) store.set('seenVer', update.version);      // a run in flight comes back by itself, and its pilot has just read these notes
  location.replace(location.pathname + '?v=' + encodeURIComponent(update.version) + '&t=' + Date.now());
}
function showNotes(upd, back) {
  const seen = store.get('seenVer', VERSION);
  setScreen('notes', { upd, back, list: upd ? update.notes : NOTES.filter((n, i) => i == 0 || semver(n.v) > semver(seen) || i < 4) });
}
SCR.notes = {
  enter(a) { notesArg = a; notesSc = 0; store.set('seenVer', VERSION); },
  mir: 1,
  draw() {
    bgDraw(); dim2(.6);
    const a = notesArg, cw = UI.W, ox = uiX(), top = 36, fy = uiFoot(), bot = fy - UI.GG - (a.upd ? UI.H + UI.G : 0), hd = T(a.upd ? 'updAvail' : 'whatsNew');
    textS(hd, W / 2, 6, a.upd ? K.n : K.o, 1, textW(hd) * 2 > W - 8 ? 1 : 2);
    text(a.upd ? VERSION + '  ►  ' + update.version : VERSION, W / 2, 24, K.u, 1);
    g.fillStyle = K['3']; g.fillRect(ox, top - 3, cw, 1); g.fillRect(ox, bot + 2, cw, 1);
    notesSc = clamp(notesSc - inp.sy + inp.ky * 170 * frameDt, 0, max(0, notesH - (bot - top)));
    g.save(); g.beginPath(); g.rect(0, top, W, bot - top); g.clip();
    let y = top + 2 - round(notesSc);
    for (const n of a.list) {
      text('V' + n.v, ox, y, semver(n.v) > semver(VERSION) ? K.n : K.b); y += 10;
      for (const item of n[LID] || n.en || []) {      // release notes are written in English and Russian; the rest read the English ones
        g.fillStyle = K.i; g.fillRect(ox + 2, y + 3, 2, 2);
        for (const ln of wrapText(item, cw - 10)) { text(ln, ox + 8, y, K.v); y += 9; }
        y += 2;
      }
      y += 5;
    }
    notesH = y + round(notesSc) - top;
    g.restore();
    // the foot: the language at the start side (the notes and the whole game follow it), the way on at the end side.
    // With an update waiting the language moves up a row and the foot is LATER / UPDATE NOW.
    if (a.upd) {
      if (btn(ox, fy - UI.G - UI.H, cw, langOf(LID).name, B_QUIET)) langOpen();
      const r = footBar([T('later'), inp.pause], [T('updNow'), inp.enter]);
      if (r == 'go') { doUpdate(); return; }
      if (r == 'back') setScreen(a.back);
    } else {
      const r = footBar([langOf(LID).name, false, B_QUIET], [T('gotIt'), inp.enter || inp.pause]);
      if (r == 'back') langOpen(); else if (r == 'go') setScreen(a.back);
    }
  },
};

// ---- leaderboard: the ten best runs on this device ----
const LB_MAX = 10;
function lbGet() { const a = store.get('lb', []); return Array.isArray(a) ? a : []; }
// place (0-based) a new score would take
function lbRank(sc) { const a = lbGet(); let i = 0; while (i < a.length && a[i].s >= sc) i++; return i; }
function lbAdd(name, sc, rnd0, ty) {
  const a = lbGet(), i = lbRank(sc);
  a.splice(i, 0, { n: name, s: sc, r: rnd0, t: ty, d: new Date().toISOString().slice(0, 10) });
  a.length = min(a.length, LB_MAX);
  store.set('lb', a);
  return i;
}
function drawBoard(y, hi = -1) {
  const a = lbGet(), cw = min(W - 12, 190), x0 = round((W - cw) / 2);
  text('#', x0 + 13, y, K['4'], 2); text(T('score'), x0 + cw - 22, y, K['4'], 2); text('R', x0 + cw - 1, y, K['4'], 2);
  g.fillStyle = K['3']; g.fillRect(x0, y + 9, cw, 1);
  for (let i = 0; i < LB_MAX; i++) {
    const e = a[i], ry = y + 13 + i * 11;
    const col = i == hi ? K[floor(timeNow * 5) % 2 ? '7' : 'n'] : !e ? K['3'] : i == 0 ? K.n : i < 3 ? K.o : K.u;
    if (i == hi) { g.fillStyle = K['2']; g.fillRect(x0, ry - 2, cw, 11); }
    text(i + 1, x0 + 13, ry, col, 2);
    if (!e) { text('. . .', x0 + 19, ry, col); continue; }
    text(e.n, x0 + 19, ry, col);
    text(e.s, x0 + cw - 22, ry, col, 2);
    text(e.r, x0 + cw, ry, K[['i', 'n', '6'][e.t] || 'u'], 2);
  }
  if (!a.length) textS(T('empty'), W / 2, y + 60, K.t, 1);
}
SCR.board = {
  mir: 1,
  draw() {
    bgDraw();
    drawSun(W / 2, round(H * .2), 30, scrT);
    dim2(.55);
    textS(T('top'), W / 2, 14, K.o, 1, 2);
    drawBoard(40);
    if (footBar([T('back'), inp.enter || inp.pause], null)) setScreen('title');
  },
};
// ---- the language list: opens over any screen, in the middle of a run too; whatever is under it stays as it was ----
let langUp = false;
function langOpen() { langUp = true; resize(); }
hiRes = () => LSYS || langUp;
function langDraw() {
  mirOn();
  dim2(.88);
  textS(T('lang'), W / 2, 6, K.o, 1, 2);
  const cols = W >= 340 ? 4 : W >= 250 ? 3 : 2, rows = ceil(LANGS.length / cols), cw = min(88, floor((W - 2 * UI.M + UI.S) / cols)), ch = min(UI.H + UI.S, floor((H - 26 - UI.G - UI.H - UI.M) / rows));
  const x0 = round((W - cols * cw) / 2), y0 = 26;
  LANGS.forEach((l, i) => {
    const x = x0 + (i % cols) * cw, y = y0 + floor(i / cols) * ch, on = l.id == LID;
    if (!on && tapped(x, y, cw, ch)) { setLang(l.id, 1); sfx('tick'); }
    const ink = btnFrame(x + 1, y + 1, cw - 2, ch - 2, B_QUIET, { on });
    fit(cw - 8); text(l.name, x + cw / 2, y + (ch - 7) / 2, on ? ink : K.v, 1);
  });
  if (footBar(null, [T('gotIt'), inp.enter || inp.pause], max(y0 + rows * ch + UI.G, uiFoot()))) { langUp = false; resize(); }
  mirOff();
}
function dim2(a, x, y, w, h) { lensCover(a, x, y, w, h); g.globalAlpha = a; g.fillStyle = K['0']; g.fillRect(0, 0, W, H); g.globalAlpha = 1; gg.globalCompositeOperation = 'source-over'; gg.globalAlpha = a; gg.fillStyle = '#000'; gg.fillRect(0, 0, W, H); gg.globalAlpha = 1; gg.globalCompositeOperation = 'lighter'; }      // the glow of what is underneath dims with it

// debug / test hook (kept tiny on purpose)
window.NOID = { get screen() { return scrName; }, get size() { return [W, H]; }, get lang() { return LID; }, set lang(id) { setLang(id, 1); }, langs: LANGS, langOpen, warpPt: (x, y) => { const p = warpPt(x, y); return [p.x, p.y]; }, warp(o) { fxs.pin = o ? JSON.stringify(o) : 0; }, get slots() { return { slot, used: [...Array(SLOTS)].map((_, s) => !!slotInfo(s)), del: ttl ? ttl.del : -1, ui: ttl && ttl.ui }; } };

addEventListener('resize', resize);
document.addEventListener('visibilitychange', () => { if (!document.hidden) updCheckT = min(updCheckT, 2); });
checkUpdate();
addEventListener('orientationchange', () => setTimeout(resize, 200));
{
  const l = document.getElementById('l');
  if (l) l.remove();
  resize();
  setScreen('title');
  requestAnimationFrame(frame);
}
