// ---------- number enemies and the math guns on the 2D field ----------
// A number enemy carries an integer and shrugs off everything except arithmetic: bullets, the ball and blasts only
// clink. Each math gun has a button on the right edge (keys 1-4); pressing it fires one round of that operation at
// once. A round that lands shows its formula ('12 ÷ 2 = 6'); one that cannot apply ('4 ÷ 3', '2 - 4') bounces off
// with a red cross. At exactly 0 the enemy dies and pays coins. The rules and the guns live in mathguns.js.
EK.num = { s: 'eGrunt', hp: 1, sc: 60, hw: 7, hh: 6, drop: .15, ramp: '7onba9', free: 1 };
let mguns = [], mshots = [];
const numBtnCol = q => K[q.c];

function mkNum(v, x, cy) {
  const e = mkFoe('num', x, -16, { cy });
  e.elite = false; e.sh = 0; e.spr = 'eGrunt';
  e.T = NUM_T; e.num = true; e.v = e.v0 = v; e.nope = 0; e.ok = 0; e.okc = K['7'];
  e.cx = x; e.amp = rnd(14, max(16, W / 2 - 24)); e.ey = 110 + rnd(40); e.cd = rnd(2.5, 5);
  numSize(e);
  return e;
}
function numSize(e) { const tr = numTier(e.v); e.hw = max(6 + tr, ceil(textW(e.v) / 2) + 4 + tr); e.hh = 6 + (tr > 0) + (tr > 2); }
// a handful per wave; their numbers grow with the round and the sector's threat
// The numbers are the wave's math tasks, and the wave lasts until every one of them is zeroed. They come in turns:
// a few on the field, the rest queued and arriving as the field empties. While any task is open, packs of ordinary
// invaders of changing kinds keep arriving; each later pack pays less score and drops less, so stalling earns nothing.
let numQueue = [], numT = 0, packT = 0, packN = 0;
const NUM_FIELD = () => 2 + (roundN > 3);                       // numbers on the field at once
const PACK_PAY = n => max(.1, 1 - .25 * n);                      // what the n-th pack pays: 100%, 75%, 50%, 25%, then 10%
function spawnNums() {
  const n = clamp(3 + floor(roundN / 2) + (sector.type == 0 ? 1 : 0) + (chance(.4) ? 1 : 0), 3, 8), ids = mgLoadout();
  const lvl = roundN + floor((sector.lvl || 1) / 3) + (waveN - 1) * .5;
  numQueue = [];
  for (let i = 0; i < n; i++) numQueue.push(mgNumber(lvl + i * .35 + (chance(D.elite) ? 2 : 0), ids));      // each next one a little bigger
  for (let i = 0, k = NUM_FIELD(); i < k; i++) mkNum(numQueue.shift(), W * (i + 1) / (k + 1), fieldY(.25 + .45 * random()));
  numT = 2; packT = 12; packN = 0;
}
const numsAlive = () => { let n = 0; for (const e of foes) if (e.num && !e.dead) n++; return n; };
const numsLeft = () => numQueue.length + numsAlive();
function numDirector(dt) {
  if (numQueue.length && numsAlive() < NUM_FIELD() && (numT -= dt) <= 0) { numT = 2; mkNum(numQueue.shift(), rnd(24, W - 24), fieldY(.25 + .45 * random())); sfx('spawn', .8); }
  if (!numsLeft() || (packT -= dt) > 0) return;
  let crowd = 0;
  for (const e of foes) if (!e.dead && !e.num && !e.noreq) crowd++;
  if (crowd >= 10 + roundN * 2) { packT = 3; return; }           // the sky is busy enough: look again shortly
  packT = rnd(9, 13);
  const from = foes.length, pool = enemyPool(), kind = packN % 5;
  if (kind == 0) mkFormation(W / 2, 22, max(4, fCols() - 2), mkRows(1), { maxY: H - 160 });
  else if (kind == 1) addWeavers(1 + floor(roundN / 3));
  else if (kind == 2) { const k = 3 + min(3, floor(roundN / 3)), x0 = rnd(24, W - 24); for (let i = 0; i < k; i++) mkFoe('seeker', clamp(x0 + (i - k / 2) * 12, 8, W - 8), TOPY - 6 - i * 5); }
  else if (kind == 3) for (let i = 0; i < 4 + min(3, floor(roundN / 2)); i++) mkFoe('mini', rnd(20, W - 20), -10 - i * 8);
  else mkFormation(W / 2, 22, max(3, fCols() - 3), ['diver', pick(pool.filter(k => k != 'carrier'))], { spd: 16, maxY: H - 160 });
  for (let i = from; i < foes.length; i++) foes[i].rf = PACK_PAY(packN);
  packN++;
  popup(W / 2, 30, T('reinf'), K.i, 1); sfx('warn', 1.3, .5);
}
function numMove(e, dt) {
  if (e.ey > 0) e.ey = max(0, e.ey - dt * 60);
  if (e.nope > 0) e.nope -= dt;
  if (e.ok > 0) e.ok -= dt;
  e.x = clamp(e.cx + sin(e.t * .45 * D.espd + e.ph) * e.amp, e.hw + 2, W - e.hw - 2);
  e.y = e.cy + sin(e.t * 1.3 + e.ph) * 6 - e.ey;
  if ((e.cd -= dt) <= 0 && e.ey <= 0) { e.cd = rnd(3, 5.5) / D.fire / (1 + roundN * .04); eshot(e.x, e.y + e.hh, 0, 62 * D.bspd); sfx('ebul'); }
}
const NUM_T = {
  kill(e) {
    award(EK.num.sc + e.v0 * 4, e.x, e.y);
    maybeDrop(e.x, e.y, EK.num.drop);
    boom(e.x, e.y, 2, EK.num.ramp);
    ringFx(e.x, e.y, 3, 90, .3, K['7'], 1);
  },
  draw: drawNum,
};
// The bigger the number, the nastier the thing carrying it. Five looks, by the value it holds right now:
// a harmless plate, then horns and eyes, then fangs, then claws and a dark aura, then a spiked horror that
// flickers and drips. Beating a monster down makes it shrink back through the same looks.
const numTier = v => v < 10 ? 0 : v < 30 ? 1 : v < 100 ? 2 : v < 300 ? 3 : 4;
function drawNum(e) {
  const tr = numTier(e.v), jx = e.nope > 0 ? round(sin(e.nope * 70) * 2) : tr > 3 && chance(.08) ? rsign() : 0;
  const x = round(e.x) + jx, y = round(e.y), w = e.hw, h = e.hh, f = floor(e.t * 4) % 2, pul = .5 + .5 * sin(e.t * (3 + tr));
  const hot = e.flash > 0 || e.ok > 0, base = ['b', 'o', 'n', 'i', floor(e.t * 10) % 3 ? 'i' : '6'][tr];
  const edge = e.nope > 0 ? K.i : hot ? e.okc : K[base], dark = K[tr > 2 ? '0' : '1'];
  if (tr > 2) { glow(x, y, w + 6 + pul * 4, K[tr > 3 ? '5' : 'h'], .12 + pul * .12); }      // an aura that breathes
  g.fillStyle = edge;
  if (tr > 0) {                                        // horns, longer with every look
    const hl = 1 + tr;
    for (let i = 0; i < hl; i++) { g.fillRect(x - w + 1 + (i >> 1), y - h - 1 - i, 2 - (i > 1), 1); g.fillRect(x + w - 3 - (i >> 1) + (i > 1), y - h - 1 - i, 2 - (i > 1), 1); }
  }
  if (tr > 2) {                                        // claws that open and close on both sides
    for (const sd of [-1, 1]) for (let k = -1; k <= 1; k += 2) {
      const cx = x + sd * (w + 1), cy = y + k * 3;
      g.fillRect(cx - (sd < 0 ? 2 : 0), cy, 3, 1); g.fillRect(cx + sd * 2, cy + (f ? k : 0), 1, 2);
    }
  }
  if (tr > 3) for (let i = -w + 3; i < w - 2; i += 4) g.fillRect(x + i, y - h - 2 - (((i + f) & 4) ? 1 : 0), 1, 2);      // a crown of spikes
  // the body: a plate with clipped corners
  g.fillStyle = dark; g.fillRect(x - w + 1, y - h, 2 * w - 2, 2 * h); g.fillRect(x - w, y - h + 1, 2 * w, 2 * h - 2);
  g.fillStyle = edge;
  g.fillRect(x - w + 1, y - h, 2 * w - 2, 1); g.fillRect(x - w + 1, y + h - 1, 2 * w - 2, 1);
  g.fillRect(x - w, y - h + 1, 1, 2 * h - 2); g.fillRect(x + w - 1, y - h + 1, 1, 2 * h - 2);
  if (tr > 1) {                                        // fangs along the lower lip, and they drip at the top look
    g.fillStyle = K['7'];
    for (let i = -w + 3; i < w - 3; i += 3) g.fillRect(x + i, y + h, 2, 1 + ((i + w) % 2 ^ (tr > 2 ? f : 0)));
    if (tr > 3 && chance(.06)) part(x + rnd(-w, w), y + h + 2, 0, 25, .5, 'ihg', 1);
  } else { g.fillRect(x - w + 2, y + h, 1, 1 + f); g.fillRect(x + w - 3, y + h, 1, 2 - f); }      // little feet
  if (tr > 0) {                                        // eyes above the number: they narrow and redden
    const ec = K[tr > 1 ? (pul > .5 ? 'j' : 'i') : '7'], ey = y - h + 2, blink = floor(e.t * .7 + e.ph) % 5 == 0 && f;
    g.fillStyle = ec;
    if (!blink) for (const sd of [-1, 1]) { g.fillRect(x + sd * 4 - 1, ey, 2, tr > 1 ? 1 : 2); if (tr > 1) g.fillRect(x + sd * 5 - 1, ey - 1, 2, 1); }
    if (tr > 2) { glow(x - 4, ey, 3, K.i, .7); glow(x + 4, ey, 3, K.i, .7); }
  }
  glowRect(x - w, y - h, 2 * w, 2 * h, edge, hot ? .7 : tr > 2 ? .12 : .3);
  text(e.v, x, y - 3 + (tr > 0 ? 2 : 0), hot ? K['7'] : tr > 2 ? K.o : K.v, 1);
  if (e.nope > 0) {                                   // it did not work: a red cross over the number
    g.fillStyle = K.i;
    for (let i = -4; i <= 4; i++) { g.fillRect(x + i, y + i, 1, 1); g.fillRect(x + i, y - i, 1, 1); }
  }
}

