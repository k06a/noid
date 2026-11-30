// ---------- the inequality: a number enemy whose goal is a band, not a point ----------
// It carries a number and a condition such as 5 < x < 9, x ≥ 20 or x < -6. Its number cannot be zeroed: the math
// guns only move it, and while it stands inside the band the shield is open and ordinary fire (bullets, the ball,
// blasts) hurts it like any invader. Outside the band everything clinks off, as from every number enemy.
// So the arithmetic aims and the ordinary guns finish.
//
// The number lives on a whole line: nothing is refused except an inexact division, zero is just a point on the way
// and minus may step across it (2 - 4 = -2). × -1 mirrors the number about zero.
// The enemy pulls its number home: every few seconds it creeps one step back towards the value it arrived with,
// which is always outside the band. A shot restarts that count, so a round fired against the pull holds the number
// in place, and entering the band at its far edge buys the longest window.
// c: { lo, hi, ls, hs }: the bounds as written (null: no bound on that side) and whether each one is strict.
const IQ_NEED = 12;            // numbers zeroed in total before inequalities turn up (one-sided ones only)
const IQ_NEED2 = 20;           // ... and before two-sided corridors do
const IQ_HP = 6;               // about as tough as a tank once the shield is open
const iqOn = () => (meta.zeroed | 0) >= IQ_NEED;
mgTask('iq', iqOn, ['a1', 'a2', 'm2']);                   // a band above the number is reached by climbing
const iqA = c => c.lo === null ? -1 / 0 : c.lo + (c.ls ? 1 : 0);      // the smallest whole number inside
const iqB = c => c.hi === null ? 1 / 0 : c.hi - (c.hs ? 1 : 0);       // and the largest
const iqIn = (c, v) => v >= iqA(c) && v <= iqB(c);
// as it is written on the enemy: '5<x≤9', 'x>20', 'x≤-6'; x may be replaced by the number itself ('5<7≤9')
const iqStr = (c, x = 'x') => c.lo !== null && c.hi !== null ? c.lo + (c.ls ? '<' : '≤') + x + (c.hs ? '<' : '≤') + c.hi
  : c.lo !== null ? x + (c.ls ? '>' : '≥') + c.lo : x + (c.hs ? '<' : '≤') + c.hi;
function iqApply(v, q) {
  const r = mgRaw(v, q);
  return r === null || abs(r) > MG_TOP ? null : r + 0;
}
// fewest rounds that bring v inside the band with these guns (breadth-first over -999..999), -1 when there is no way
function iqPar(v, c, ids = mgLoadout()) {
  const qs = ids.map(mgDef), seen = new Map([[v, 0]]), q = [v];
  for (let i = 0; i < q.length; i++) {
    const x = q[i], d = seen.get(x);
    if (iqIn(c, x)) return d;
    for (const g of qs) { const y = iqApply(x, g); if (y !== null && !seen.has(y)) { seen.set(y, d + 1); q.push(y); } }
  }
  return -1;
}
// seconds between two steps of the pull home
const iqPull = lvl => max(1.5, 3.4 - .14 * lvl);
// A task for this level and this loadout: the band and the home value. First come the two easy shapes, x > k
// (climb) and 0 < x < k (come down, but not through zero); x < k on its own would fall to a single × -1, so it only
// appears below zero. Corridors follow: five wide at first, narrowing to a single number. Home is always outside
// and 2..7 rounds away, so no task is solved by one lucky shot and none needs a gun the player did not bring.
function iqMake(lvl, ids = mgLoadout()) {
  const top = min(MG_TOP, round(8 + 8 * lvl + 2 * lvl * lvl)), far = min(7, 3 + floor(lvl / 2));
  const two = (meta.zeroed | 0) >= IQ_NEED2 && chance(.65), neg = () => lvl >= 3 && chance(.2);
  let best = null, bp = 0;
  for (let t = 0; t < 80; t++) {
    const ls = chance(.5), hs = chance(.5), k = rndi(3, max(8, top >> 1));
    let c;
    if (two) {
      const w = clamp(rndi(3, 5) - floor(lvl / 3), 1, 5), a = rndi(2, max(6, top >> 1)), s = neg();
      c = { lo: (s ? -a - w + 1 : a) - ls, hi: (s ? -a : a + w - 1) + hs, ls, hs };
    } else if (chance(.5)) c = { lo: neg() ? -k : k, hi: null, ls, hs: false };
    else c = neg() ? { lo: null, hi: -k, ls: false, hs } : { lo: 0, hi: rndi(4, 6 + min(6, ceil(lvl))), ls: true, hs };
    // home: anywhere, or a few steps off one end of the band
    const d = rndi(1, 4 + ceil(lvl)), v = chance(.4) ? rndi(1, top) * (neg() ? -1 : 1) : c.hi === null || c.lo !== null && c.lo && chance(.5) ? iqA(c) - d : iqB(c) + d;
    if (!v || abs(v) > MG_TOP || iqIn(c, v)) continue;
    const p = iqPar(v, c, ids);
    if (p >= 2 && p <= far) return { iq: c, v };
    if (p >= 1 && p <= far + 3 && (!best || abs(p - 2) < abs(bp - 2))) { best = { iq: c, v }; bp = p; }
  }
  return best || { iq: { lo: 0, hi: 5, ls: true, hs: true }, v: 12 };
}

