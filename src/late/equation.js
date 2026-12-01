// ---------- THE EQUATION — loot sealed inside an expression ----------
// The variable is a real thing: the loot itself, a power-up or a heart, sits in the formula where x would be:
// 2(3([loot]+4)-2). Every operation around it is a shell of the shield. A math round is applied to the whole
// expression, always, and rewrites it; whether it gets simpler is up to the player:
//   +n and -n   join the outer tail (+5 and -4 make +1, and a tail of 0 is gone) or start a new one;
//   ÷n          takes a factor off (×6 ÷2 is ×3), divides a sum term by term when everything in it divides
//               ((2x+4) ÷2 is x+2), and otherwise leaves a fraction behind: (x+1)/3;
//   ×n          cancels such a fraction, and otherwise wraps the lot in one more factor;
//   × -1        takes a minus sign off, or puts one on: -(x-3) is the same thing as -x+3.
// So a good shot peels the outermost layer and a bad one writes a new layer on top. When the last operation of a
// bracket is gone, the brackets burst apart and the view moves in: what is left is drawn bigger. Strip every
// layer and the loot drops out of the formula.
// It never gets stuck: a layer the guns on board cannot undo (a fraction, a ×3 without ÷3, one layer too many)
// is unstable, crumbles by itself after a few seconds and throws shrapnel when it does.
// And it is an equation: on the right stands '= 26', and every round is applied to both sides at once, so the two
// stay equal whatever the player does. ÷2 turns 2(3x+4) = 26 into 3x+4 = 13; a division that does not come out
// leaves a fraction on the right as well. When the loot stands alone, the number it equals is what it is worth
// in coins. A layer that crumbles takes its inverse with it on the right, so even then the equation holds.
// Small ones fly among the number enemies as optional loot; the big one is boss 5. The model below draws nothing.