// ---- the guns on the ship ----
function mathArm() { mguns = mgArm(); mshots = []; }
function mathPress(i, side) {
  const s = mguns[i];
  if (!s || scrName != 'play' || paused || P.dead || pzUp()) return;
  if (side !== undefined && side != mgHand) { mgHand = side; store.set('hand', side); }
  const q = mgTake(s);
  if (!q) { sfx('tick', .6, .6); return; }
  mshots.push({ q, x: P.x, y: padY() - 8, vx: 0, vy: -330, life: 2.6, t: 0, tg: null });
  P.muz = .07; sfx('shot', 1.6 + MG.indexOf(q) * .08);
}
function mathStep(dt) {
  mgTick(mguns, dt);
  for (const m of mshots) {
    m.t += dt;
    if ((m.life -= dt) <= 0) { m.dead = true; continue; }
    // a light lock-on: the nearest number above the ship within a cone pulls the round towards it
    if (!m.tg || m.tg.dead) {
      let bd = 1e9; m.tg = null;
      for (const e of foes) { if (!e.num || e.dead || e.y > m.y - 4) continue; const dx = e.x - m.x, dy = e.y - m.y; if (abs(dx) > -dy * 1.1) continue; const d = dx * dx + dy * dy; if (d < bd) { bd = d; m.tg = e; } }
    }
    if (m.tg) { const dx = m.tg.x - m.x, dy = m.tg.y - m.y, d = hypot(dx, dy) || 1; m.vx += (dx / d * 330 - m.vx) * min(1, dt * 6); m.vy += (dy / d * 330 - m.vy) * min(1, dt * 6); }
    grav(m.x, m.y); m.vx += GX * dt; m.vy += GY * dt;
    m.x += m.vx * dt; m.y += m.vy * dt;
    if (m.x < -6 || m.x > W + 6 || m.y < TOPY - 4 || m.y > H) { m.dead = true; continue; }
    for (const e of foes) {
      if (!e.num || e.dead || e.ey > 0 || !hitTest(m.x, m.y, 2, e)) continue;
      m.dead = true;
      numStruck(e, m);
      break;
    }
  }
  prune(mshots);
}
function numStruck(e, m) {
  const q = m.q, f = mgHit(e.v0, e.v, q);
  if (!f.ok) {                                        // 4 ÷ 3, 2 - 4: nothing happens, and it shows
    e.nope = .5;
    popup(e.x, e.y - 12, f.txt + ' ×', K.i);
    for (let i = 0; i < 6; i++) part(m.x, m.y, rnd(-60, 60), rnd(20, 70), rnd(.2, .4), '7ihg', 1, 0, 1);
    sfx('bad', 1.5, .6);
    return;
  }
  popup(e.x, e.y - 12, f.txt, numBtnCol(q));
  e.v = f.r; e.flash = .09; e.ok = .25; e.okc = numBtnCol(q); numSize(e);
  ringFx(e.x, e.y, 3, 50, .2, numBtnCol(q));
  sfx('pick', 1 + .1 * min(6, e.v0 / max(1, e.v)), .6);
  if (f.zero) {
    e.hp = 0; e.dead = true; NUM_T.kill(e);
    popup(e.x, e.y - 22, '+' + f.coins + ' ¤', K.o);
    for (const u of f.unlocked) { popup(W / 2, fieldY(.4), T('newGun') + ' ' + mgLabel(u), K[u.c], 1); sfx('select'); }
  }
}
function drawMath() {
  for (const m of mshots) {
    const x = round(m.x), y = round(m.y), c = numBtnCol(m.q);
    disc(x, y, 3, K['1']); circ(x, y, 3, c);
    text(m.q.op, x + 1, y - 3, c, 1);
    glow(x, y, 6, c, .7);
    if (chance(.4)) part(x, y + 3, rnd(-6, 6), 30, .25, '7' + m.q.c, 1);
  }
}
// the buttons, a column on the right edge above the console: label, the rounds left, the reload creeping up
// The column is drawn on both edges: the side last pressed is the player's hand and shows in full, the other one
// fades but still works (left- and right-handed play). The choice is remembered.
let mgHand = store.get('hand', 1);
function drawMathHud(by) {
  mathBtns = [];
  for (const side of [0, 1]) {
    g.globalAlpha = side == mgHand ? 1 : .3;
    mathColumn(by, side);
    g.globalAlpha = 1;
  }
}
// Finger-sized on the device in hand: a button is at least ~48 CSS px tall and ~56 wide whatever the canvas scale
// (SCALE = CSS px per game pixel), and the touch area also takes the gap between buttons and a margin inwards.
const mathBtnH = () => clamp(ceil(48 / SCALE), 14, 28), mathBtnW = () => clamp(ceil(56 / SCALE), 26, 32);
const mathColH = () => mguns.length ? mguns.length * (mathBtnH() + 2) + 2 : 0;
function mathColumn(by, side) {
  const bw = mathBtnW(), bh = mathBtnH(), x = side ? W - bw - 1 : 1, big = bh >= 20, pad = 5;
  mguns.forEach((s, i) => {
    const y = by - 4 - (i + 1) * (bh + 2), q = s.q, c = numBtnCol(q), empty = s.ammo <= 0;
    panel(x, y, bw, bh, empty ? K['4'] : c, K[s.kick > 0 ? '3' : '1']);
    if (big) text(mgLabel(q), x + bw / 2, y + (bh - 6) / 2 - 7, empty ? K['4'] : c, 1, 2);
    else text(mgLabel(q), x + 4, y + 2, empty ? K['4'] : c);
    if (!inp.touch) text(i + 1, x + bw - 3, y + 2, K['3'], 2);
    const pw = min(big ? 3 : 2, floor((bw - 4) / s.cap) - 1), ph = big ? 3 : 2;
    for (let k = 0; k < s.cap; k++) { g.fillStyle = k < s.ammo ? c : K['3']; g.fillRect(x + 2 + k * (pw + 1), y + bh - ph - 2, pw, ph); }
    if (s.ammo < s.cap) { g.fillStyle = c; g.fillRect(x + 2, y + bh - 2, round((bw - 4) * s.rt / q.rl), 1); }
    mathBtns.push({ x: side ? x - pad : 0, y: y - 1, w: bw + pad + 1, h: bh + 2, i, side });
  });
}