// ---- on the 2D field ----
const IQ_GW = 40;              // width of the number line under the enemy
function mkIneq(it, x, cy) {
  const e = mkNum(it.v, x, cy);
  e.iq = it.iq; e.T = IQ_T; e.hw = 12; e.hh = 7; e.sc = EK.num.sc * 2;
  e.hp = e.max = ceil(IQ_HP * D.ehp * (1 + (roundN - 1) * .06));
  e.open = false; e.gap = 0; e.vs = e.v; e.pt = e.pT = iqPull(skLvl('iq') + (waveN - 1) * .5); e.amp = min(e.amp, W / 2 - 28);
  return e;
}
function iqSync(e, loud) {
  const o = iqIn(e.iq, e.v);
  if (o == e.open) return;
  e.open = o;
  if (o) skDone(e.sk);                                // the task is the way into the band; holding it there is the fight
  if (!loud) return;
  if (o) {
    popup(e.x, e.y - 30, iqStr(e.iq, e.v), K.r);
    ringFx(e.x, e.y, 6, 80, .3, K.r, 1); sparks(e.x, e.y, 8, '7rqb', 60, .4); sfx('select', 1.3, .6);
  } else { ringFx(e.x, e.y, 16, -40, .25, K.e); sfx('zap', .8, .6); }
}
function iqTick(e, dt) {
  e.x = clamp(e.x, IQ_GW / 2 + 3, W - IQ_GW / 2 - 3);
  e.vs += (e.v - e.vs) * min(1, dt * 14);
  e.gap += ((e.open ? 1 : 0) - e.gap) * min(1, dt * 12);
  if (e.v == e.v0 || e.ey > 0) { e.pt = e.pT; return; }
  if ((e.pt -= dt) > 0) return;
  e.pt = e.pT;
  e.v += e.v0 > e.v ? 1 : -1;
  iqSync(e, true);
}
function iqStruck(e, m) {
  const q = m.q, r = iqApply(e.v, q), s = e.v + ' ' + q.op + ' ' + q.n, c = numBtnCol(q);
  skShot(e.sk, r !== null);
  if (r === null) {
    e.nope = .5;
    popup(e.x, e.y - 20, s + ' ×', K.i);
    for (let i = 0; i < 6; i++) part(m.x, m.y, rnd(-60, 60), rnd(20, 70), rnd(.2, .4), '7ihg', 1, 0, 1);
    sfx('bad', 1.5, .6);
    return;
  }
  popup(e.x, e.y - 20, s + ' = ' + r, c);
  e.v = r; e.flash = .09; e.ok = .25; e.okc = c; e.pt = e.pT;
  ringFx(e.x, e.y, 3, 50, .2, c);
  sfx('pick', 1.2, .6);
  iqSync(e, true);
}
const IQ_T = {
  kill(e, src) {
    award(e.sc + abs(e.v0) * 4, e.x, e.y);
    maybeDrop(e.x, e.y, EK.num.drop * 2);
    boom(e.x, e.y, 2.4, '7rqpb'); debris(e.x, e.y, 4, 'vutsr');
    ringFx(e.x, e.y, 3, 90, .3, K.r, 1);
    if (!src) return;
    // a solved task: it pays coins and counts towards new guns like a zeroed number
    const before = MG.filter(mgOpen).length, coins = payNow(e);
    meta.zeroed = (meta.zeroed | 0) + 1; meta.coins += coins;
    const got = MG.filter(mgOpen).slice(before);
    saveMeta();
    payFly(e, coins);
    popup(e.x, e.y - 22, '+' + coins + ' ¤', K.o);
    for (const u of got) { popup(W / 2, fieldY(.4), T('newGun') + ' ' + mgLabel(u), K[u.c], 1); sfx('select'); }
  },
  hurt() { sfx('ehit'); },
  draw(e) { drawIneq(e); payDraw(e); },
};
// The picture, top to bottom: the condition as written; the number on a plate between two shield halves shaped
// like the signs < and > (shut tight, or thrown apart and green while the number is inside); and a number line
// with the allowed stretch lit, a hollow ring on a strict bound and a solid dot on one that is included, the way
// it is drawn at school. A bead rides the line at the current value and little lights run the way home pulls.
function drawIneq(e) {
  if (e.hull) hullDraw(e);
  const c = e.iq, jx = e.nope > 0 ? round(sin(e.nope * 70) * 2) : 0, x = round(e.x) + jx, y = round(e.y);
  const w = max(8, ceil(textW(e.v) / 2) + 3), h = 6, hot = e.flash > 0 || e.ok > 0, open = e.open, pul = .5 + .5 * sin(e.t * 6);
  const main = e.nope > 0 ? K.i : open ? K.r : K.e, dim = open ? K.q : K.d, gp = round(e.gap * 4);
  text(iqStr(c), x, y - h - 12, open ? K.r : K.u, 1);
  // the plate with the number
  g.fillStyle = K[open ? 'p' : '1']; g.fillRect(x - w, y - h, 2 * w, 2 * h);
  g.fillStyle = hot ? e.okc : main;
  g.fillRect(x - w, y - h, 2 * w, 1); g.fillRect(x - w, y + h - 1, 2 * w, 1);
  if (open) glow(x, y, w + 6, K.r, .18 + pul * .14);
  text(e.v, x, y - 3, hot || open ? K['7'] : K.v, 1);
  // the shield halves: '<' on the left, '>' on the right
  for (const sd of [-1, 1]) {
    const bx = x + sd * (w + 1 + gp);
    for (let i = 0; i <= h; i++) {
      g.fillStyle = i < 2 && !open ? K.f : main; g.fillRect(bx + sd * (h - i) - (sd < 0 ? 1 : 0), y - i, 2, 1); g.fillRect(bx + sd * (h - i) - (sd < 0 ? 1 : 0), y + i - 1, 2, 1);
      if (!open && i > 1) { g.fillStyle = dim; g.fillRect(bx + (sd < 0 ? i - h + 1 : 0), y - i, h - i, 1); g.fillRect(bx + (sd < 0 ? i - h + 1 : 0), y + i - 1, h - i, 1); }
    }
  }
  glowRect(x - w - h, y - h, 2 * (w + h), 2 * h, main, hot ? .6 : open ? .35 : .15);
  if (e.hp < e.max) { g.fillStyle = K['3']; g.fillRect(x - w, y + h + 1, 2 * w, 1); g.fillStyle = K.r; g.fillRect(x - w, y + h + 1, ceil(2 * w * e.hp / e.max), 1); }
  // the number line
  const a = iqA(c), b = iqB(c), two = c.lo !== null && c.hi !== null, G2 = IQ_GW / 2, ly = y + h + 8;
  const mid = two ? (c.lo + c.hi) / 2 : c.lo !== null ? c.lo : c.hi, span = two ? (c.hi - c.lo) + 2 * max(2, ceil((c.hi - c.lo) * .6)) : 12, u = IQ_GW / span;
  const X = v => x + clamp((v - mid) * u, -G2, G2);
  g.fillStyle = K.t; g.fillRect(x - G2, ly, IQ_GW + 1, 1);
  if (u >= 3) { g.fillStyle = K.s; for (let v = ceil(mid - span / 2); v <= mid + span / 2; v++) g.fillRect(round(X(v)), ly + 1, 1, 1); }
  const run = e.v != e.v0 && e.ey <= 0, hd = e.v0 > e.v ? 1 : -1;
  if (run) for (let i = 0; i < 3; i++) px(x - G2 + ((e.t * 9 * hd + i * 14) % IQ_GW + IQ_GW) % IQ_GW, ly, K.o);      // the pull home
  const x0 = round(c.lo === null ? x - G2 : X(c.lo)), x1 = round(c.hi === null ? x + G2 : X(c.hi));
  g.fillStyle = open ? K.r : K.q; g.fillRect(x0, ly - 1, x1 - x0 + 1, 3);
  if (open) glowRect(x0, ly - 1, x1 - x0 + 1, 3, K.r, .5 + pul * .3);
  for (const [bv, st, sd] of [[c.lo, c.ls, -1], [c.hi, c.hs, 1]]) {
    const bx = sd < 0 ? x0 : x1;
    if (bv === null) { g.fillStyle = open ? K.r : K.q; g.fillRect(bx + sd, ly - 2, 1, 5); g.fillRect(bx + sd * 2, ly - 1, 1, 3); g.fillRect(bx + sd * 3, ly, 1, 1); continue; }      // no bound: an arrowhead
    g.fillStyle = open ? K['7'] : K.r; g.fillRect(bx - 1, ly - 2, 3, 5); g.fillRect(bx - 2, ly - 1, 5, 3);
    if (st) { g.fillStyle = K['0']; g.fillRect(bx - 1, ly - 1, 3, 3); }
  }
  // the bead: at the value, or pressed to the end it has left through
  const off = (e.vs - mid) * u, mx = round(x + clamp(off, -G2 - 3, G2 + 3)), out = abs(off) > G2 + 3, soon = run && e.pt < .45 && floor(e.t * 12) % 2;
  if (!out || floor(e.t * 5) % 2) {
    g.fillStyle = soon ? K.m : K['7'];
    g.fillRect(mx - 2, ly - 6, 5, 1); g.fillRect(mx - 1, ly - 5, 3, 1); g.fillRect(mx, ly - 4, 1, 2);
    if (out) { const s = off > 0 ? 1 : -1; g.fillRect(mx + s * 3, ly - 6, 1, 1); g.fillRect(mx + s * 4, ly - 5, 1, 1); g.fillRect(mx + s * 3, ly - 4, 1, 1); }
    glow(mx, ly - 4, 3, soon ? K.m : open ? K.r : K.f, .7);
  }
  if (e.nope > 0) {
    g.fillStyle = K.i;
    for (let i = -4; i <= 4; i++) { g.fillRect(x + i, y + i, 1, 1); g.fillRect(x + i, y - i, 1, 1); }
  }
}