// layers, innermost first: ['+', n] (a tail, n any integer but 0), ['*', m] (m >= 2), ['~'] (a minus sign),
// ['/', d] (a fraction, d >= 2). A layer with .v set is unstable: seconds until it crumbles.
const EQ_TOP = 99, EQ_DEEP = 8, EQ_VOL = 7;
function eqNorm(L) {
  for (let i = 1; i < L.length;) {
    const a = L[i - 1], b = L[i];
    if (a[0] != b[0] || !a.v != !b.v) { i++; continue; }
    if (a[0] == '~') L.splice(i - 1, 2);                                   // -(-(…)) is (…)
    else if (a[0] == '+') { a[1] += b[1]; L.splice(i, 1); if (!a[1]) L.splice(i - 1, 1); }
    else { a[1] *= b[1]; L.splice(i, 1); }
    i = max(1, i - 1);
  }
  return L;
}
const eqVol = l => { l.v = EQ_VOL; return l; };
// the right side is a fraction [p, d], d > 0, kept in lowest terms; the same round lands on it
function eqSide(R, op, n) {
  let p = R[0], d = R[1];
  if (op == '+') p += n * d; else if (op == '-') p -= n * d; else if (op == '×') p *= n; else if (n < 0) { p = -p; d = -n * d; } else d *= n;
  const k = gcd(abs(p), d) || 1;
  p /= k; d /= k;
  return abs(p) > 9999 || d > 999 ? null : [p + 0, d];
}
const eqNum = R => R[1] == 1 ? '' + R[0] : R[0] + '/' + R[1];
const eqVal = (L, x) => L.reduce((v, l) => l[0] == '+' ? v + l[1] : l[0] == '*' ? v * l[1] : l[0] == '/' ? v / l[1] : -v, x);
// one round on the equation, both sides: it always applies, except when a number would leave the range (then false)
function eqShot(L, q, R) {
  const t = L[L.length - 1], u = L[L.length - 2], n = q.n, r = R && eqSide(R, q.op, n);
  if (!t || (R && !r)) return false;
  if (!eqLeft(L, q, t, u, n)) return false;
  if (R) { R[0] = r[0]; R[1] = r[1]; }
  return true;
}
function eqLeft(L, q, t, u, n) {
  if (q.op == '+' || q.op == '-') {
    const v = q.op == '+' ? n : -n;
    if (t[0] == '+' && abs(t[1] + v) > EQ_TOP) return false;
    L.push(['+', v]);
  } else if (q.op == '×' && n < 0) {
    if (t[0] == '~') L.pop();
    else if (t[0] == '+') { L.pop(); L.push(['~'], ['+', -t[1]]); }
    else L.push(['~']);
  } else if (q.op == '×') {
    if (t[0] == '/') {                                 // (x/6) ×2 is x/3, (x/3) ×3 is x
      const k = gcd(t[1], n);
      if (t[1] == k) L.pop(); else t[1] /= k;
      if (n > k) L.push(['*', n / k]);
    } else { if (t[0] == '*' && t[1] * n > EQ_TOP) return false; L.push(['*', n]); }
  } else if (q.op == '÷') {
    if (t[0] == '*') {                                 // 6(…) ÷2 is 3(…); 2(…) ÷3 is 2(…)/3
      const k = gcd(t[1], n);
      if (t[1] == k) L.pop(); else t[1] /= k;
      if (n > k) L.push(eqVol(['/', n / k]));
    } else if (t[0] == '+' && u && u[0] == '*' && !u.v && t[1] % n == 0 && u[1] % n == 0) {      // (2x+4) ÷2 is x+2
      t[1] /= n;
      if (u[1] == n) L.splice(L.length - 2, 1); else u[1] /= n;
    } else { if (t[0] == '/' && t[1] * n > EQ_TOP) return false; L.push(eqVol(['/', n])); }
  } else return false;
  eqNorm(L);
  return true;
}
// after a shot: whatever these guns could never take off again becomes unstable, and so does a layer too many
function eqGuard(L, ids) {
  const divs = ids.map(mgDef).filter(q => q.op == '÷').map(q => q.n);
  for (const l of L) if (l[0] == '*' && !l.v) { let m = l[1]; for (const d of divs) while (m % d == 0) m /= d; if (m > 1) eqVol(l); }
  if (L.length > EQ_DEEP && !L[L.length - 1].v) eqVol(L[L.length - 1]);
}
// time passes: an unstable layer on the outside runs down (buried ones wait their turn); when it crumbles the
// right side gets the inverse, so the equation still holds. Returns the layer that crumbled just now, or null.
function eqTick(L, dt, R) {
  const t = L[L.length - 1];
  if (!t || !t.v || (t.v -= dt) > 0) return null;
  L.pop();
  if (R) { const r = t[0] == '+' ? eqSide(R, '-', t[1]) : t[0] == '*' ? eqSide(R, '÷', t[1]) : t[0] == '/' ? eqSide(R, '×', t[1]) : eqSide(R, '×', -1); if (r) { R[0] = r[0]; R[1] = r[1]; } }
  return t;
}
// how good a gun is against the outermost layer: what is left of that layer afterwards (smaller is better), or
// null when the gun would not help. The 3D cockpit picks its round with this: it never writes a new layer, and it
// only flips a sign that is in the way (a minus sign, or a tail none of the guns on board can shrink directly).
function eqRank(L, q, guns) {
  const t = L[L.length - 1], n = q.n;
  if (!t) return null;
  if (q.op == '×' && n < 0) return t[0] == '~' ? 0 : t[0] == '+' && !(guns || []).some(s => s.q.op != '×' && eqRank(L, s.q) !== null) ? abs(t[1]) : null;
  if (q.op == '×') return t[0] == '/' && t[1] % n == 0 ? t[1] / n : null;
  if (q.op == '÷') return t[0] == '*' && t[1] % n == 0 ? t[1] / n : null;
  if (t[0] != '+') return null;
  const r = abs(t[1] + (q.op == '+' ? n : -n));
  return r < abs(t[1]) ? r : null;
}
// fewest rounds, roughly, to strip everything with these guns (the boss bar shows it)
function eqCost(L, ids) {
  const qs = ids.map(mgDef), of = op => qs.filter(q => q.op == op && q.n > 0).map(q => q.n).sort((a, b) => b - a), subs = of('-'), adds = of('+'), divs = of('÷');
  const coins = (v, c) => { let n = 0; for (const s of c) { n += floor(v / s); v %= s; } return v ? 1e9 : n; };
  let n = 0;
  for (const l of L) {
    if (l[0] == '~' || l[0] == '/') n++;
    else if (l[0] == '*') { let m = l[1]; for (const d of divs) while (m % d == 0) { m /= d; n++; } if (m > 1) n++; }
    else n += l[1] > 0 ? min(coins(l[1], subs), 2 + coins(l[1], adds)) : min(coins(-l[1], adds), 2 + coins(-l[1], subs));
  }
  return n;
}
// one more layer on top of a kind, built only from what these guns can undo; null when nothing fits
function eqLayer(prev, ids, i = 1) {
  const qs = ids.map(mgDef), of = op => qs.filter(q => q.op == op && q.n > 0).map(q => q.n), subs = of('-'), adds = of('+'), divs = of('÷'), flip = qs.some(q => q.op == '×' && q.n < 0);
  const c = [];
  if (prev != '+' && subs.length) c.push('+', '+', '+');
  if (prev != '*' && divs.length) c.push('*', '*', '*');
  if (prev != '~' && flip && i > 1) c.push('~');
  if (!c.length) return null;
  const k = pick(c);
  if (k == '+') {
    const neg = i > 0 && (adds.length ? chance(.4) : flip && chance(.25)), from = neg && adds.length ? adds : subs;
    let n = pick(from); if (chance(.4)) n += pick(from);
    return ['+', neg ? -min(n, 12) : min(n, 12)];
  }
  if (k == '*') return ['*', pick(divs)];             // a factor is always one prime: exactly what one divider takes off
  return ['~'];
}
// a whole expression, depth layers deep: tails and factors alternate, so it nests. The innermost layers are the
// plainest (no minus signs next to the variable). Whatever comes out can be taken apart with the guns in ids.
function eqMake(depth, ids) {
  const L = [];
  for (let i = 0; i < depth; i++) { const l = eqLayer(L.length ? L[L.length - 1][0] : '', ids, i); if (!l) break; L.push(l); }
  return L;
}
// the expression as pieces of text, each tagged with the layer it belongs to (-1: the variable itself)
function eqSegs(L, atom = 'X') {
  let s = [[atom, -1]], sum = false, bare = true;
  L.forEach((l, i) => {
    if (l[0] == '+') { s.push([(l[1] > 0 ? '+' : '-') + abs(l[1]), i]); sum = true; }
    else if (l[0] == '/') { s = sum ? [['(', i], ...s, [')/' + l[1], i]] : [...s, ['/' + l[1], i]]; sum = false; }
    else {
      const pre = l[0] == '*' ? '' + l[1] : '-';
      s = sum || (l[0] == '*' && !bare) ? [[pre + '(', i], ...s, [')', i]] : [[pre, i], ...s];
      sum = false;
    }
    bare = false;
  });
  return s;
}
const eqStr = q => eqSegs(q.L, q.atom).map(s => s[0]).join('') + (q.R ? '=' + eqNum(q.R) : '');
const eqTag = l => l[0] == '+' ? (l[1] > 0 ? '+' : '-') + abs(l[1]) : l[0] == '*' ? '×' + l[1] : l[0] == '/' ? '÷' + l[1] : '×-1';
// which arm of the gun cross a layer wants: 0 minus, 1 plus, 2 multiply, 3 divide, 4 the sign flip in the centre
// (as mgArmOf). The layers are coloured by it.
const eqKind = l => l[0] == '*' ? 3 : l[0] == '/' ? 2 : l[0] == '~' ? 4 : l[1] < 0 ? 1 : 0;
const EQ_COL = ['r', 'n', 'm', 'e', 'j'], EQ_DIM = ['p', 'k', 'k', 'c', 'g'];

// ---- the view on the 2D field: the formula is the body, the loot sits in it where the variable is ----
EK.eq = { s: 'eGrunt', hp: 1, sc: 0, hw: 30, hh: 16, drop: 0, ramp: '7onba9', free: 1 };
// What the variable is, and what it equals. The loot is the thing itself, the number is how much of it:
//   a gun upgrade is drawn as its plate with the sign only ('+', '×', '»') and x is the number that belongs on it,
//   so '+' = 2 pays out the +2 barrels plate; any other power-up comes x times; a heart is x spare lives.
// The answers stay small. Hearts only come out of the boss, and only while lives are short or now and then.
function eqLoot(big) {
  if (big && (P.perk.revive < 2 || (P.perk.revive < 5 && chance(.3)))) return { id: 'life', fam: null, x: P.perk.revive < 1 ? 2 : 1 };
  let id = pickDrop();
  if (id == 'life') id = 'repair';                   // an ordinary drop may be a heart now; in an equation hearts stay the boss's own
  const u = DROPS[id];
  if (u.c == 'g') return { id, fam: u.k, x: u.n };
  return { id, fam: null, x: big ? rndi(1, 3) : chance(.3) ? 2 : 1 };
}
// layers that keep the right side within three digits for this x
function eqBuild(depth, ids, x) {
  let L = [];
  for (let t = 0; t < 30; t++) { L = eqMake(depth, ids); if (abs(eqVal(L, x)) <= 999) break; }
  return L;
}
function eqState(e, depth, ids, boss, loot = eqLoot(!!boss), L = eqBuild(depth, ids, loot.x)) {
  e.eq = { L, R: [eqVal(L, loot.x), 1], x: loot.x, prize: loot.id, fam: loot.fam, atom: loot.id == 'life' ? '♥' : loot.fam ? 'X' : '★', op: null,
    ids, boss, sk: skTask('eq', eqCost(L, ids)), depth: L.length, br: 0, grow: 0, ghost: 0, gk: 0, gw: 0, gh: 0, warn: 0, lay: null };
  eqLay(e);
  return e.eq;
}
// where everything sits. The boss writes itself as big as the field allows, so with every layer that comes off
// the rest grows: that is the view moving in. Frames nest around the text, one per layer, 3 px apart.
function eqLay(e) {
  const q = e.eq, segs = eqSegs(q.L, q.atom), n = q.L.length, rt = '= ' + eqNum(q.R);
  const slot = sc => (sc > 1 ? 24 : 12) + 2 * sc, pad = sc => sc > 1 ? 5 : 4;
  const wid = sc => { let w = 0; for (const [t, i] of segs) w += i < 0 ? slot(sc) : (textW(t) + 1) * sc; return w - sc; };
  const all = sc => wid(sc) + 2 * (pad(sc) + 3 * n) + 3 * sc + textW(rt) * sc;       // frames round the left side, then '= 26'
  let sc = q.boss ? 3 : 1;
  while (sc > 1 && all(sc) > W - 8) sc--;
  const tot = wid(sc), iw = ceil(tot / 2) + pad(sc), rw = textW(rt) * sc, full = all(sc);
  let ax = 0;
  for (const [t, i] of segs) { if (i < 0) { ax += slot(sc) / 2 - sc; break; } ax += (textW(t) + 1) * sc; }
  // lx: centre of the left side, rx: where the right side starts, both from the middle of the whole thing
  const lx = round(-full / 2 + iw + 3 * n), rx = lx + iw + 3 * n + 3 * sc;
  q.lay = { segs, rt, sc, tot, rw, lx, rx, slot: slot(sc), k: sc > 1 ? 2 : 1, ax: lx + ax - tot / 2, iw, ih: ceil(7 * sc / 2) + pad(sc) + (sc < 3 ? 1 : 0) + (sc == 2 ? 3 : 0) };
  e.hw = ceil(full / 2); e.hh = q.lay.ih + 3 * n;
  return q.lay;
}
// the loot as it looks when it falls: the same chip and icon, k times the size
function eqIcon(q, x, y, k = 1) {
  const id = q.prize;
  if (id == 'life') { text('♥', x - 5 * k + .5, y - 7 * k + 1, K[floor(timeNow * 3) % 2 ? 'i' : 'j'], 0, 2 * k); glow(x, y, 6 * k, K.i, .7); return; }
  const u = DROPS[id], bl = floor(timeNow * 5) % 2;
  g.save(); g.translate(x, y); g.scale(k, k);
  if (q.fam) gunPlate(q.fam, 0, 0, null, bl);      // the plate without its number
  else { spr(u.c == 'w' ? 'chipW' : 'chipU', 0, 0, bl); spr('i_' + id, 0, 0); }
  g.restore();
  glow(x, y, 6 * k, K[q.fam ? GUN_COL[q.fam] : u.c == 'w' ? 'l' : '9'], .6);
}
// one round bracket, drawn as an arc h pixels tall each way: sd -1 opens to the right, like '('
function eqParen(x, y, h, sd, c, th = 1) {
  g.fillStyle = c;
  for (let i = -h; i <= h; i++) { const u = i / (h + .5); g.fillRect(x + sd * round(h * .45 * (1 - u * u)) - (sd > 0 ? th : 0), y + i, th, 1); }
}
function eqFrame(x, y, w, h, c, thick) {
  g.fillStyle = c;
  g.fillRect(x - w + 2, y - h, 2 * w - 4, 1); g.fillRect(x - w + 2, y + h - 1, 2 * w - 4, 1);
  g.fillRect(x - w, y - h + 2, 1, 2 * h - 4); g.fillRect(x + w - 1, y - h + 2, 1, 2 * h - 4);
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) g.fillRect(x + sx * (w - 1) - (sx > 0), y + sy * (h - 1) - (sy > 0), 1, 1);
  if (thick) {
    g.fillRect(x - w + 3, y - h + 1, 2 * w - 6, 1); g.fillRect(x - w + 3, y + h - 2, 2 * w - 6, 1);
    g.fillRect(x - w + 1, y - h + 3, 1, 2 * h - 6); g.fillRect(x + w - 2, y - h + 3, 1, 2 * h - 6);
  }
}
function drawEq(e) {
  if (e.hull) hullDraw(e);
  const q = e.eq, L = q.L, n = L.length, lay = q.lay, sc = lay.sc, big = !!q.boss, jx = e.nope > 0 ? round(sin(e.nope * 70) * 2) : 0;
  const cx = round(e.x) + jx, x = cx + lay.lx, y = round(e.y), pul = .5 + .5 * sin(e.t * 5), top = n - 1, blink = floor(e.t * 8) % 2;
  const lc = (i, dim) => L[i].v && blink ? K.i : K[(dim ? EQ_DIM : EQ_COL)[eqKind(L[i])]];
  const fw = lay.iw + 3 * n, fh = lay.ih + 3 * n;
  g.globalAlpha = .85; g.fillStyle = K['0']; g.fillRect(cx - e.hw - 2, y - fh + 1, 2 * e.hw + 4, 2 * fh - 2); g.globalAlpha = 1;
  // a frame that has just come off flies past us, outwards
  if (q.ghost > 0) { const p = 1 - q.ghost / .35, d = round(p * 16); g.globalAlpha = 1 - p; eqFrame(cx + q.gx, y, q.gw + d, q.gh + d, K[EQ_COL[q.gk]], big); g.globalAlpha = 1; }
  // one frame per layer round the left side, outermost last: that one burns, the rest wait in the dark
  const gr = q.grow > 0 ? q.grow / .7 : 0, gc = K[floor(e.t * 14) % 2 ? 'i' : '7'];
  for (let i = 0; i < n; i++) {
    const out = i == top, w = lay.iw + 3 * (i + 1), h = lay.ih + 3 * (i + 1), c = out ? (gr ? gc : e.ok > 0 ? K['7'] : lc(i)) : lc(i, 1);
    eqFrame(x, y, w, h, c, out && big);
    // a layer that has just been written on closes in from outside, red and white: the opposite of one flying off
    if (out && gr > .45) { const d = round((gr - .45) / .55 * 14); g.globalAlpha = 1.45 - gr; eqFrame(x, y, w + d, h + d, gc, big); g.globalAlpha = 1; }
    if (out) glowRect(x - w, y - h, 2 * w, 2 * h, c, .25 + pul * .3 + (q.warn > 0 ? .4 : 0));
  }
  if (!n) eqFrame(x, y, fw, fh, K['7']);
  // the left side: the outermost layer in its colour, what is inside it dimmed, the loot itself in the variable's place
  const col = n ? lc(top) : K['7'], x0 = x - round(lay.tot / 2), ly = y - floor(7 * sc / 2);
  let tx = x0;
  for (const [t, i] of lay.segs) {
    if (i < 0) { eqIcon(q, tx + round(lay.slot / 2) - sc, y + round(sin(e.t * 2.4) * (big ? 1.5 : 1)), lay.k); tx += lay.slot; continue; }
    text(t, tx, ly, i == top ? (gr ? gc : e.ok > 0 ? K['7'] : col) : L[i] && L[i].v && blink ? K.i : K.u, 0, sc);
    tx += (textW(t) + 1) * sc;
  }
  // the right side: '= 26'. It takes every round too, and flashes when it does
  text(lay.rt, cx + lay.rx, ly, e.ok > 0 ? K['7'] : K.o, 0, sc);
  // the round that has just landed, written under both sides at once
  if (q.op && q.op.t > 0) {
    const p = 1 - q.op.t / .8, oy = y + fh + (big ? 6 : 4) + round(p * 6), os = big ? 2 : 1;
    g.globalAlpha = min(1, q.op.t * 4);
    text(q.op.txt, x, oy, q.op.c, 1, os); text(q.op.txt, cx + lay.rx + lay.rw / 2 + 2 * sc, oy, q.op.c, 1, os);
    g.globalAlpha = 1;
  }
  // bare brackets, nothing left to hold them: round like the ones in the formula, they leave at once, shrinking and
  // fading as they go, so that a still frame cannot show them as one more layer
  if (q.br > 0) {
    const p = clamp(1 - q.br / .5, 0, 1), ez = p * (2 - p), hh = max(2, round((1 - .65 * ez) * 4.5 * sc)), off = round(ez * 16 * sc), up = round(ez * 9 * sc);
    g.globalAlpha = (1 - p) * (1 - p) * .9;
    for (const sd of [-1, 1]) eqParen(x + sd * (fw + 2 * sc + off), y - up, hh, sd, K[EQ_COL[q.gk]], sc > 1 && p < .5 ? 2 : 1);
    g.globalAlpha = 1;
    if (p > 0 && p < .6) for (const sd of [-1, 1]) if (chance(.5)) part(x + sd * (fw + off), y - up, sd * rnd(10, 40), rnd(10, 50), .3, '7' + EQ_COL[q.gk], 1);
  }
}
const EQ_T = { kill() { }, draw(e) { drawEq(e); payDraw(e); } };

// pieces of a frame fly off along its outline
function eqBurst(e, k, x = e.x + e.eq.lay.lx, w = e.eq.lay.iw + 3 * e.eq.L.length, h = e.hh) {
  const ramp = '7' + EQ_COL[k] + EQ_DIM[k];
  for (let i = 0; i < (e.eq.boss ? 34 : 14); i++) {
    const a = rnd(TAU), cx = cos(a), sy = sin(a), m = min(w / (abs(cx) + .01), h / (abs(sy) + .01));
    part(x + cx * m, e.y + sy * m, cx * rnd(30, 90), sy * rnd(30, 90) - 10, rnd(.3, .7), ramp, chance(.4) ? 2 : 1, 60, 1);
  }
  ringFx(x, e.y, w, 70, .3, K[EQ_COL[k]], 1);
}
// every step: animation clocks, and an unstable layer crumbling (a ring of shrapnel from the boss, a shot from a capsule)
function eqStep(e, dt) {
  const q = e.eq, n0 = q.L.length;
  if (q.br > 0) q.br -= dt;
  if (q.ghost > 0) q.ghost -= dt;
  if (q.grow > 0) q.grow -= dt;
  if (q.op) q.op.t -= dt;
  const l = eqTick(q.L, dt, q.R);
  if (l) {
    eqBurst(e, eqKind(l), undefined, q.lay.iw + 3 * n0); sfx('bad', .8, .6); e.nope = .4;
    q.op = { txt: eqTag(l) + ' ×', c: K.i, t: .8 };
    if (q.boss) ringShots(e.x, e.y, 8, 55); else aimShot(e.x, e.y + e.hh, 70, .05);
    eqLay(e);
  }
  if (n0 && !q.L.length) eqFree(e);
}
// a math round lands on the equation (called from numStruck, in 2D and from the 3D cockpit alike)
function eqStruck(e, m) {
  const q = e.eq, L = q.L, g0 = m.q, c = numBtnCol(g0);
  if (!L.length || (q.boss && q.boss.intro)) return;
  const n0 = L.length, t0 = L[n0 - 1], k0 = eqKind(t0), c0 = eqCost(L, q.ids), x0 = q.lay.lx, w0 = q.lay.iw + 3 * n0, h0 = e.hh;
  const had = q.lay.segs.some(s => s[1] == n0 - 1 && s[0].includes('('));      // the outer layer holds a pair of brackets
  if (!eqShot(L, g0, q.R)) { skShot(q.sk, false); e.nope = .3; q.op = { txt: 'MAX', c: K.i, t: .8 }; sfx('tick', .6, .6); return; }      // a number would leave the range
  eqGuard(L, q.ids);
  eqLay(e);
  const n1 = L.length, c1 = eqCost(L, q.ids), off = !L.includes(t0);
  skShot(q.sk, c1 < c0);                              // a step is one that leaves less to do
  e.flash = .09; e.ok = .2;
  q.op = { txt: mgLabel(g0), c, t: .8 };
  if (off && n1 < n0) {                               // a layer is gone: its frame bursts and we move in
    eqBurst(e, k0, e.x + x0, w0, h0); q.ghost = .35; q.gk = k0; q.gx = x0; q.gw = w0; q.gh = h0;
    if (had) q.br = .5;
    sfx('clear', 1.3 + .08 * max(0, q.depth - n1), .7); if (q.boss) shake(1.5);
  } else if (c1 > c0) { q.grow = .7; ringFx(e.x + q.lay.lx, e.y, w0 + 16, -60, .25, K[EQ_COL[eqKind(L[n1 - 1])]], 1); sfx('zap'); }      // it grew
  else { ringFx(e.x + q.lay.lx, e.y, 3, 50, .2, c); sfx('pick', 1.2, .6); }
  if (!n1) eqFree(e);
}
// what the solved equation pays: the plate with the number that came out, or the power-up that many times
const eqPay = q => q.fam ? [q.fam + q.x] : Array(q.x).fill(q.prize);
// the last layer is gone: the loot stands alone, equal to its number, and drops out of the very spot it sat in
function eqFree(e) {
  const q = e.eq, before = MG.filter(mgOpen).length, coins = payNow(e), ax = e.x + q.lay.ax;
  meta.zeroed = (meta.zeroed | 0) + 1; meta.coins += coins; saveMeta();
  skDone(q.sk); payFly(e, coins);
  popup(e.x, e.y - e.hh - 12, q.atom + ' = ' + eqNum(q.R) + '   +' + coins + ' ¤', K.o, q.boss ? 1 : 0);
  for (const u of MG.filter(mgOpen).slice(before)) { popup(W / 2, fieldY(.4), T('newGun') + ' ' + mgLabel(u), K[u.c], 1); sfx('select'); }
  if (q.boss) return q.boss.free(ax);
  e.hp = 0; e.dead = true;
  award(80 * q.depth, e.x, e.y);
  boom(e.x, e.y, 1.5, '7onba9', true);
  eqPay(q).forEach((id, i) => { spawnDrop(ax + i * 6, e.y, id); drops[drops.length - 1].vx = (i - (q.x - 1) / 2) * 26; });
}

// ---- loot capsules among the number enemies: one layer at first, optional, gone when the wave is over ----
function eqSpawn(depth = clamp(1 + floor(skOf('eq').s / 3), 1, 3), loot, L, bare) {
  const ids = mguns.length ? mguns.map(s => s.q.id) : mgLoadout();
  const e = mkNum(0, W / 2, fieldY(.3 + .3 * random()));
  e.T = EQ_T; e.noreq = true;
  eqState(e, depth, ids, null, loot, L);
  if (!e.eq.L.length) { e.dead = true; return null; }
  e.amp = rnd(8, max(9, W / 2 - e.hw - 6));
  // it comes boxed in armour like every other task; nothing in it crumbles until the shell is off (hullfoes.js)
  if (!bare && hullWanted()) mkHull(e, max(4, round(hullBudget() * .5)), undefined, false, { hw: e.hw + 2, hh: e.hh + 1 });
  return e;
}
// called for every new wave: not in the very first one, and not every time
function eqWave() { if (!(roundN == 1 && waveN == 1) && chance(.5)) eqSpawn(); }

// ---- 5: the boss ----
function bossEquation(loot0, L0, bare) {
  const ids = mguns.length ? mguns.map(s => s.q.id) : mgLoadout();
  // it starts plain and only later reaches three or four brackets: 2 layers at first, one more for every two levels of skill with equations
  const depth = clamp(2 + floor(skOf('eq').s / 2), 2, 6);
  const e = mkFoe('eq', W / 2, -80);
  e.elite = false; e.sh = 0; e.T = EQ_T; e.num = true; e.v = e.v0 = 0; e.nope = 0; e.ok = 0; e.ey = 1;
  const b = { id: 5, name: T('bs5'), hp: 1, max: 1, t: 0, x: W / 2, y: -80, intro: true, at: 3, seq: 0, noDrops: true, core: e, fly: null,
    grow: roundN > 5 ? 1 : 0, gt: 18 };
  const q = eqState(e, depth, ids, b, loot0, L0), L = q.L;
  b.hp = b.max = max(1, eqCost(L, ids));
  if (!bare && hullWanted()) mkHull(e, 6, undefined, false, { hw: e.hw + 2, hh: e.hh + 1 });      // the boss wears a shell too
  showBanner(b.name, T('eqHint'), K.n, 2.2);
  b.free = ax => {                                   // the loot flies from its place in the formula to the ship
    b.hp = 0;
    b.fly = { t: runT, x: ax, y: e.y, k: q.lay.k };
    later(.8, () => {
      b.fly = null;
      if (P.dead) return;
      if (q.prize == 'life') { P.perk.revive += q.x; popup(P.x, padY() - 14, '+' + q.x + ' ♥', K.i, 1); sfx('wpn', 1.4); ringFx(P.x, padY(), 4, 90, .3, K.i, 1); glowFx(P.x, padY(), 18, K.i, .35); }
      else for (const id of eqPay(q)) collect({ id });
    });
  };
  b.update = dt => {
    b.t += dt;
    const ty = 50 + e.hh;
    if (b.intro) { b.y += (ty - b.y) * min(1, dt * 1.6) + dt * 6; if (b.y >= ty - .5) b.intro = false; }
    else b.y += (ty - b.y) * min(1, dt * 4);
    b.x = W / 2 + sin(b.t * .42) * max(0, W / 2 - e.hw - 5);
    slingPath(e, b.x, b.y, dt); e.ey = b.intro ? 1 : 0;      // it flies itself, but a black hole can still take it for a turn
    if (e.nope > 0) e.nope -= dt;
    if (e.ok > 0) e.ok -= dt;
    if (e.hull) hullStep(e, dt); else if (!b.intro) eqStep(e, dt);
    const n = L.length;
    if (n) { b.hp = max(1, eqCost(L, ids)); b.max = max(b.max, b.hp); }
    if (b.intro || !n) return;
    const ph = b.hp < b.max * .35 ? 2 : b.hp < b.max * .7 ? 1 : 0;
    // late in a run it writes itself one more layer; the frame glows before it does
    if (q.warn > 0) {
      if ((q.warn -= dt) <= 0) {
        const l = L.length < EQ_DEEP && eqLayer(L[L.length - 1][0], ids, 2);
        if (l && eqShot(L, { op: l[0] == '+' ? '+' : '×', n: l[0] == '~' ? -1 : l[1] }, q.R)) { eqLay(e); popup(e.x, e.y - e.hh - 12, T('eqWrap'), K[EQ_COL[eqKind(l)]], 1); ringFx(e.x, e.y, e.hw + 20, -70, .3, K[EQ_COL[eqKind(l)]], 1); sfx('charge', 1.2, .6); }
      }
    } else if (b.grow > 0 && !e.hull && (b.gt -= dt) <= 0) { b.grow--; b.gt = 18; q.warn = 1.3; sfx('warn', 1.5, .4); }
    if ((b.at -= dt) <= 0) {
      const a = b.seq++ % 3, by = e.y + e.hh + 22;
      if (a == 0) {
        for (let i = 0; i < 2 + ph; i++) later(i * .2, () => { if (boss == b && !e.dead) aimShot(e.x, e.y + e.hh + 22, 80, .06); });
        b.at = bcd(2.4 - ph * .3);
      } else if (a == 1) {
        const k = 5 + ph * 2;
        for (let i = 0; i < k; i++) { const an = PI / 2 + (i - (k - 1) / 2) * .22; eshot(e.x, by, cos(an) * 60, sin(an) * 60, 2); }
        sfx('ebul'); b.at = bcd(2.6 - ph * .3);
      } else {
        for (let i = 0; i < 1 + ph; i++) { const m = mkFoe('mini', e.x + (i - ph / 2) * 14, by); m.vx = (i - ph / 2) * 40; }
        sfx('spawn'); b.at = bcd(2.8 - ph * .3);
      }
    }
  };
  b.draw = () => {
    if (!b.fly) return;
    const p = clamp((runT - b.fly.t) / .8, 0, 1), s = p * p * (3 - 2 * p);
    const x = b.fly.x + (P.x - b.fly.x) * s, y = b.fly.y + (padY() - 8 - b.fly.y) * s - sin(p * PI) * 24;
    eqIcon(q, round(x), round(y), p < .5 ? b.fly.k : 1);
    if (chance(.6)) part(x, y, rnd(-10, 10), rnd(-10, 10), .3, q.prize == 'life' ? '7ji' : '7on', 1);
  };
  b.pts = () => [[b.x, b.y], [b.x - 14, b.y - 8], [b.x + 14, b.y - 8], [b.x - 10, b.y + 10], [b.x + 10, b.y + 10]];
  b.cleanup = () => { e.dead = true; };
  return b;
}
BOSS_MAKERS.push(bossEquation);
