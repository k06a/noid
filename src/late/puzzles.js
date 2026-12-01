// ---------- rescue puzzles: when the last life is lost, a picture puzzle can win the run back ----------
// hurtPlayer() calls pzOpen() when the hull reaches zero with no spare life left. The world freezes and a panel
// slides in: a drawn scene, a short question and two to four answers to tap (keys 1-4). Right: two lives, and the
// ship comes back whole on the first of them. Each rescue in a run shortens the clock for the next one, and every
// second one asks a level more.
//
// A miss does not end the run. Out of time: two buttons come up under the panel, ANSWER and GIVE UP. The answer
// (shown at once after a wrong tap) is the right choice lit, the picked one crossed, and the working: a line of
// arithmetic under the panel, numbers written over the scene (see "explanations"). From there EASIER ONE asks a
// puzzle two levels lower, with the full clock, and so on down to level 1, where it stays until the player
// answers or gives up. A puzzle solved after help is worth one life, not two (PZ_HELPED), and moves the skill up
// by half a level at most. GIVE UP ends the run, as a miss always did.
//
// Difficulty follows the player. meta.pz.s is a skill from 0 to 14.9 (fifteen levels), kept between runs. The time
// to the answer is measured, and a right answer raises the skill in proportion to how fast it came (pzGain): an
// instant one by almost three levels, one that used the whole clock by a quarter. So a strong player is at their
// own ceiling in three or four puzzles, and stays there, because harder puzzles take longer. A miss or a timeout
// steps the skill down. Every kind of puzzle has a range of levels where it appears and draws itself harder as the
// level grows; meta.pz.a holds a small per-kind correction on top, so a kind the player finds easy runs ahead of
// the rest and a kind they miss falls back.
//
// A kind is { lo, hi, g(L) }: g returns { q: [en, ru], d(w, h): draw the scene, o: answers, a: index of the right
// one, oh: answer height, cols, T: seconds, qi: icons for {0} {1} in the question }. An answer is a string,
// { t, c } (coloured text) or a function (w, h) that draws a picture. Everything is drawn once into a canvas.
Object.assign(STR, {
  pzTitle: ['SOLVE TO SURVIVE', 'РЕШИ И ВЫЖИВИ'], pzLv: ['LV', 'УР'],
  pzSaved: ['SAVED!', 'СПАСЁН!'], pzTime: ['TIME IS UP', 'ВРЕМЯ ВЫШЛО'],
  pzShow: ['ANSWER', 'ОТВЕТ'], pzEasy: ['EASIER ONE', 'ПОПРОЩЕ'], pzQuit: ['GIVE UP', 'СДАТЬСЯ'],
});
const PZ_LIVES = 2;            // lives a solved puzzle gives: the ship comes back on the first of them
const PZ_HELPED = 1;           // and what it gives once an answer has been shown
const PZ_DOWN = 2;             // levels an easier one steps down
const PZ_BH = 18, PZ_QW = 62;  // the buttons under the panel: their height, the width of GIVE UP
const PZ_W = 172, PZ_BODY = 124, PZ_H = 28 + PZ_BODY + 4, PZ_SW = PZ_W - 8, PZ_IN = .6, PZ_MAX = 14, PZ_TOP = PZ_MAX + .9;      // levels 0..14, shown to the player as 1..15
const PZ_INK = ['i', 'b', 'n', 'e', 'r', 'm', '6'];
const PZ_KINDS = ['eGrunt', 'eAimer', 'eDiver', 'eMini', 'coin', 'heart'];
let pz = null;
function pzOn() { return !!pz; }
const pzY = () => max(13, round((H - 26 - PZ_H) / 2));

// ---- drawing helpers ----
// filled polygon without anti-aliasing: one scanline per pixel row, sampled at pixel centres
function poly(pts, col, out) {
  let y0 = 1e9, y1 = -1e9;
  for (const p of pts) { y0 = min(y0, p[1]); y1 = max(y1, p[1]); }
  g.fillStyle = col;
  for (let y = floor(y0); y <= ceil(y1); y++) {
    const xs = [], yc = y + .5;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      if ((a[1] <= yc) != (b[1] <= yc)) xs.push(a[0] + (yc - a[1]) / (b[1] - a[1]) * (b[0] - a[0]));
    }
    xs.sort((a, b) => a - b);
    for (let i = 0; i + 1 < xs.length; i += 2) { const xa = round(xs[i]), xb = round(xs[i + 1]); if (xb > xa) g.fillRect(xa, y, xb - xa, 1); }
  }
  if (out) pts.forEach((a, i) => { const b = pts[(i + 1) % pts.length]; line(a[0], a[1], b[0], b[1], out); });
}
const ngon = (cx, cy, r, n, rot = -PI / 2) => Array.from({ length: n }, (_, i) => [cx + cos(rot + i * TAU / n) * r, cy + sin(rot + i * TAU / n) * r]);
// six plain shapes for patterns: disc, square, triangle, diamond, cross, ring
function shape(k, cx, cy, r, col) {
  cx = round(cx); cy = round(cy);
  if (k == 1) rect(cx - r, cy - r, 2 * r + 1, 2 * r + 1, col);
  else if (k == 2) for (let i = 0; i <= 2 * r; i++) rect(cx - (i >> 1), cy - r + i, 2 * (i >> 1) + 1, 1, col);
  else if (k == 3) for (let i = -r; i <= r; i++) rect(cx - (r - abs(i)), cy + i, 2 * (r - abs(i)) + 1, 1, col);
  else if (k == 4) { const t = max(1, round(r / 3)); rect(cx - t, cy - r, 2 * t + 1, 2 * r + 1, col); rect(cx - r, cy - t, 2 * r + 1, 2 * t + 1, col); }
  else { disc(cx, cy, r, col); if (k == 5) disc(cx, cy, r - max(2, round(r * .45)), K['1']); }
}
// a pie cut into lit.length slices, clockwise from twelve o'clock
function pie(cx, cy, r, lit, col, off = K['3']) {
  cx = round(cx); cy = round(cy); r = floor(r);
  const n = lit.length;
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    if (dx * dx + dy * dy > r * r + r * .8) continue;
    let a = atan2(dx + .01, -dy);
    if (a < 0) a += TAU;
    g.fillStyle = lit[min(n - 1, floor(a / TAU * n))] ? col : off; g.fillRect(cx + dx, cy + dy, 1, 1);
  }
  if (n > 1) for (let i = 0; i < n; i++) { const a = i * TAU / n; line(cx, cy, cx + sin(a) * r, cy - cos(a) * r, K['0']); }
  circ(cx, cy, r, K.v);
}
// the same as a strip of cells
function fbar(x, y, w, h, lit, col, off = K['3']) {
  const n = lit.length;
  for (let i = 0; i < n; i++) { const a = x + round(i * w / n), b = x + round((i + 1) * w / n); rect(a, y, b - a, h, lit[i] ? col : off); rect(a, y, 1, h, K['0']); }
  rect(x, y, w, 1, K.v); rect(x, y + h - 1, w, 1, K.v); rect(x, y, 1, h, K.v); rect(x + w - 1, y, 1, h, K.v);
}
const litSet = (n, k, scatter) => { const a = Array.from({ length: n }, (_, i) => i < k); return scatter ? shuffle(a) : a; };
// a fraction written the school way: one number over the other
function frac(a, b, cx, cy, col = K.v, sc = 2) {
  const w = max(textW(a), textW(b)) * sc + 4;
  text(a, cx, cy - 7 * sc - 2, col, 1, sc); rect(cx - w / 2, cy - 1, w, sc > 1 ? 2 : 1, col); text(b, cx, cy + 3, col, 1, sc);
}
// n places inside w x h on a jittered grid: nothing overlaps, so counting stays fair
function spots(n, w, h, cell = 15, x0 = 0, y0 = 0) {
  const cols = max(1, floor(w / cell)), rows = max(1, floor(h / cell)), cw = w / cols, ch = h / rows, cells = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) cells.push([c, r]);
  return shuffle(cells).slice(0, n).map(([c, r]) => [x0 + (c + .5) * cw + rnd(-1, 1) * (cw - cell + 3) / 2, y0 + (r + .5) * ch + rnd(-1, 1) * (ch - cell + 3) / 2]);
}
// something to count: an invader, a coin or a heart
function it(k, x, y) {
  if (k == 'coin') { disc(x, y, 4, K.m); disc(x, y, 3, K.n); px(x - 1, y - 2, K.o); px(x - 2, y - 1, K.o); }
  else if (k == 'heart') text('♥', x, y - 6, K.i, 1, 2);
  else spr(k, x, y);
}
const pzIcon = k => ({ w: 13, d(x, y) { it(k, x + 6, y + 3); } });
function pzCoin(x, y, v) {
  x = round(x); y = round(y);
  disc(x, y, 9, K.l); disc(x, y, 8, K.n); circ(x, y, 6, K.m);
  text(v, x + .5, y - 3, K.k, 1);
}
function pzDie(x, y, s, n) {
  panel(x, y, s, s, K.u, K.v);
  const c = x + s / 2, m = y + s / 2, d = round(s * .27);
  const at = [[], [[0, 0]], [[-1, -1], [1, 1]], [[-1, -1], [0, 0], [1, 1]], [[-1, -1], [1, -1], [-1, 1], [1, 1]], [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]]][n];
  for (const [a, b] of at) disc(c + a * d, m + b * d, 2.5, K['2']);
}
// a number enemy, drawn large: the same plate, horns and fangs as on the field
function pzPlate(x, y, v) {
  const tr = numTier(v), col = K[['b', 'o', 'n', 'i', '6'][tr]], w = max(14, textW(v) + 6), h = 12;
  g.fillStyle = col;
  for (let i = 0; i < 2 + tr; i++) { g.fillRect(x - w + 1 + (i >> 1), y - h - 1 - i, 2, 1); g.fillRect(x + w - 3 - (i >> 1), y - h - 1 - i, 2, 1); }
  panel(x - w, y - h, 2 * w, 2 * h, col, K['1']);
  g.fillStyle = K['7'];
  for (let i = -w + 3; i < w - 3; i += 4) g.fillRect(x + i, y + h, 2, 2);
  text(v, x, y - 7, K.v, 1, 2);
}
// an angle of deg degrees, turned by a0 and centred in w x h
function pzAngleIn(w, h, R, a0, deg, col) {
  const a1 = a0 - deg * PI / 180, e = [[cos(a0) * R, sin(a0) * R], [cos(a1) * R, sin(a1) * R]];
  const cx = round(w / 2 - (min(0, e[0][0], e[1][0]) + max(0, e[0][0], e[1][0])) / 2), cy = round(h / 2 - (min(0, e[0][1], e[1][1]) + max(0, e[0][1], e[1][1])) / 2);
  for (let a = 0; a <= deg; a += 5) px(cx + cos(a0 - a * PI / 180) * 9, cy + sin(a0 - a * PI / 180) * 9, K.n);
  for (const p of e) line(cx, cy, cx + p[0], cy + p[1], col);
  disc(cx, cy, 1, K.n);
}
// figures made of unit squares (polyominoes): normal form, quarter turns, mirror image
const pzNorm = c => { const mx = min(...c.map(q => q[0])), my = min(...c.map(q => q[1])); return c.map(q => [q[0] - mx, q[1] - my]).sort((a, b) => a[1] - b[1] || a[0] - b[0]); };
const pzKey = c => pzNorm(c).join(';');
const pzRot = (c, k = 1) => { for (; k-- > 0;) c = c.map(q => [-q[1], q[0]]); return pzNorm(c); };
const pzMir = c => pzNorm(c.map(q => [-q[0], q[1]]));
// a random connected figure of m cells that no amount of turning makes equal to its mirror image
function pzPoly(m) {
  for (; ;) {
    const c = [[0, 0]];
    while (c.length < m) { const [x, y] = pick(c), [dx, dy] = pick([[1, 0], [-1, 0], [0, 1], [0, -1]]); if (!c.some(q => q[0] == x + dx && q[1] == y + dy)) c.push([x + dx, y + dy]); }
    const mk = pzKey(pzMir(c)), n = pzNorm(c);
    if (max(...n.map(q => max(q[0], q[1]))) < 4 && [0, 1, 2, 3].every(k => pzKey(pzRot(c, k)) != mk)) return n;
  }
}
function pzPolyDraw(c, cx, cy, s, col) {
  const w = max(...c.map(q => q[0])) + 1, h = max(...c.map(q => q[1])) + 1, x0 = round(cx - w * s / 2), y0 = round(cy - h * s / 2);
  for (const [x, y] of c) { rect(x0 + x * s, y0 + y * s, s + 1, s + 1, K['0']); rect(x0 + x * s + 1, y0 + y * s + 1, s - 1, s - 1, col); }
}
// a figure on squared paper: unit cells (a rectangle, or one with a corner cut out), or a slanted one given by lattice points
function pzFig(L, slant) {
  if (slant) {
    let b, t, hh, o;
    do { b = rndi(3, 8); t = pick([0, 0, rndi(1, b - 1)]); hh = rndi(2, 5); o = rndi(0, b - t); } while ((b + t) * hh % 2);
    return { pts: [[0, hh], [b, hh], [o + t, 0], [o, 0]], gw: b, gh: hh, top: t, area: (b + t) * hh / 2 };
  }
  const a = rndi(2, min(8, 3 + (L >> 1))), b = rndi(2, min(5, 2 + (L >> 1))), cells = [];
  const cut = L > 4 && a > 2 && b > 2, c = cut ? rndi(1, a - 2) : 0, d = cut ? rndi(1, b - 2) : 0, fx = chance(.5), fy = chance(.5);
  for (let y = 0; y < b; y++) for (let x = 0; x < a; x++) if (!((fx ? a - 1 - x : x) < c && (fy ? b - 1 - y : y) < d)) cells.push([x, y]);
  const has = (x, y) => cells.some(q => q[0] == x && q[1] == y);
  let per = 0;
  for (const [x, y] of cells) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!has(x + dx, y + dy)) per++;
  return { cells, gw: a, gh: b, area: cells.length, per, has, box: a * b, cut: [c, d] };
}
function pzFigDraw(f, w, h, col) {
  const s = min(14, floor((w - 16) / f.gw), floor((h - 12) / f.gh)), x0 = round((w - f.gw * s) / 2), y0 = round((h - f.gh * s) / 2);
  for (let y = -1; y <= f.gh + 1; y++) for (let x = -1; x <= f.gw + 1; x++) px(x0 + x * s, y0 + y * s, K['4']);
  if (f.pts) {
    const q = f.pts.map(p => [x0 + p[0] * s, y0 + p[1] * s]);
    poly(q, col);
    g.globalAlpha = .45;
    for (let x = 0; x <= f.gw; x++) rect(x0 + x * s, y0, 1, f.gh * s, K['0']);
    for (let y = 0; y <= f.gh; y++) rect(x0, y0 + y * s, f.gw * s, 1, K['0']);
    g.globalAlpha = 1;
    q.forEach((a, i) => { const b = q[(i + 1) % q.length]; line(a[0], a[1], b[0], b[1], K.v); });
  } else for (const [x, y] of f.cells) {
    const X = x0 + x * s, Y = y0 + y * s;
    rect(X + 1, Y + 1, s - 1, s - 1, col);
    if (!f.has(x, y - 1)) rect(X, Y, s + 1, 1, K.v);
    if (!f.has(x, y + 1)) rect(X, Y + s, s + 1, 1, K.v);
    if (!f.has(x - 1, y)) rect(X, Y, 1, s + 1, K.v);
    if (!f.has(x + 1, y)) rect(X + s, Y, 1, s + 1, K.v);
  }
}

// a clock face showing hr:mn
function pzClock(w, h, hr, mn) {
  const cx = round(w / 2), cy = round(h / 2), r = floor(h / 2) - 4;
  disc(cx, cy, r, K['1']); circ(cx, cy, r, K.v); circ(cx, cy, r + 1, K.u);
  for (let i = 0; i < 12; i++) {
    const sn = sin(i * TAU / 12), cs = -cos(i * TAU / 12), big = i % 3 == 0;
    if (big) text(i || 12, cx + sn * (r - 10) + .5, cy + cs * (r - 10) - 3, K.u, 1);
    line(cx + sn * (r - (big ? 4 : 2)), cy + cs * (r - (big ? 4 : 2)), cx + sn * r, cy + cs * r, K.v);
  }
  const hand = (a, l, col, fat) => { for (const [ox, oy] of fat ? [[0, 0], [1, 0], [0, 1]] : [[0, 0]]) line(cx + ox, cy + oy, cx + ox + sin(a) * l, cy + oy - cos(a) * l, col); };
  hand((hr % 12 + mn / 60) * TAU / 12, r * .5, K.i, 1); hand(mn * TAU / 60, r * .8, K.b);
  disc(cx, cy, 2, K.n);
}
// columns of cubes seen from a corner: hs[x][y] is the height; the pile is scaled to fit
function pzCubes(hs, a, b, w, h) {
  const top = max(...hs.flat()), th = clamp(floor((h - 6) / (a + b + 2 * top)), 2, 5), tw = 2 * th, ch = 2 * th;
  const cx = round(w / 2 + (b - a) * tw / 2), y0 = round((h - (a + b) * th - top * ch) / 2) + top * ch;
  for (let s = 0; s <= a + b - 2; s++) for (let x = 0; x < a; x++) {
    const y = s - x;
    if (y < 0 || y >= b) continue;
    for (let z = 0; z < hs[x][y]; z++) {
      const X = cx + (x - y) * tw, Y = y0 + (x + y) * th - z * ch;
      poly([[X - tw, Y - ch + th], [X, Y - ch + 2 * th], [X, Y + 2 * th], [X - tw, Y + th]], K.e, K['0']);
      poly([[X + tw, Y - ch + th], [X, Y - ch + 2 * th], [X, Y + 2 * th], [X + tw, Y + th]], K.d, K['0']);
      poly([[X, Y - ch], [X + tw, Y - ch + th], [X, Y - ch + 2 * th], [X - tw, Y - ch + th]], K.f, K['0']);
    }
  }
}
// rays from one point: secs are the angles between them in degrees, anticlockwise from a0; labs name a sector or leave it blank
function pzRays(cx, cy, R, a0, secs, labs) {
  let a = a0;
  secs.forEach((d, i) => {
    line(cx, cy, cx + cos(a) * R, cy - sin(a) * R, K.b);
    const m = a + d * PI / 360, t = labs[i];
    if (t != null) {
      for (let k = 0; k <= d; k += 4) px(cx + cos(a + k * PI / 180) * 11, cy - sin(a + k * PI / 180) * 11, t == '?' ? K.n : K.u);
      const tw = textW(t), tx = round(cx + cos(m) * 27), ty = round(cy - sin(m) * 27);
      rect(tx - tw / 2 - 1, ty - 4, tw + 3, 9, K['1']); text(t, tx + .5, ty - 3, t == '?' ? K.n : K.o, 1);
    }
    a += d * PI / 180;
  });
  disc(cx, cy, 1, K.n);
}
const deg = r => { r.o = r.o.map(v => v + '°'); return r; };

// ---- answers ----
const lv = (L, a) => a[clamp(L, 0, a.length - 1)];
const near = (v, ...ds) => shuffle(ds.flatMap(d => [v + d, v - d]));
const gcd = (a, b) => b ? gcd(b, a % b) : a;
// ---- explanations ----
// A kind may add to what g returns: x, a line of arithmetic or up to three of them, shown under the panel once
// the answer is revealed; xd(w, h), drawn over the scene (numbers on the things counted, the missing piece put
// in place); xo, a label for each answer that is a picture (the count, the fraction, the degrees it shows).
// All of it is numbers and signs, so it needs no translation.
const pm = v => v < 0 ? ' - ' + -v : ' + ' + v;                                      // a signed term in a line of sums
const once = f => { let v; return (...a) => v || (v = f(...a)); };                   // the scene and its explanation share one scatter
function pzTag(s, x, y, col = K.o) { const tw = textW(s); x = round(x); y = round(y); g.globalAlpha = .8; rect(x - (tw >> 1) - 2, y - 5, tw + 4, 11, K['0']); g.globalAlpha = 1; text(s, x + .5, y - 3, col, 1); }
function pzDash(x0, y0, x1, y1, col) { const n = max(abs(x1 - x0), abs(y1 - y0)); for (let i = 0; i <= n; i++) if (i % 4 < 2) px(round(x0 + (x1 - x0) * i / n), round(y0 + (y1 - y0) * i / n), col); }
// four numbers in rising order: the answer, the look-alikes offered first, then its neighbours
function pzNum(q, d, ans, cand = [], ex) {
  const set = [ans], lo = ans > 0 ? 1 : 0;
  for (const c of cand) if (set.length < 4 && c >= lo && c == round(c) && !set.includes(c)) set.push(c);
  for (let i = 1; set.length < 4; i++) for (const c of [ans + i, ans - i]) if (set.length < 4 && c >= lo && !set.includes(c)) set.push(c);
  set.sort((a, b) => a - b);
  return { q, d, o: set.map(String), a: set.indexOf(ans), ...ex };
}
// up to four fractions [k, n], no two equal in value, the answer among them
function pzFracSet(A, cand, top = 99) {
  const set = [A];
  for (const f of cand.concat([[1, 2], [1, 3], [2, 3], [1, 4], [3, 4], [2, 5], [3, 5]])) if (set.length < 4 && f[0] > 0 && f[0] < f[1] && f[1] <= top && set.every(s => abs(s[0] / s[1] - f[0] / f[1]) > .001)) set.push(f);
  return shuffle(set);
}

// ---- the kinds ----
const PZT = {
  // how many are there
  count: { lo: 0, hi: 3, g(L) {
    const [a, b] = lv(L, [[2, 5], [4, 8], [6, 12], [9, 16], [12, 20]]), n = rndi(a, b), k = pick(PZ_KINDS), sp = once(spots);
    return pzNum(['HOW MANY?', 'СКОЛЬКО?'], (w, h) => { for (const [x, y] of sp(n, w - 10, h - 10, 15, 5, 5)) it(k, x, y); }, n, near(n, 1, 2), { xd() { sp().forEach(([x, y], i) => textS(i + 1, round(x) + 7, round(y), K.o, 1)); } });
  } },
  // how many of one kind in a mixed crowd
  pick1: { lo: 2, hi: 6, g(L) {
    const ks = shuffle(PZ_KINDS.slice(0, 4)).slice(0, L > 3 ? 3 : 2), ns = ks.map(() => rndi(2, 4 + L)), all = [];
    ks.forEach((k, i) => { for (let j = 0; j < ns[i]; j++) all.push(k); });
    const sp = once(spots);
    return pzNum(['HOW MANY {0}?', 'СКОЛЬКО {0}?'], (w, h) => { sp(all.length, w - 10, h - 10, 15, 5, 5).forEach(([x, y], i) => it(all[i], x, y)); },
      ns[0], [...ns.slice(1), all.length, ...near(ns[0], 1, 2)], { qi: [pzIcon(ks[0])], xd() { let c = 0; sp().forEach(([x, y], i) => { if (all[i] == ks[0]) textS(++c, round(x) + 7, round(y), K.o, 1); }); } });
  } },
  // which heap is bigger (or smaller): tap the heap itself
  more: { lo: 0, hi: 4, g(L) {
    const m = L > 1 ? 3 : 2, gap = L < 1 ? 3 : L < 3 ? 2 : 1, less = L > 0 && chance(.4), b = rndi(2 + L, 4 + 2 * L);
    const cs = shuffle(Array.from({ length: m }, (_, i) => b + i * gap)), k = pick(['eMini', 'coin']);
    return { q: less ? ['WHERE ARE FEWER?', 'ГДЕ МЕНЬШЕ?'] : ['WHERE ARE MORE?', 'ГДЕ БОЛЬШЕ?'], oh: 84, a: cs.indexOf((less ? min : max)(...cs)), xo: cs.map(String), x: cs.slice().sort((p, q) => p - q).join(' < '),
      o: cs.map(c => (w, h) => { for (const [x, y] of spots(c, w - 8, h - 8, 12, 4, 4)) it(k, x, y); }) };
  } },
  // dice: add the dots, later take one die away
  dice: { lo: 0, hi: 4, g(L) {
    const m = L > 2 ? 3 : 2, v = Array.from({ length: m }, () => rndi(1, L < 1 ? 3 : 6)), sub = L > 3 && v[0] + v[1] > v[2];
    const ans = v[0] + v[1] + (m > 2 ? (sub ? -v[2] : v[2]) : 0);
    return pzNum(sub ? ['COUNT IT', 'ПОСЧИТАЙ'] : ['HOW MANY DOTS?', 'СКОЛЬКО ТОЧЕК?'], (w, h) => {
      const s = 30, gap = 16, x0 = round((w - m * s - (m - 1) * gap) / 2), y = round((h - s) / 2);
      v.forEach((n, i) => { const x = x0 + i * (s + gap); pzDie(x, y, s, n); if (i) text(sub && i == 2 ? '-' : '+', x - gap / 2, y + 8, K.o, 1, 2); });
    }, ans, near(ans, 1, 2), { x: v[0] + ' + ' + v[1] + (m > 2 ? (sub ? ' - ' : ' + ') + v[2] : '') + ' = ' + ans });
  } },
  // ten-frames: how many are filled, or how many are still empty
  frame: { lo: 1, hi: 5, g(L) {
    const fr = L < 2 ? 1 : L < 4 ? 2 : 3, n = fr == 1 ? rndi(3, 9) : rndi(fr * 10 - 9, fr * 10 - 1), emp = L > 1 && chance(.35), ans = emp ? fr * 10 - n : n;
    const c = lv(fr - 1, [18, 15, 12]), col = K[pick(PZ_INK)];
    return pzNum(emp ? ['HOW MANY EMPTY?', 'СКОЛЬКО ПУСТЫХ?'] : ['HOW MANY?', 'СКОЛЬКО?'], (w, h) => {
      const fh = 2 * c + 1, gap = 5, x0 = round((w - 5 * c) / 2), y0 = round((h - fr * fh - (fr - 1) * gap) / 2);
      for (let f = 0; f < fr; f++) for (let i = 0; i < 10; i++) {
        const x = x0 + (i % 5) * c, y = y0 + f * (fh + gap) + (i / 5 | 0) * c;
        rect(x, y, c + 1, c + 1, K['4']); rect(x + 1, y + 1, c - 1, c - 1, K['1']);
        if (f * 10 + i < n) disc(x + c / 2, y + c / 2, c * .32, col);
      }
    }, ans, [emp ? n : fr * 10 - n, ...near(ans, 1, 2, 10)], { x: emp ? fr * 10 + ' - ' + n + ' = ' + ans : fr > 1 ? '10 + '.repeat(fr - 1) + (n - fr * 10 + 10) + ' = ' + n : n > 5 ? '5 + ' + (n - 5) + ' = ' + n : '' + n });
  } },
  // some are crossed out: how many are left
  left: { lo: 1, hi: 4, g(L) {
    const n = rndi(4 + L, 7 + 3 * L), k = rndi(1, min(n - 1, 2 + 2 * L)), kind = pick(PZ_KINDS), gone = new Set(shuffle([...Array(n).keys()]).slice(0, k));
    return pzNum(['HOW MANY ARE LEFT?', 'СКОЛЬКО ОСТАЛОСЬ?'], (w, h) => {
      const per = n > 12 ? 7 : n > 5 ? ceil(n / 2) : n, rows = ceil(n / per), c = 18, x0 = (w - per * c) / 2 + c / 2, y0 = (h - rows * c) / 2 + c / 2;
      for (let i = 0; i < n; i++) {
        const x = round(x0 + (i % per) * c), y = round(y0 + (i / per | 0) * c);
        if (!gone.has(i)) { it(kind, x, y); continue; }
        g.globalAlpha = .3; it(kind, x, y); g.globalAlpha = 1;
        for (let j = -5; j <= 5; j++) { px(x + j, y + j, K.i); px(x + j, y - j, K.i); }
      }
    }, n - k, [k, n, ...near(n - k, 1, 2)], { x: n + ' - ' + k + ' = ' + (n - k) });
  } },
  // rows and columns: multiply instead of counting; later a corner is missing
  grid: { lo: 2, hi: 7, g(L) {
    const [ra, rb, ca, cb] = lv(L - 2, [[2, 3, 2, 5], [2, 4, 3, 6], [3, 5, 4, 8], [3, 6, 5, 9], [4, 6, 5, 10], [4, 6, 6, 10]]), r = rndi(ra, rb), c = rndi(ca, cb);
    const hole = L > 4, hr = hole ? rndi(1, r - 2) : 0, hc = hole ? rndi(1, c - 2) : 0, ans = r * c - hr * hc, k = pick(['coin', 'eMini']);
    return pzNum(['HOW MANY?', 'СКОЛЬКО?'], (w, h) => {
      const s = min(16, floor((w - 8) / c), floor((h - 8) / r)), x0 = (w - c * s) / 2 + s / 2, y0 = (h - r * s) / 2 + s / 2;
      for (let i = 0; i < r; i++) for (let j = 0; j < c; j++) if (i < r - hr || j < c - hc) it(k, round(x0 + j * s), round(y0 + i * s));
    }, ans, [...(hole ? [r * c] : []), ...shuffle([ans + r, ans - r, ans + c, ans - c, r + c]), ...near(ans, 1, 2)], { x: r + ' × ' + c + (hole ? ' - ' + hr + ' × ' + hc : '') + ' = ' + ans });
  } },
  // what part is filled: name the fraction
  pie: { lo: 2, hi: 8, g(L) {
    const n = pick(lv(L - 2, [[2, 3, 4], [3, 4, 5], [4, 5, 6, 8], [6, 8, 9, 10], [6, 8, 10, 12]])), k = rndi(1, n - 1), d = L > 4 ? gcd(k, n) : 1, A = [k / d, n / d];
    const lit = litSet(n, k, L > 3), bar = chance(.35), col = K[pick(PZ_INK)];
    const set = pzFracSet(A, shuffle([[A[1] - A[0], A[1]], [A[0], A[1] + 1], [A[0] + 1, A[1] + 1], [A[0] + 1, A[1]], [A[0], A[1] - 1], [A[0] - 1, A[1]], [k, n + 1], [n - k, n]]));
    return { q: ['WHAT PART IS FILLED?', 'КАКАЯ ЧАСТЬ ЗАКРАШЕНА?'], x: k + '/' + n + (d > 1 ? ' = ' + A[0] + '/' + A[1] : ''), oh: 38, a: set.indexOf(A), o: set.map(f => (w, h) => frac(f[0], f[1], w / 2, h / 2)),
      d: (w, h) => bar ? fbar(round(w / 2 - 60), round(h / 2 - 12), 120, 24, lit, col) : pie(w / 2, h / 2, min(38, h / 2 - 4), lit, col) };
  } },
  // the other way round: a fraction is written, find its picture (later an equal one cut into more slices)
  pick2: { lo: 3, hi: 9, g(L) {
    const eq = L > 5, n = pick(lv(L - 3, [[3, 4], [4, 5, 6], [5, 6, 8], [3, 4, 5, 6]])), k = rndi(1, n - 1), m = eq ? 2 : 1, A = [k * m, n * m];
    const set = pzFracSet(A, shuffle([[A[0] + 1, A[1]], [A[0] - 1, A[1]], [A[0], A[1] + 1], [A[0], A[1] - 1], [A[1] - A[0], A[1]], [k, n + 1], [k + 1, n * m]]), 12);
    const bar = A[1] < 9 && chance(.3), col = K[pick(PZ_INK)];
    return { q: ['FIND THIS PART', 'НАЙДИ ЭТУ ДОЛЮ'], xo: set.map(f => f[0] + '/' + f[1]), x: eq ? k + '/' + n + ' = ' + A[0] + '/' + A[1] : '', oh: 44, a: set.indexOf(A), d: (w, h) => frac(k, n, w / 2, h / 2, K.o, 3),
      o: set.map(f => (w, h) => { const lit = litSet(f[1], f[0], L > 4); bar ? fbar(3, round(h / 2 - 8), w - 6, 16, lit, col) : pie(w / 2, h / 2, 17, lit, col); }) };
  } },
  // two or three pictures: where is more (or less) filled
  cmp: { lo: 4, hi: 11, g(L) {
    const m = L > 5 ? 3 : 2, mx = 3 + min(L, 7), less = chance(.4), dl = L > 6 ? .05 : .09;
    let fs = [[1, 2], [3, 4], [1, 4]].slice(0, m);
    for (let t = 0; t < 200; t++) {
      const c = Array.from({ length: m }, () => { const n = rndi(2, mx); return [rndi(1, n - 1), n]; }), v = c.map(f => f[0] / f[1]).sort((a, b) => a - b);
      if (v.every((x, i) => !i || x - v[i - 1] > dl) && (L < 5 || new Set(c.map(f => f[1])).size == m)) { fs = c; break; }
    }
    const vals = fs.map(f => f[0] / f[1]), col = K[pick(PZ_INK)], bar = chance(.4);
    return { q: less ? ['WHERE IS LESS FILLED?', 'ГДЕ ЗАКРАШЕНО МЕНЬШЕ?'] : ['WHERE IS MORE FILLED?', 'ГДЕ ЗАКРАШЕНО БОЛЬШЕ?'], oh: 70, a: vals.indexOf((less ? min : max)(...vals)), xo: fs.map(f => f[0] + '/' + f[1]), x: fs.slice().sort((p, q) => p[0] / p[1] - q[0] / q[1]).map(f => f[0] + '/' + f[1]).join(' < '),
      o: fs.map((f, i) => (w, h) => { const lit = litSet(f[1], f[0], L > 5); (L > 6 ? i % 2 : bar) ? fbar(4, round(h / 2 - 10), w - 8, 20, lit, col) : pie(w / 2, h / 2, min(26, w / 2 - 4), lit, col); }) };
  } },
  // a number line with a pointer: steps of 1, then 2, 5, 10..., negative numbers, decimals
  line: { lo: 1, hi: 9, g(L) {
    let a = 0, st = 1, n = 10, lab = 5, den = 1;
    if (L == 2) n = 20;
    else if (L == 3) st = pick([2, 10]);
    else if (L == 4) { st = pick([5, 10]); a = rndi(1, 5) * st; }
    else if (L == 5 || L == 6) { st = pick(L == 5 ? [2, 5, 20] : [3, 15, 25, 50]); a = rndi(0, 9) * st; n = pick([8, 10]); lab = n; }
    else if (L == 7) { st = pick([1, 2, 5]); a = -st * rndi(3, 8); lab = n; }
    else if (L > 7) { den = pick([10, 4, 2, 5]); a = rndi(0, 3) * den; n = den == 4 ? 8 : 10; lab = n; }
    const val = i => '' + +((a + i * st) / den).toFixed(2);
    let i;
    do i = rndi(1, n - 1); while (i % lab == 0);
    const set = [i];
    for (const j of [...shuffle([i - 1, i + 1, i - 2, i + 2]), i + 3, i - 3, i + 4, i - 4]) if (set.length < 4 && j > 0 && j < n && j % lab && !set.includes(j)) set.push(j);
    set.sort((x, y) => x - y);
    const b0 = i - i % lab, stv = '' + +(st / den).toFixed(2);
    return { q: ['WHAT NUMBER IS IT?', 'КАКОЕ ЭТО ЧИСЛО?'], x: val(b0) + ' + ' + (stv == '1' ? i - b0 : i - b0 > 1 ? (i - b0) + ' × ' + stv : stv) + ' = ' + val(i), o: set.map(val), a: set.indexOf(i), d(w, h) {
      const x0 = 14, x1 = w - 14, y = round(h * .62), X = j => round(x0 + (x1 - x0) * j / n), x = X(i);
      rect(x0 - 8, y, x1 - x0 + 17, 1, K.u);
      for (let j = 0; j <= n; j++) { const big = j % lab == 0; rect(X(j), y - (big ? 5 : 3), 1, big ? 11 : 7, big ? K.v : K.t); if (big) text(val(j), X(j) + .5, y + 10, K.v, 1); }
      panel(x - 6, y - 30, 13, 13, K.n, K['2']); text('?', x + .5, y - 27, K.n, 1);
      for (let k = 0; k < 4; k++) rect(x - 3 + k, y - 15 + k, 7 - 2 * k, 1, K.n);
      rect(x, y - 9, 1, 13, K.n);
    } };
  } },
  // a balanced scale: what does the unknown crate weigh
  scale: { lo: 2, hi: 10, g(L) {
    const f = L < 4 ? 0 : L < 5 ? pick([0, 1]) : L < 6 ? pick([2, 3]) : pick([3, 4, 5]);
    const x = rndi(1, lv(L - 2, [6, 9, 15, 12, 12, 15, 20, 25])), a = rndi(1, lv(L - 2, [5, 9, 20, 12, 15, 20, 30, 40])), b = rndi(1, 9);
    let sides = [[['?', a], [x + a]], [['?', a, b], [x + a + b]], [['?', '?'], [2 * x]], [['?', '?', a], [2 * x + a]], [['?', '?', '?', a], [3 * x + a]], [['?', '?', a], ['?', x + a]]][f];
    const xs = [[x + a + ' - ' + a + ' = ' + x], [x + a + b + ' - ' + a + ' - ' + b + ' = ' + x], [2 * x + ' ÷ 2 = ' + x], ['(' + (2 * x + a) + ' - ' + a + ') ÷ 2 = ' + x], ['(' + (3 * x + a) + ' - ' + a + ') ÷ 3 = ' + x], ['? + ? + ' + a + ' = ? + ' + (x + a), '? = ' + (x + a) + ' - ' + a + ' = ' + x]][f];
    if (chance(.5)) sides = [sides[1], sides[0]];
    const crate = (v, x0, y0, dry) => { const cw = max(15, textW(v) + 6), un = v == '?'; if (!dry) { panel(x0, y0, cw, 15, K[un ? 'i' : 'b'], K[un ? 'g' : '8']); text(v, x0 + cw / 2 + .5, y0 + 4, K[un ? '7' : 'v'], 1); } return cw; };
    return pzNum(['HOW HEAVY IS {0}?', 'СКОЛЬКО ВЕСИТ {0}?'], (w, h) => {
      const cx = round(w / 2), by = h - 6, ty = by - 64, arm = 46;
      poly([[cx + .5, ty + 2], [cx + 10, by], [cx - 9, by]], K['4'], K.u);
      rect(cx - 16, by, 33, 2, K.u); rect(cx - arm - 6, ty, 2 * arm + 13, 2, K.v); disc(cx, ty + 1, 3, K.n);
      sides.forEach((side, s) => {
        const mx = cx + (s ? arm : -arm), py = ty + 46;
        line(mx, ty + 2, mx - 28, py, K.t); line(mx, ty + 2, mx + 28, py, K.t); rect(mx - 34, py, 69, 2, K.v);
        let x0 = round(mx - (side.reduce((q, v) => q + crate(v, 0, 0, 1) + 2, -2)) / 2);
        for (const v of side) x0 += crate(v, x0, py - 15) + 2;
      });
    }, x, [2 * x, x + a, abs(x - a), ...near(x, 1, 2)], { x: xs, qi: [{ w: 11, d(x0, y0) { panel(x0, y0 - 2, 11, 11, K.i, K.g); text('?', x0 + 6, y0, K['7'], 1); } }] });
  } },
  // picture sums: each invader stands for a number
  icons: { lo: 5, hi: 14, g(L) {
    const [A, B, C] = shuffle(PZ_KINDS.slice(0, 4)), a = rndi(2, 6 + L), b = rndi(1, 5 + L), c = rndi(1, 9), hi = max(a, b) + 1, lo = min(a, b);
    let rows = [[[A, '+', A], 2 * a], [[A, '+', B], a + b]], ask = B, ans = b, xs = [2 * a + ' ÷ 2 = ' + a, a + b + ' - ' + a + ' = ' + b];
    const m1 = rndi(2, 9), m2 = rndi(2, 9), mh = max(m1, m2) + 1, ml = min(m1, m2);
    if (L > 12) { rows = [[[A, '×', B], mh * ml], [[A, '-', B], mh - ml]]; ask = chance(.5) ? A : B; ans = ask == A ? mh : ml; xs = [mh + ' × ' + ml + ' = ' + mh * ml, mh + ' - ' + ml + ' = ' + (mh - ml)]; }      // a product and a difference
    else if (L > 10) { rows = [[[A, '×', A], m1 * m1], [[A, '×', B], m1 * m2], [[B, '+', C], m2 + c]]; ask = C; ans = c; xs = [m1 + ' × ' + m1 + ' = ' + m1 * m1, m1 * m2 + ' ÷ ' + m1 + ' = ' + m2, m2 + c + ' - ' + m2 + ' = ' + c]; }
    else if (L > 8) { rows = [[[A, '+', B], hi + lo], [[A, '-', B], hi - lo]]; ask = chance(.5) ? A : B; ans = ask == A ? hi : lo; xs = ['(' + (hi + lo) + ' + ' + (hi - lo) + ') ÷ 2 = ' + hi, hi + lo + ' - ' + hi + ' = ' + lo]; }
    else if (L > 6) { rows = [[[A, '+', A, '+', A], 3 * a], [[A, '+', B, '+', B], a + 2 * b], [[B, '+', C], b + c]]; ask = C; ans = c; xs = [3 * a + ' ÷ 3 = ' + a, '(' + (a + 2 * b) + ' - ' + a + ') ÷ 2 = ' + b, b + c + ' - ' + b + ' = ' + c]; }
    return pzNum(['WHAT IS {0} WORTH?', 'СКОЛЬКО СТОИТ {0}?'], (w, h) => {
      const rh = 24, y0 = round((h - rows.length * rh) / 2);
      rows.forEach(([tk, v], r) => {
        const y = y0 + r * rh + 12;
        let x = round((w - tk.length * 17 - 17 - textW(v) * 2) / 2) + 8;
        for (const t of tk) { if (t.length > 1) it(t, x, y); else text(t, x, y - 7, K.u, 1, 2); x += 17; }
        text('=', x, y - 7, K.u, 1, 2); text(v, x + 11, y - 7, K.o, 0, 2);
      });
    }, ans, [a, b, ...near(ans, 1, 2)], { qi: [pzIcon(ask)], T: 26, x: xs });
  } },
  // a repeating row of shapes: what comes next (later two rhythms at once, and a gap in the middle)
  next: { lo: 0, hi: 5, g(L) {
    const sh = shuffle([0, 1, 2, 3, 4, 5]), co = shuffle(PZ_INK.slice()), n = 8;
    let el, hole = n - 1, per;
    if (L < 3) { const u = pick(lv(L, [['AB'], ['AB', 'ABC', 'AAB'], ['ABB', 'AABB', 'ABC', 'ABAC']])); per = [u.length]; el = i => { const k = u.charCodeAt(i % u.length) - 65; return [sh[k], co[k]]; }; }
    else { const p = pick([[2, 3], [3, 2], [3, 4]]); per = p; el = i => [sh[i % p[0]], co[i % p[1]]]; if (L > 3) hole = rndi(L > 4 ? 2 : 5, n - 1); }
    const A = el(hole), key = e => e.join(), set = [A];
    for (const e of [...shuffle([[A[0], el(hole + 1)[1]], [el(hole + 1)[0], A[1]], el(hole + 1), el(hole + 2)]), [sh[4], A[1]], [A[0], co[5]], [sh[5], co[6]]]) if (set.length < 4 && !set.some(s => key(s) == key(e))) set.push(e);
    shuffle(set);
    return { q: hole < n - 1 ? ['WHAT IS MISSING?', 'ЧЕГО НЕ ХВАТАЕТ?'] : ['WHAT COMES NEXT?', 'ЧТО ДАЛЬШЕ?'], oh: 30, a: set.indexOf(A), o: set.map(e => (w, h) => shape(e[0], w / 2, h / 2, 9, K[e[1]])), d(w, h) {
      const c = 20, x0 = round((w - n * c) / 2) + c / 2, y = round(h / 2);
      for (let i = 0; i < n; i++) {
        if (i == hole) { panel(x0 + i * c - 9, y - 9, 19, 19, K.n, K['2']); text('?', x0 + i * c + .5, y - 3, K.n, 1); }
        else { const e = el(i); shape(e[0], x0 + i * c, y, 7, K[e[1]]); }
      }
    }, xd(w, h) {                  // the piece in its place, and the rhythm marked off: shapes under the row, colours over it
      const c = 20, x0 = round((w - n * c) / 2) + c / 2, y = round(h / 2);
      panel(x0 + hole * c - 9, y - 9, 19, 19, K.r, K['1']); shape(A[0], x0 + hole * c, y, 7, K[A[1]]);
      per.forEach((p, k) => { for (let i = 0; i < n; i += p) { const xa = x0 + i * c - 8, wd = min(p, n - i) * c - 4, yy = y + (k ? -15 : 14); rect(xa, yy, wd, 1, K.u); rect(xa, yy - (k ? 0 : 2), 1, 3, K.u); if (i + p <= n) rect(xa + wd - 1, yy - (k ? 0 : 2), 1, 3, K.u); } });
    } };
  } },
  // towers of blocks that grow by a rule: how tall is the next one
  stairs: { lo: 2, hi: 9, g(L) {
    const a = rndi(1, 3), d = rndi(1, 3), fib = [1, 2, 3, 5, 8, 13], kind = L < 6 ? 0 : rndi(1, 4), m = L < 6 || kind == 4 ? 5 : 4;
    const s = L < 3 ? i => a + i : L < 5 ? i => a + i * (d + (L > 3)) : L < 6 ? i => a + (m - i) * (d + 1) : [0, i => (i + 1) * (i + 2) / 2, i => 1 << i, i => (i + 1) * (i + 1), i => fib[i]][kind];
    const vals = Array.from({ length: m }, (_, i) => s(i)), ans = s(m), top = max(...vals, ans);
    return pzNum(['HOW MANY COME NEXT?', 'СКОЛЬКО БУДЕТ ДАЛЬШЕ?'], (w, h) => {
      const bs = min(8, floor((h - 18) / top)), cw = min(24, floor((w - 8) / (m + 1))), x0 = round((w - (m + 1) * cw) / 2), by = h - 12;
      for (let i = 0; i <= m; i++) {
        const x = x0 + i * cw + 2, bw = cw - 4;
        if (i == m) { panel(x, by - 15, bw, 15, K.n, K['2']); text('?', x + bw / 2 + .5, by - 11, K.n, 1); continue; }
        for (let k = 0; k < vals[i]; k++) rect(x, by - (k + 1) * bs + 1, bw, bs - 1, K[k % 2 ? 'a' : 'b']);
        text(vals[i], x + bw / 2 + .5, by + 3, K.u, 1);
      }
    }, ans, [vals[m - 1] + vals[1] - vals[0], 2 * vals[m - 1], ...near(ans, 1, 2)], { x: (kind == 2 ? vals[m - 1] + ' × 2' : kind == 3 ? m + 1 + ' × ' + (m + 1) : kind == 4 ? vals[m - 2] + ' + ' + vals[m - 1] : vals[m - 1] + pm(ans - vals[m - 1])) + ' = ' + ans });
  } },
  // squared paper: the area of a figure, later with a corner cut out or slanted sides
  area: { lo: 3, hi: 11, g(L) {
    const f = pzFig(L, L > 6 && chance(.6)), col = K[pick(PZ_INK)];
    return pzNum(['AREA IN CELLS?', 'ПЛОЩАДЬ В КЛЕТКАХ?'], (w, h) => pzFigDraw(f, w, h, col), f.area, [f.per || f.gw * f.gh, f.box, ...near(f.area, 1, 2)],
      { x: (f.pts ? (f.top ? '(' + f.gw + ' + ' + f.top + ')' : f.gw) + ' × ' + f.gh + ' ÷ 2' : f.gw + ' × ' + f.gh + (f.box > f.area ? ' - ' + f.cut[0] + ' × ' + f.cut[1] : '')) + ' = ' + f.area });
  } },
  // and its perimeter
  perim: { lo: 4, hi: 10, g(L) {
    const f = pzFig(L + 1), col = K[pick(PZ_INK)];
    return pzNum(['PERIMETER?', 'ПЕРИМЕТР?'], (w, h) => pzFigDraw(f, w, h, col), f.per, [f.area, f.gw + f.gh, ...near(f.per, 2, 4)], { x: '2 × (' + f.gw + ' + ' + f.gh + ') = ' + f.per });
  } },
  // a polygon: count its corners
  sides: { lo: 0, hi: 2, g(L) {
    const n = rndi(3, 5 + L + (L > 1)), rot = rnd(TAU), col = K[pick(PZ_INK)], rr = Array.from({ length: n }, () => L > 1 ? rnd(.7, 1) : 1);
    const at = (w, h) => ngon(0, 0, h / 2 - 8, n, rot).map((p, i) => [w / 2 + p[0] * rr[i], h / 2 + p[1] * rr[i]]);
    return pzNum(['HOW MANY CORNERS?', 'СКОЛЬКО УГЛОВ?'], (w, h) => {
      const pts = at(w, h);
      poly(pts, col, K.v);
      for (const p of pts) disc(p[0], p[1], 2, K.n);
    }, n, near(n, 1, 2), { xd(w, h) { at(w, h).forEach((p, i) => pzTag(i + 1, p[0], p[1])); } });
  } },
  // half a drawing and a mirror: pick the half that completes it
  mirror: { lo: 3, hi: 11, g(L) {
    const c = L < 5 ? 3 : L < 10 ? 4 : 5, r = L < 4 ? 3 : L < 7 ? 4 : L < 10 ? 5 : 6, col = K[pick(PZ_INK)], key = m => m.join('/');
    let m, set;
    for (let t = 0; t < 60; t++) {
      m = Array.from({ length: r }, () => Array.from({ length: c }, () => +chance(.5)));
      const mir = m.map(q => q.slice().reverse()), bad = mir.map(q => q.slice());
      bad[rndi(0, r - 1)][rndi(0, c - 1)] ^= 1;
      set = [mir];
      for (const o of [m, mir.slice().reverse(), bad, m.slice().reverse()]) if (set.length < 4 && !set.some(s => key(s) == key(o))) set.push(o);
      if (set.length == 4) break;
    }
    const A = set[0], os = 7;
    const cells = (mm, x0, y0, s) => { rect(x0, y0, c * s + 1, r * s + 1, K['3']); mm.forEach((q, y) => q.forEach((v, x) => rect(x0 + x * s + 1, y0 + y * s + 1, s - 1, s - 1, v ? col : K['1']))); };
    shuffle(set);
    return { q: ['FINISH THE MIRROR IMAGE', 'ДОРИСУЙ ОТРАЖЕНИЕ'], oh: r * os + 9, a: set.indexOf(A), o: set.map(o => (w, h) => cells(o, round((w - c * os) / 2), round((h - r * os) / 2), os)), d(w, h) {
      const s = min(12, floor((h - 8) / r)), mx = round(w / 2), y0 = round((h - r * s) / 2);
      cells(m, mx - c * s - 3, y0, s); cells(m.map(q => q.map(() => 0)), mx + 3, y0, s);
      for (let y = y0 - 3; y < y0 + r * s + 4; y += 3) rect(mx, y, 1, 2, K.n);
      text('?', mx + 4 + c * s / 2, y0 + r * s / 2 - 3, K.n, 1);
    }, xd(w, h) { const s = min(12, floor((h - 8) / r)); cells(A, round(w / 2) + 3, round((h - r * s) / 2), s); } };
  } },
  // a clock face: read the time; at the top levels, the time some minutes later
  clock: { lo: 2, hi: 9, g(L) {
    const st = lv(L - 2, [60, 30, 15, 5]), hr = rndi(1, 12), mn = rndi(0, 60 / st - 1) * st, add = L > 5 ? pick([15, 20, 30, 45, 50]) : 0, ds = st == 60 ? 30 : st;
    const fmt = t => { t = ((t % 720) + 720) % 720; return (floor(t / 60) || 12) + ':' + ('0' + t % 60).slice(-2); };
    const t0 = hr % 12 * 60 + mn, t1 = t0 + add, A = fmt(t1), set = [A];
    for (const c of [(mn / 5 % 12) * 60 + (hr % 12) * 5 + add, ...shuffle([t1 + 60, t1 - 60, t1 + ds, t1 - ds, t0, t1 + 5, t1 - 5])].map(fmt)) if (set.length < 4 && !set.includes(c)) set.push(c);
    shuffle(set);
    return { q: add ? ['TIME IN ' + add + ' MIN?', 'ВРЕМЯ ЧЕРЕЗ ' + add + ' МИН?'] : ['WHAT TIME IS IT?', 'КОТОРЫЙ ЧАС?'], o: set, a: set.indexOf(A), x: [...(mn ? [mn / 5 + ' × 5 = ' + mn] : []), add ? fmt(t0) + ' + 0:' + add + ' = ' + A : fmt(t0)], d(w, h) {
      pzClock(w, h, hr, mn);
    } };
  } },
  // a pile of cubes seen from a corner: count them all, the hidden ones too
  cubes: { lo: 3, hi: 12, g(L) {
    const [a, b, hm] = lv(L - 3, [[2, 2, 2], [3, 2, 2], [3, 3, 2], [3, 3, 3], [4, 3, 3], [4, 4, 3], [4, 4, 4], [5, 4, 4], [5, 5, 4], [5, 5, 5]]);
    let hs, n;
    do {                // heights fall away from the back corner, so every column shows its top
      hs = []; n = 0;
      for (let x = 0; x < a; x++) { hs[x] = []; for (let y = 0; y < b; y++) n += hs[x][y] = max(0, min(x ? hs[x - 1][y] : hm, y ? hs[x][y - 1] : hm) - (x + y ? pick([0, 0, 1, 1, 2]) : 0)); }
    } while (n < a + b);
    const lay = Array.from({ length: hm }, (_, z) => hs.flat().filter(v => v > z).length).filter(v => v);      // layer by layer, from the floor up
    return pzNum(['HOW MANY CUBES?', 'СКОЛЬКО КУБИКОВ?'], (w, h) => pzCubes(hs, a, b, w, h), n, [a * b, ...near(n, 1, 2, 3)], { T: 20, x: lay.length > 1 ? lay.join(' + ') + ' = ' + n : '' + n });
  } },
  // coins with a value on each: how much altogether
  coins: { lo: 2, hi: 8, g(L) {
    const den = lv(L - 2, [[1, 2], [1, 2, 5], [1, 2, 5, 10], [2, 5, 10], [5, 10, 20], [5, 10, 20, 50]]), m = rndi(3, min(9, 3 + L)), cs = Array.from({ length: m }, () => pick(den)), ans = cs.reduce((x, y) => x + y);
    return pzNum(['HOW MUCH IN ALL?', 'СКОЛЬКО ВСЕГО?'], (w, h) => { spots(m, w - 12, h - 12, 22, 6, 6).forEach(([x, y], i) => pzCoin(x, y, cs[i])); }, ans, [m, ...near(ans, 1, 2, 5, 10)],
      { x: den.filter(v => cs.includes(v)).map(v => { const c = cs.filter(q => q == v).length; return c > 1 ? c + '×' + v : '' + v; }).join(' + ') + ' = ' + ans });
  } },
  // a bar chart: read one bar, add two, find a difference, add them all
  bars: { lo: 3, hi: 14, g(L) {
    const u = lv(L - 3, [1, 1, 2, 5, 10, 10, 25]), m = rndi(3, L > 5 ? 5 : 4), cols = shuffle(PZ_INK.slice()).slice(0, m);
    const mode = L < 5 ? 0 : L < 7 ? 1 : L < 10 ? pick([1, 2, 3]) : pick([2, 3, 4, 4]);
    let vs;
    do vs = Array.from({ length: m }, () => rndi(1, 8)); while (mode == 4 && vs.reduce((x, y) => x + y) % m);      // the average has to come out whole
    let i = rndi(0, m - 1), j = (i + rndi(1, m - 1)) % m;
    if (mode == 2 && vs[i] == vs[j]) vs[j] = vs[j] > 1 ? vs[j] - 1 : 2;
    if (mode == 2 && vs[i] < vs[j]) [i, j] = [j, i];
    const ans = u * [vs[i], vs[i] + vs[j], vs[i] - vs[j], vs.reduce((x, y) => x + y), vs.reduce((x, y) => x + y) / m][mode], sw = k => ({ w: 8, d(x, y) { rect(x, y - 1, 8, 8, K[cols[k]]); } });
    return pzNum([['HOW TALL IS {0}?', 'КАКОЙ ВЫСОТЫ {0}?'], ['{0} + {1} = ?', '{0} + {1} = ?'], ['{0} - {1} = ?', '{0} - {1} = ?'], ['ALL TOGETHER?', 'ВСЕ ВМЕСТЕ?'], ['AVERAGE HEIGHT?', 'СРЕДНЯЯ ВЫСОТА?']][mode], (w, h) => {
      const x0 = 26, by = h - 5, uh = floor((h - 14) / 8), bw = min(20, floor((w - x0 - 10) / m) - 5), gx = round((w - x0 - 4 - m * (bw + 5)) / 2) + x0 + 3;
      for (let k = 0; k <= 8; k++) { const y = by - k * uh; rect(x0, y, w - x0 - 4, 1, K[k ? '2' : 'u']); if (k % 2 == 0) text(k * u, x0 - 3, y - 3, K.u, 2); }
      rect(x0, by - 8 * uh - 2, 1, 8 * uh + 3, K.u);
      vs.forEach((v, k) => rect(gx + k * (bw + 5), by - v * uh, bw, v * uh, K[cols[k]]));
    }, ans, [...shuffle([u * abs(vs[i] - vs[j]), u * (vs[i] + vs[j]), u * vs[i], u * vs[j]]), ...near(ans, u, 2 * u)], { qi: [sw(i), sw(j)], x: [0, u * vs[i] + ' + ' + u * vs[j] + ' = ' + ans, u * vs[i] + ' - ' + u * vs[j] + ' = ' + ans, vs.map(v => u * v).join(' + ') + ' = ' + ans, [vs.map(v => u * v).join(' + ') + ' = ' + ans * m, ans * m + ' ÷ ' + m + ' = ' + ans]][mode],
      xd(w, h) {                   // every bar gets its height written on it
        const x0 = 26, by = h - 5, uh = floor((h - 14) / 8), bw = min(20, floor((w - x0 - 10) / m) - 5), gx = round((w - x0 - 4 - m * (bw + 5)) / 2) + x0 + 3;
        vs.forEach((v, k) => pzTag(u * v, gx + k * (bw + 5) + bw / 2, max(6, by - v * uh - 6)));
      } });
  } },
  // from the game itself: a number enemy before and after one shot. Which math gun was it?
  gun: { lo: 3, hi: 10, g(L) {
    const top = lv(L - 3, [20, 30, 60, 100, 150, 250, 400]);
    let v, q, r, ops;
    for (let t = 0; t < 300; t++) {
      ops = shuffle(MG.slice()).slice(0, 4); q = ops[0];
      v = q.op == '÷' ? q.n * rndi(1, floor(top / q.n)) : rndi(max(1, q.n), top); r = mgApply(v, q);
      if (r !== null && r != v && ops.every(o => o == q || mgApply(v, o) != r)) break;
    }
    ops = ops.filter(o => o == q || mgApply(v, o) != r).sort((x, y) => MG.indexOf(x) - MG.indexOf(y));
    return { q: ['WHICH GUN DID IT?', 'КАКАЯ ПУШКА СТРЕЛЯЛА?'], o: ops.map(o => ({ t: mgLabel(o), c: K[o.c] })), a: ops.indexOf(q), x: v + ' ' + mgLabel(q) + ' = ' + r, d(w, h) {
      const y = round(h / 2), cx = round(w / 2);
      pzPlate(round(w * .19), y, v); pzPlate(round(w * .81), y, r);
      panel(cx - 9, y - 9, 19, 19, K.n, K['2']); text('?', cx + .5, y - 3, K.n, 1);
      text('►', cx - 18, y - 3, K.u, 1); text('►', cx + 19, y - 3, K.u, 1);
    } };
  } },
  // four pictures, one does not belong: a shape, a count, a number of sides, a mirror image among turned copies
  odd: { lo: 1, hi: 7, g(L) {
    const col = K[pick(PZ_INK)], at = rndi(0, 3), d = rsign();
    let fn, xo;
    if (L < 2) { const [s, t] = shuffle([0, 1, 2, 3, 4, 5]); fn = (i, w, h) => shape(i == at ? t : s, w / 2, h / 2, 14, col); }
    else if (L < 3) { const n = rndi(3, 6); xo = [0, 1, 2, 3].map(i => '' + (i == at ? n + d : n)); fn = (i, w, h) => { for (const [x, y] of spots(i == at ? n + d : n, w - 8, h - 8, 12, 4, 4)) disc(x, y, 3, col); }; }
    else if (L < 4) { const n = rndi(4, 6), rots = [0, 1, 2, 3].map(() => rnd(TAU)); xo = [0, 1, 2, 3].map(i => '' + (i == at ? n + d : n)); fn = (i, w, h) => poly(ngon(w / 2, h / 2, 18, i == at ? n + d : n, rots[i]), col, K.v); }
    else { const p = pzPoly(L > 5 ? 6 : 5), r0 = shuffle([0, 1, 2, 3]); fn = (i, w, h) => pzPolyDraw(pzRot(i == at ? pzMir(p) : p, r0[i]), w / 2, h / 2, 9, col); }
    return { q: ['WHICH ONE IS DIFFERENT?', 'КТО ЗДЕСЬ ЛИШНИЙ?'], cols: 2, oh: 60, a: at, xo, o: [0, 1, 2, 3].map(i => (w, h) => fn(i, w, h)) };
  } },
  // a figure and four candidates: only one is the same figure turned, the rest are its mirror image
  turn: { lo: 5, hi: 12, g(L) {
    const p = pzPoly(L > 9 ? 8 : L > 7 ? 7 : L > 5 ? 6 : 5), col = K[pick(PZ_INK)], A = pzRot(p, rndi(1, 3)), set = [A], mr = pzMir(p);
    for (const k of shuffle([0, 1, 2, 3])) { const o = pzRot(mr, k); if (set.length < 4 && !set.some(s => pzKey(s) == pzKey(o))) set.push(o); }
    shuffle(set);
    return { q: ['THE SAME ONE, TURNED', 'ТАКАЯ ЖЕ, НО ПОВЁРНУТАЯ'], oh: 44, a: set.indexOf(A), o: set.map(o => (w, h) => pzPolyDraw(o, w / 2, h / 2, 8, col)), d: (w, h) => pzPolyDraw(p, w / 2, h / 2, 14, col), T: 20 };
  } },
  // angles: the biggest, the smallest, the right one; then how many degrees
  angle: { lo: 4, hi: 10, g(L) {
    if (L < 6) {
      const right = L == 5 && chance(.6), less = chance(.4), rots = [0, 1, 2, 3].map(() => rnd(TAU));
      const ds = shuffle(right ? [90, ...shuffle([35, 55, 70, 110, 125, 145]).slice(0, 3)] : shuffle([25, 50, 75, 100, 125, 150]).slice(0, 4));
      return { q: right ? ['WHICH IS A RIGHT ANGLE?', 'ГДЕ ПРЯМОЙ УГОЛ?'] : less ? ['THE SMALLEST ANGLE?', 'САМЫЙ МАЛЕНЬКИЙ УГОЛ?'] : ['THE BIGGEST ANGLE?', 'САМЫЙ БОЛЬШОЙ УГОЛ?'], cols: 2, oh: 60,
        a: ds.indexOf(right ? 90 : (less ? min : max)(...ds)), xo: ds.map(v => v + '°'), o: ds.map((d, i) => (w, h) => pzAngleIn(w, h, 26, rots[i], d, K.b)) };
    }
    const pool = L < 7 ? [30, 45, 60, 90, 120, 135, 150] : [20, 40, 50, 70, 80, 100, 110, 130, 140, 160], d = pick(pool), set = [d], rot = L > 6 ? rnd(TAU) : 0;
    for (const c of shuffle(pool.filter(x => x != d))) if (set.length < 4 && set.every(s => abs(s - c) >= (L < 8 ? 25 : 15))) set.push(c);
    set.sort((a, b) => a - b);
    return { q: ['HOW MANY DEGREES?', 'СКОЛЬКО ГРАДУСОВ?'], o: set.map(s => s + '°'), a: set.indexOf(d), x: d == 90 ? '90°' : d + '° ' + (d < 90 ? '<' : '>') + ' 90°', d: (w, h) => pzAngleIn(w, h, 42, rot, d, K.b) };
  } },
  // a triangle with two angles written in: find the third; or equal sides marked and one angle given
  tri: { lo: 7, hi: 12, g(L) {
    const st = L < 8 ? 10 : 5, iso = L > 8 && chance(.6);
    let A = rndi(30 / st, 90 / st) * st, B = rndi(30 / st, min(100, 150 - A) / st) * st, C = 180 - A - B, ask = 2;
    if (iso) { C = rndi(2, 7) * 20; A = B = (180 - C) / 2; ask = 0; }
    const r = pzNum(['FIND THE ANGLE', 'НАЙДИ УГОЛ'], (w, h) => {
      const ra = A * PI / 180, rb = B * PI / 180, b = sin(rb) / sin(ra + rb), ax = b * cos(ra), ay = b * sin(ra);      // base 0..1, apex above it
      const s = min((w - 24) / max(1, ax) / (ax < 0 ? 1 : 1), (h - 16) / ay, w - 24), x0 = round((w - s) / 2), by = round((h + ay * s) / 2);
      const pts = [[x0, by], [x0 + s, by], [x0 + ax * s, by - ay * s]], gx = (pts[0][0] + pts[1][0] + pts[2][0]) / 3, gy = (pts[0][1] + pts[1][1] + pts[2][1]) / 3;
      poly(pts, K['2'], K.v);
      [A, B, C].forEach((v, i) => {
        if (iso && i == 1) return;
        const p = pts[i], dx = gx - p[0], dy = gy - p[1], l = hypot(dx, dy), k = min(.62, (v < 45 ? 26 : 17) / l), tx = p[0] + dx * k, ty = p[1] + dy * k, s2 = i == ask ? '?' : v + '°', tw = textW(s2);
        rect(tx - tw / 2 - 2, ty - 5, tw + 4, 11, K['0']); text(s2, tx, ty - 3, i == ask ? K.n : K.o, 1);
      });
      if (iso) for (const i of [0, 1]) { const mx = (pts[i][0] + pts[2][0]) / 2, my = (pts[i][1] + pts[2][1]) / 2; rect(mx - 3, my, 7, 1, K.n); rect(mx - 3, my + 2, 7, 1, K.n); }
    }, [A, B, C][ask], [180 - [A, B, C][ask], 90 - [A, B, C][ask], A + B, ...near([A, B, C][ask], st, 2 * st)], { T: 20, x: iso ? '(180° - ' + C + '°) ÷ 2 = ' + A + '°' : '180° - ' + A + '° - ' + B + '° = ' + C + '°' });
    r.o = r.o.map(s => s + '°');
    return r;
  } },
  // coins to share among ships: how many each, later what is left over
  share: { lo: 4, hi: 10, g(L) {
    const k = rndi(2, lv(L - 4, [3, 4, 5, 5, 6, 6])), m = rndi(2, lv(L - 4, [4, 5, 6, 8, 8, 9])), rem = L > 6 && chance(.5) ? rndi(1, k - 1) : 0, N = k * m + rem, kind = pick(PZ_KINDS.slice(0, 3));
    return pzNum(rem ? ['SHARE EQUALLY. LEFT OVER?', 'ПОДЕЛИ ПОРОВНУ. ОСТАТОК?'] : ['SHARE EQUALLY. EACH GETS?', 'ПОДЕЛИ ПОРОВНУ. КАЖДОМУ?'], (w, h) => {
      const per = N > 30 ? 12 : N > 12 ? 10 : N > 6 ? ceil(N / 2) : N, c = 9, x0 = round((w - per * c) / 2) + 4;
      for (let i = 0; i < N; i++) { const x = x0 + (i % per) * c, y = 7 + (i / per | 0) * c; disc(x, y, 3, K.n); px(x - 1, y - 1, K.o); }
      const gap = min(30, (w - 12) / k);
      for (let i = 0; i < k; i++) { const x = round(w / 2 + (i - (k - 1) / 2) * gap); it(kind, x, h - 10); panel(x - 6, h - 31, 13, 12, K['5'], K['1']); text('?', x + .5, h - 28, K['5'], 1); }
    }, rem || m, rem ? [m, k, ...near(rem, 1, 2)] : [k, m + k, ...near(m, 1, 2)], { x: rem ? N + ' = ' + k + ' × ' + m + ' + ' + rem : N + ' ÷ ' + k + ' = ' + m });
  } },
  // a point on a grid: read its coordinates; later all four quarters
  coords: { lo: 5, hi: 11, g(L) {
    const neg = L > 6, x1 = neg ? 4 : 7, y1 = neg ? 2 : 4, x0 = neg ? -4 : 0, y0 = neg ? -2 : 0, f = (a, b) => '(' + a + ',' + b + ')';
    let x, y;
    do { x = rndi(x0, x1); y = rndi(y0, y1); } while (!x || !y || x == y);
    const A = f(x, y), set = [A];
    for (const c of [f(y, x), ...shuffle([f(-x, y), f(x, -y), f(x + 1, y), f(x, y + 1), f(x - 1, y), f(x, y - 1), f(-y, -x)])]) if (set.length < 4 && !set.includes(c) && (neg || !c.includes('-'))) set.push(c);
    shuffle(set);
    const geo = (w, h) => { const s = min(18, floor((w - 34) / (x1 - x0)), floor((h - 32) / (y1 - y0))), ox = round((w - (x1 - x0) * s) / 2) + 5, oy = round((h + (y1 - y0) * s) / 2) - 5; return [v => ox + (v - x0) * s, v => oy - (v - y0) * s]; };
    return { q: ['WHERE IS THE DOT? (X,Y)', 'ГДЕ ТОЧКА? (X,Y)'], o: set, a: set.indexOf(A), x: 'X = ' + x + '   Y = ' + y,
      xd(w, h) { const [X, Y] = geo(w, h); pzDash(X(x), Y(y), X(x), Y(0), K.r); pzDash(X(x), Y(y), X(0), Y(y), K.r); pzTag(x, X(x), Y(0), K.r); pzTag(y, X(0), Y(y), K.r); },
      d(w, h) {
      const s = min(18, floor((w - 34) / (x1 - x0)), floor((h - 32) / (y1 - y0))), ox = round((w - (x1 - x0) * s) / 2) + 5, oy = round((h + (y1 - y0) * s) / 2) - 5, X = v => ox + (v - x0) * s, Y = v => oy - (v - y0) * s;
      for (let i = x0; i <= x1; i++) { rect(X(i), Y(y1), 1, (y1 - y0) * s + 1, K['3']); text(i, X(i) + .5, Y(y0) + 4, K.t, 1); }
      for (let j = y0; j <= y1; j++) { rect(X(x0), Y(j), (x1 - x0) * s + 1, 1, K['3']); text(j, X(x0) - 4, Y(j) - 3, K.t, 2); }
      rect(X(0), Y(y1) - 3, 1, (y1 - y0) * s + 4, K.v); rect(X(x0), Y(0), (x1 - x0) * s + 4, 1, K.v);
      text('X', X(x1) + 7, Y(0) - 3, K.n); text('Y', X(0) + .5, Y(y1) - 12, K.n, 1);
      disc(X(x), Y(y), 3, K.n); circ(X(x), Y(y), 5, K.m);
    } };
  } },
  // a wall of numbers: every brick is the sum of the two it stands on
  wall: { lo: 6, hi: 12, g(L) {
    const n = L > 8 ? 4 : 3, rows = [Array.from({ length: n }, () => rndi(1, L > 6 ? 12 : 9))];
    for (let r = 1; r < n; r++) rows[r] = rows[r - 1].slice(1).map((v, i) => v + rows[r - 1][i]);
    let ask = [n - 1, 0], hide = [];
    if (L > 8) { ask = [0, 1]; hide = ['1,0', '1,1']; }                    // a chain: down from the third row, then across
    else if (L > 7) { ask = [0, 1]; hide = ['1,0', '1,1']; }               // top and both corners known, the middle one asked
    else if (L > 6) ask = pick([[0, rndi(0, n - 1)], [1, rndi(0, n - 2)]]);
    const ans = rows[ask[0]][ask[1]], R0 = rows[0], j = min(ask[1], n - 2);
    const xs = L > 7 ? '(' + rows[2][0] + ' - ' + R0[0] + ' - ' + R0[2] + ') ÷ 2 = ' + ans
      : ask[0] == n - 1 ? rows.slice(1).flatMap((row, r) => row.map((v, i) => rows[r][i] + ' + ' + rows[r][i + 1] + ' = ' + v))
      : ask[0] ? R0[ask[1]] + ' + ' + R0[ask[1] + 1] + ' = ' + ans : rows[1][j] + ' - ' + R0[j == ask[1] ? j + 1 : j] + ' = ' + ans;
    return pzNum(['BRICK = THE TWO BELOW IT', 'КИРПИЧ = ДВА ПОД НИМ'], (w, h) => {
      const bw = 32, bh = 18, by = round((h + n * bh) / 2) - bh;
      rows.forEach((row, r) => row.forEach((v, i) => {
        const x = round(w / 2 - (n - r) * bw / 2 + i * bw), y = by - r * bh, q = r == ask[0] && i == ask[1], hid = hide.includes(r + ',' + i), s = q ? '?' : hid ? '' : v, sc = textW(s) * 2 <= bw - 8 ? 2 : 1;
        panel(x, y, bw - 1, bh - 1, K[q ? 'n' : hid ? '4' : 'm'], K[q ? '2' : hid ? '1' : 'k']);
        text(s, x + bw / 2 - (sc > 1 ? 0 : .5), y + (bh - 1 - 7 * sc) / 2, K[q ? 'n' : 'o'], 1, sc);
      }));
    }, ans, [rows[0][0] + rows[0][n - 1], ...near(ans, 1, 2, 3)], { T: 24, x: xs });
  } },
  // a 3 x 3 table with a rule along the rows and another down the columns: what goes in the last cell
  matrix: { lo: 6, hi: 12, g(L) {
    const sh = shuffle([0, 1, 2, 3, 4, 5]), co = shuffle(PZ_INK.slice()), lat = L > 7;
    const el = (r, c) => [sh[lat ? (r + c) % 3 : r], co[lat ? r : L > 6 ? c : r], lat ? (r * 2 + c) % 3 + 1 : c + 1];
    const A = el(2, 2), key = e => e.join(), set = [A], nx = (a, v, k) => a[(a.indexOf(v) + k) % 3];
    for (const e of [...shuffle([[A[0], A[1], A[2] % 3 + 1], [A[0], A[1], (A[2] + 1) % 3 + 1], [nx(sh, A[0], 1), A[1], A[2]], [A[0], nx(co, A[1], 1), A[2]], [nx(sh, A[0], 2), A[1], A[2]]]), [sh[3], co[4], A[2]]]) if (set.length < 4 && !set.some(s => key(s) == key(e))) set.push(e);
    shuffle(set);
    const cell = (e, cx, cy) => { for (let i = 0; i < e[2]; i++) shape(e[0], cx + (i - (e[2] - 1) / 2) * 10, cy, 4, K[e[1]]); };
    return { q: ['WHAT IS MISSING?', 'ЧЕГО НЕ ХВАТАЕТ?'], oh: 26, a: set.indexOf(A), o: set.map(e => (w, h) => cell(e, w / 2, h / 2)), T: 20, d(w, h) {
      const cw = 36, ch = floor((h - 4) / 3), x0 = round((w - 3 * cw) / 2), y0 = round((h - 3 * ch) / 2);
      for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
        const x = x0 + c * cw, y = y0 + r * ch, q = r == 2 && c == 2;
        panel(x + 1, y + 1, cw - 2, ch - 2, K[q ? 'n' : '4'], K[q ? '2' : '1']);
        if (q) text('?', x + cw / 2 + .5, y + ch / 2 - 3, K.n, 1); else cell(el(r, c), x + cw / 2, y + ch / 2);
      }
    }, xd(w, h) { const cw = 36, ch = floor((h - 4) / 3), x = round((w - 3 * cw) / 2) + 2 * cw, y = round((h - 3 * ch) / 2) + 2 * ch; panel(x + 1, y + 1, cw - 2, ch - 2, K.r, K['1']); cell(A, x + cw / 2, y + ch / 2); } };
  } },
  // ---- the upper levels ----
  // a hundred square (later 20 or 25 cells): what percent is filled, or left empty
  percent: { lo: 8, hi: 13, g(L) {
    const small = L > 11, c = small ? 5 : 10, r = small ? pick([4, 5]) : 10, tot = c * r, k = L < 9 ? rndi(1, 9) * 10 : small ? rndi(2, tot - 2) : rndi(11, 89);
    const inv = L > 10 && chance(.5), p = k * 100 / tot, ans = inv ? 100 - p : p, col = K[pick(PZ_INK)];
    const res = pzNum(inv ? ['WHAT % IS EMPTY?', 'СКОЛЬКО % ПУСТО?'] : ['WHAT % IS FILLED?', 'СКОЛЬКО % ЗАКРАШЕНО?'], (w, h) => {
      const s = min(floor((h - 6) / r), small ? 16 : 8), x0 = round((w - c * s) / 2), y0 = round((h - r * s) / 2);
      rect(x0, y0, c * s + 1, r * s + 1, K['3']);
      for (let i = 0; i < tot; i++) { const X = small ? i % c : i / r | 0, Y = small ? i / c | 0 : i % r; rect(x0 + X * s + 1, y0 + Y * s + 1, s - 1, s - 1, i < k ? col : K['1']); }
    }, ans, [100 - ans, k, ...near(ans, 10, 5, 1)], { x: [k + '/' + tot + (small ? ' = ' + p + '/100' : '') + ' = ' + p + '%', ...(inv ? ['100% - ' + p + '% = ' + ans + '%'] : [])] });
    res.o = res.o.map(v => v + '%');
    return res;
  } },
  // two overlapping rings with numbers in them: the total, a part, the overlap, what is outside both
  venn: { lo: 9, hi: 14, g(L) {
    const a = rndi(2, 9 + L), b = rndi(2, 9 + L), c = rndi(1, 9), o = rndi(1, 12), mode = L < 10 ? 0 : L < 11 ? 1 : L < 13 ? 2 : 3;
    const tot = a + b + c + (mode == 3 ? o : 0), ans = [a + b + c, a, c, o][mode], show = [[a, c, b], ['?', c, b], [a, '?', b], [a, c, b]][mode];
    return pzNum(mode ? ['FIND ?', 'НАЙДИ ?'] : ['HOW MANY IN BOTH RINGS?', 'СКОЛЬКО В ДВУХ КРУГАХ?'], (w, h) => {
      const cx = round(w / 2), cy = round(h / 2) + 5, R = 30, d = 19;
      if (mode == 3) { panel(cx - 74, cy - 36, 149, 73, K.u); text('?', cx - 68, cy + 19, K.n, 0, 2); }
      for (const k of [0, 1]) { circ(cx - d, cy, R - k, K.i); circ(cx + d, cy, R - k, K.e); }
      [cx - d - 13, cx, cx + d + 13].forEach((x, i) => text(show[i], x + .5, cy - 7, show[i] == '?' ? K.n : K.v, 1, 2));
      if (!mode) return;                              // what is known about a whole: one ring, both rings, the frame
      const t = '= ' + [0, a + c, a + b + c, tot][mode], x = round(cx - (textW(t) + 15) / 2), y = 3;
      if (mode == 1) circ(x + 5, y + 3, 4, K.i); else if (mode == 2) { circ(x + 3, y + 3, 3, K.i); circ(x + 8, y + 3, 3, K.e); } else panel(x, y - 1, 12, 9, K.u);
      text(t, x + 15, y, K.o);
    }, ans, [...shuffle([a + b, a + c, b + c, a + b + c]), ...near(ans, 1, 2)], { T: 20, x: [a + ' + ' + c + ' + ' + b + ' = ' + ans, a + c + ' - ' + c + ' = ' + a, a + b + c + ' - ' + a + ' - ' + b + ' = ' + c, tot + ' - ' + a + ' - ' + c + ' - ' + b + ' = ' + o][mode] });
  } },
  // a bag of coloured balls: the chance to draw one colour, as a fraction in lowest terms
  prob: { lo: 9, hi: 13, g(L) {
    const cols = shuffle(PZ_INK.slice()).slice(0, L > 10 ? 3 : 2), ns = cols.map(() => rndi(1, L > 10 ? 6 : 4)), tot = ns.reduce((x, y) => x + y), not = L > 11 && chance(.5);
    const k = not ? tot - ns[0] : ns[0], d = gcd(k, tot), A = [k / d, tot / d], balls = shuffle(cols.flatMap((c, i) => Array(ns[i]).fill(c)));
    const set = pzFracSet(A, shuffle([[ns[0], tot - ns[0]], [A[1] - A[0], A[1]], [1, A[1]], [A[0], A[1] + 1], [A[0] + 1, A[1] + 1], [1, cols.length]]));
    return { q: not ? ['CHANCE IT IS NOT {0}?', 'ШАНС, ЧТО НЕ {0}?'] : ['CHANCE TO DRAW {0}?', 'ШАНС ВЫТАЩИТЬ {0}?'], qi: [{ w: 10, d(x, y) { disc(x + 5, y + 3, 4, K[cols[0]]); } }],
      oh: 38, a: set.indexOf(A), o: set.map(f => (w, h) => frac(f[0], f[1], w / 2, h / 2)), T: 20, x: k + '/' + tot + (d > 1 ? ' = ' + A[0] + '/' + A[1] : ''), d(w, h) {
        const bw = 112, bh = h - 14, x0 = round((w - bw) / 2), y0 = 10;
        panel(x0, y0, bw, bh, K.u, K['2']); rect(x0 + 30, y0 - 4, bw - 60, 5, K.u);
        spots(tot, bw - 12, bh - 10, 15, x0 + 6, y0 + 5).forEach(([x, y], i) => { disc(x, y, 5, K[balls[i]]); px(x - 2, y - 2, K['7']); });
      } };
  } },
  // two pies to add (later with different slices, and to subtract): the answer in lowest terms
  fsum: { lo: 9, hi: 14, g(L) {
    let a, b, c, d, sub, n, k;
    do {
      sub = L > 10 && chance(.4);
      if (L < 10) b = d = rndi(3, 8);
      else if (L < 12) { b = pick([2, 3, 4]); d = b * pick([2, 3]); if (chance(.5)) [b, d] = [d, b]; }
      else [b, d] = shuffle([2, 3, 4, 5, 6]);
      a = rndi(1, b - 1); c = rndi(1, d - 1); n = b * d; k = a * d + (sub ? -1 : 1) * c * b;
    } while (k <= 0 || k >= n || gcd(a, b) > 1 || gcd(c, d) > 1);
    const g0 = gcd(k, n), A = [k / g0, n / g0], col = K[pick(PZ_INK)], lc = b * d / gcd(b, d), op = sub ? ' - ' : ' + ', fr = (p, q) => p + '/' + q;
    const sum = fr(a * lc / b, lc) + op + fr(c * lc / d, lc) + ' = ' + fr(k * lc / n, lc) + (A[1] != lc ? ' = ' + fr(...A) : ''), xs = b == d ? sum : [fr(a, b) + op + fr(c, d), sum];
    const set = pzFracSet(A, shuffle([[a + c, b + d], [abs(a - c) || 1, max(b, d)], [a + c, max(b, d)], [A[0] + 1, A[1]], [A[0] - 1, A[1]], [A[0], A[1] + 1]]));
    return { q: sub ? ['HOW MUCH IS LEFT?', 'СКОЛЬКО ОСТАНЕТСЯ?'] : ['HOW MUCH TOGETHER?', 'СКОЛЬКО ВМЕСТЕ?'], oh: 38, a: set.indexOf(A), o: set.map(f => (w, h) => frac(f[0], f[1], w / 2, h / 2)), T: 24, x: xs, d(w, h) {
      const y = round(h / 2), r = min(28, h / 2 - 4), cx = round(w / 2);
      pie(cx - 46, y, r, litSet(b, a), col); pie(cx + 46, y, r, litSet(d, c), col); text(sub ? '-' : '+', cx + .5, y - 7, K.o, 1, 2);
    } };
  } },
  // jumps along a number line that crosses zero: where does it land
  hops: { lo: 9, hi: 13, g(L) {
    const n = L < 10 ? 1 : L < 12 ? 2 : 3, R = L < 12 ? 10 : 20;
    let s, hs, e, ok;
    do { s = rndi(2 - R, R - 2); hs = Array.from({ length: n }, () => rsign() * rndi(3, R)); e = s; ok = true; for (const d of hs) { e += d; if (abs(e) > R) ok = false; } } while (!ok || e == s || n == 1 && s * e > 0);
    const set = [e];
    for (const c of [-e, ...shuffle([e + 1, e - 1, e + 2, e - 2, s - hs.reduce((x, y) => x + y)]), e + 3, e - 3]) if (set.length < 4 && !set.includes(c)) set.push(c);
    set.sort((x, y) => x - y);
    return { q: ['WHERE DOES IT LAND?', 'КУДА ПРИЛЕТИТ?'], o: set.map(String), a: set.indexOf(e), T: 20, x: s + hs.map(pm).join('') + ' = ' + e, d(w, h) {
      const x0 = 14, x1 = w - 14, y = h - 24, X = v => round(x0 + (x1 - x0) * (v + R) / (2 * R)), lab = R / 2;
      rect(x0 - 8, y, x1 - x0 + 17, 1, K.u);
      for (let v = -R; v <= R; v++) { const big = v % lab == 0; rect(X(v), y - (big ? 5 : v % 5 ? 2 : 3), 1, big ? 11 : v % 5 ? 5 : 7, v ? big ? K.v : K.t : K.n); if (big) text(v, X(v) + .5, y + 10, v ? K.v : K.n, 1); }
      spr('eGrunt', X(s), y - 14); rect(X(s), y - 8, 1, 6, K.n);
      const ts = hs.map(d => (d > 0 ? '+' : '') + d), tw = ts.reduce((q, t) => q + textW(t) * 2 + 14, -14);
      let x = round((w - tw) / 2);
      ts.forEach((t, i) => { if (i) text('►', x - 9, 13, K.u, 1); text(t, x, 9, K[hs[i] > 0 ? 'r' : 'i'], 0, 2); x += textW(t) * 2 + 14; });
    } };
  } },
  // lines through one point: vertical and adjacent angles, angles on a straight line, angles round a point
  cross: { lo: 9, hi: 13, g(L) {
    const st = L > 11 ? 5 : 10;
    let secs, ask, a0 = 0, low = 0;
    if (L < 11) { const a = rndi(4, 14) * 10; secs = [a, 180 - a, a, 180 - a]; ask = L > 9 || chance(.3) ? 1 : 2; a0 = rnd(PI); }
    else if (L < 13) { const a = rndi(40 / st, 80 / st) * st, b = rndi(40 / st, 60 / st) * st; secs = [a, b, 180 - a - b, 180]; ask = rndi(0, 2); low = 1; }
    else { do secs = [0, 0, 0].map(() => rndi(8, 22) * 5); while (secs[0] + secs[1] + secs[2] > 320); secs.push(360 - secs[0] - secs[1] - secs[2]); ask = rndi(0, 3); a0 = rnd(TAU); }
    const labs = secs.map((v, i) => i == ask ? '?' : L < 11 ? (i ? null : v + '°') : low && i == 3 ? null : v + '°'), v = secs[ask];
    return deg(pzNum(['FIND THE ANGLE', 'НАЙДИ УГОЛ'], (w, h) => pzRays(round(w / 2), low ? h - 10 : round(h / 2), low ? 62 : 44, a0, secs, labs), v, [180 - v, secs[0], abs(90 - v), ...near(v, st, 2 * st)],
      { T: 20, x: L < 11 ? ask == 2 ? '? = ' + v + '°' : '180° - ' + secs[0] + '° = ' + v + '°' : (L < 13 ? '180°' : '360°') + secs.slice(0, L < 13 ? 3 : 4).filter((_, i) => i != ask).map(q => ' - ' + q + '°').join('') + ' = ' + v + '°' }));
  } },
  // a right triangle with two sides written in: find the third (whole-number triangles only)
  pyth: { lo: 10, hi: 14, g(L) {
    const tr = pick(lv(L - 10, [[[3, 4, 5], [6, 8, 10]], [[3, 4, 5], [6, 8, 10], [5, 12, 13], [9, 12, 15]], [[5, 12, 13], [8, 15, 17], [12, 16, 20]], [[8, 15, 17], [7, 24, 25], [20, 21, 29]], [[7, 24, 25], [20, 21, 29], [9, 40, 41], [12, 35, 37]]]));
    const [a, b] = shuffle(tr.slice(0, 2)), c = tr[2], ask = L < 12 ? 2 : rndi(0, 2), fl = chance(.5), sd = [a, b, c];
    return pzNum(['FIND THE SIDE', 'НАЙДИ СТОРОНУ'], (w, h) => {
      const s = min((w - 64) / a, (h - 36) / b), x0 = round((w - a * s) / 2), y1 = round((h + b * s) / 2) - 4, xr = fl ? x0 : x0 + round(a * s), xo = fl ? x0 + round(a * s) : x0, yt = y1 - round(b * s), sg = fl ? 1 : -1;
      poly([[xr, y1], [xo, y1], [xr, yt]], K['2'], K.v);
      rect(xr + (fl ? 0 : -6), y1 - 6, 7, 1, K.u); rect(xr + sg * 6, y1 - 6, 1, 7, K.u);
      const lab = (i, x, y) => { const t = i == ask ? '?' : sd[i], tw = textW(t); rect(x - tw / 2 - 2, y - 5, tw + 4, 11, K['0']); text(t, x, y - 3, i == ask ? K.n : K.o, 1); };
      lab(0, (xr + xo) / 2, y1 + 8); lab(1, xr - sg * 12, (y1 + yt) / 2); lab(2, (xr + xo) / 2 + sg * 11, (y1 + yt) / 2 - 7);
    }, sd[ask], [a + b, c - 1, abs(a - b), ...near(sd[ask], 1, 2)], { T: 22, x: ask == 2 ? [a + '×' + a + ' + ' + b + '×' + b + ' = ' + c * c, c + '×' + c + ' = ' + c * c]
      : [c + '×' + c + ' - ' + sd[1 - ask] + '×' + sd[1 - ask] + ' = ' + sd[ask] * sd[ask], sd[ask] + '×' + sd[ask] + ' = ' + sd[ask] * sd[ask]] });
  } },
  // a straight line on a grid: read y for a given x, with halves and downhill slopes, then beyond the edge of the grid
  graph: { lo: 10, hi: 14, g(L) {
    const far = L > 12, [mn, md] = pick(L < 11 ? [[1, 1], [2, 1]] : far ? [[1, 1], [2, 1], [1, 2], [3, 2]] : [[1, 2], [-1, 1], [-1, 2], [3, 2], [2, 1]]), gw = 8, gh = 6;
    let c, x, y;
    do { c = rndi(0, gh); x = far ? rndi(gw + 1, gw + 6) : rndi(1, gw); y = c + mn * x / md; } while (y != round(y) || y < 0 || !far && y > gh || far && c + mn * 2 / md > gh);
    const geo = (w, h) => { const s = min(12, floor((h - 25) / gh)); return [s, round((w - gw * s) / 2) + 4, h - 13]; };
    const k = (mn < 0 ? ' - ' : ' + ') + (abs(mn) == 1 && md == 1 ? '' : abs(mn) + (md > 1 ? '/' + md : '') + ' × ');
    return pzNum(['Y WHEN X = ' + x + '?', 'Y ПРИ X = ' + x + '?'], (w, h) => {
      const [s, ox, oy] = geo(w, h);
      rect(ox, oy - gh * s - 4, 1, 4, K.v); rect(ox + gw * s, oy, 5, 1, K.v);                // the axes run on past the grid and are named
      text('Y', ox + .5, oy - gh * s - 12, K.n, 1); text('X', ox + gw * s + 8, oy - 3, K.n);
      for (let i = 0; i <= gw; i++) { rect(ox + i * s, oy - gh * s, 1, gh * s + 1, K[i ? '3' : 'v']); text(i, ox + i * s + .5, oy + 4, K.t, 1); }
      for (let j = 0; j <= gh; j++) { rect(ox, oy - j * s, gw * s + 1, 1, K[j ? '3' : 'v']); if (j) text(j, ox - 4, oy - j * s - 3, K.t, 2); }
      for (let t = 0; t <= gw; t += .02) { const v = c + mn * t / md; if (v >= 0 && v <= gh) px(ox + t * s, oy - v * s, K.n); }
      for (let i = 0; i <= gw; i++) { const v = c + mn * i / md; if (v == round(v) && v >= 0 && v <= gh) disc(ox + i * s, oy - v * s, 1.5, K.o); }
    }, y, [mn * x / md, y + c, ...near(y, 1, 2)], { T: 22, x: ['Y = ' + (c ? c + k : k.slice(3)) + 'X', (c ? c + k : k.slice(3)) + x + ' = ' + y], xd(w, h) {
      if (far) return;             // up from x to the line, across to y
      const [s, ox, oy] = geo(w, h), X = ox + x * s, Y = oy - y * s;
      pzDash(X, oy, X, Y, K.r); pzDash(X, Y, ox, Y, K.r); disc(X, Y, 2, K.r);
    } });
  } },
  // a solid block of cubes: length x width x height, later with a smaller block cut out of a corner
  box: { lo: 9, hi: 14, g(L) {
    const [m, cut] = lv(L - 9, [[3, 0], [4, 0], [4, 1], [4, 1], [5, 1], [5, 1]]), a = rndi(2, m), b = rndi(2, m), c = rndi(2, m);
    const p = cut ? rndi(1, a - 1) : 0, q = cut ? rndi(1, b - 1) : 0, r = cut ? rndi(1, c - 1) : 0, n = a * b * c - p * q * r;
    const hs = Array.from({ length: a }, (_, x) => Array.from({ length: b }, (_, y) => x >= a - p && y >= b - q ? c - r : c));
    return pzNum(['HOW MANY CUBES?', 'СКОЛЬКО КУБИКОВ?'], (w, h) => pzCubes(hs, a, b, w, h), n, [...(cut ? [a * b * c] : []), ...shuffle([n + a, n - a, n + b * c, n - c, a * b + c]), ...near(n, 1, 2)], { T: 22, x: a + ' × ' + b + ' × ' + c + (cut ? ' - ' + p + ' × ' + q + ' × ' + r : '') + ' = ' + n });
  } },
  // the angle between the hands of a clock: on the hour, at half past, at ten-minute marks
  hands: { lo: 11, hi: 14, g(L) {
    const mn = L < 12 ? 0 : L < 13 ? 30 : pick([10, 20, 40, 50]), hr = rndi(1, 11), raw = abs(30 * hr + mn / 2 - 6 * mn), ang = raw > 180 ? 360 - raw : raw;
    return deg(pzNum(['ANGLE BETWEEN THE HANDS?', 'УГОЛ МЕЖДУ СТРЕЛКАМИ?'], (w, h) => pzClock(w, h, hr, mn), ang, [...shuffle([ang + 30, ang - 30, 180 - ang, abs(30 * hr - 6 * mn)]), ...near(ang, 5, 10, 15)],
      { T: 22, x: mn ? [hr + ' × 30° + ' + mn / 2 + '° = ' + (30 * hr + mn / 2) + '°', mn + ' × 6° = ' + 6 * mn + '°', (raw > 180 ? '360° - ' + max(30 * hr + mn / 2, 6 * mn) + '° + ' : max(30 * hr + mn / 2, 6 * mn) + '° - ') + min(30 * hr + mn / 2, 6 * mn) + '° = ' + ang + '°'] : min(hr, 12 - hr) + ' × 30° = ' + ang + '°' }));
  } },
};

// ---- the panel ----
// which kind comes up: any kind whose level range holds the player's skill, but not one seen in the last few puzzles
function pzChoose(base) {
  const st = meta.pz, all = Object.keys(PZT).filter(k => PZT[k].lo <= base && base <= PZT[k].hi), fresh = all.filter(k => !st.h.includes(k));
  return pick(fresh.length ? fresh : all);
}
// answers laid out in rows under the scene; a puzzle without a scene gets the whole body for them
function pzLayout(q) {
  const n = q.o.length, cols = min(n, q.cols || n), rows = ceil(n / cols), oh = q.oh || 22, tot = rows * oh + (rows - 1) * 3;
  const sh = q.d ? PZ_BODY - tot - 3 : 0, cw = floor((PZ_SW - (cols - 1) * 3) / cols), top = 28 + (q.d ? sh + 3 : floor((PZ_BODY - tot) / 2));
  const x0 = 4 + floor((PZ_SW - cols * cw - (cols - 1) * 3) / 2);
  return { sh, rects: q.o.map((_, i) => ({ x: x0 + (i % cols) * (cw + 3), y: top + floor(i / cols) * (oh + 3), w: cw, h: oh })) };
}
// the question: text with icons where it says {0}, {1}
function pzPrompt(s, icons, cx, y, dry) {
  const parts = s.split(/\{(\d)\}/);
  let w = 0;
  parts.forEach((p, i) => { w += i % 2 ? icons[+p].w : textW(p) + (p ? 1 : 0); });
  if (dry) return w;
  const k = min(1, (PZ_W - 8) / w);             // a long translation is squeezed into the panel
  let x = round(cx - w * k / 2);
  if (RTL) parts.reverse();
  parts.forEach((p, i) => { if (i % 2) { icons[+p].d(x, y); x += icons[+p].w * k; } else if (p) { const pw = textW(p); fit(pw * k); text(p, x, y, K.o); x += (pw + 1) * k; } });
  return w;
}
// everything that does not move, drawn once: the drawing primitives all paint on g, so g is pointed at the cache
function pzBake(p) {
  const c = mkCanvasHR(PZ_W, PZ_H), o = g, q = p.q;
  g = c.getContext('2d');
  p.cvKey = LID + HR;
  try {
    panel(0, 0, PZ_W, PZ_H, K.n, K['0']);
    // right-to-left: the words swap sides and the question is laid out from the right; the picture and the answers
    // are mathematics and stay exactly as they are
    text(T('pzTitle'), RTL ? PZ_W - 5 : 5, 3, K.n, RTL ? 2 : 0); text(T('pzLv') + ' ' + (p.L + 1), RTL ? 5 : PZ_W - 5, 3, K.b, RTL ? 0 : 2);
    pzPrompt(Lp(q.q), q.qi, PZ_W / 2, 18);
    if (p.sh) {
      g.save(); g.translate(4, 28); g.beginPath(); g.rect(0, 0, PZ_SW, p.sh); g.clip();
      g.fillStyle = K['1']; g.fillRect(0, 0, PZ_SW, p.sh);
      q.d(PZ_SW, p.sh);
      g.restore();
    }
    const sc = q.o.every(v => typeof v == 'function' || textW(v.t || v) * 2 <= p.rects[0].w - 6) ? 2 : 1;      // written answers: large when all of them fit
    p.rects.forEach((r, i) => {
      const v = q.o[i];
      panel(r.x, r.y, r.w, r.h, K['5'], K['1']);
      g.save(); g.translate(r.x, r.y); g.beginPath(); g.rect(1, 1, r.w - 2, r.h - 2); g.clip();
      if (typeof v == 'function') v(r.w, r.h);
      else { const s = v.t || v; text(s, r.w / 2 + (sc > 1 ? 0 : .5), (r.h - 7 * sc) / 2, v.c || K.v, 1, sc); }
      g.restore();
    });
  } finally { g = o; }
  return c;
}
// the hull is gone: put a puzzle up. Returns false when it cannot (wrong screen, one already open).
// help: how many answers have been shown on the way to this one; then the level is given and the clock is whole
function pzOpen(kind, level, help = 0) {
  if (pz || scrName != 'play' && scrName != 'fp') return false;
  const st = meta.pz, saves = P.saves | 0;
  if (!PZT[kind]) kind = pzChoose(help ? level : clamp(floor(st.s), 0, PZ_MAX));
  const ty = PZT[kind], L = level === undefined ? clamp(round(st.s + (st.a[kind] || 0)) + min(2, saves >> 1), ty.lo, ty.hi) : level;      // every second rescue in a run asks a level more
  const q = ty.g(L), base = q.T || 14, x = [].concat(q.x || []).filter(Boolean).map(String);
  pz = { k: kind, L, q, ...pzLayout(q), t: 0, base, limit: base * (help ? 1 : max(.55, pow(.9, saves))), pick: -1, st: 0, ok: false, rt: 0, up: 0, fr: 1, cv: null, help, x, xh: x.length ? max(20, x.length * 10 + 7) : 0, ex: 0, xcv: null };
  if (document.pointerLockElement && document.exitPointerLock) document.exitPointerLock();
  sfx('warn', 1.5, .5);
  return true;
}
// levels won by a right answer that used this share of the clock: 2.7 at 10%, 1.7 at 30%, 1 at half, .25 at the end
const pzGain = used => .25 + 3 * (1 - used) * (1 - used);
// p.st: 0 asking, 1 answered right (closes by itself), 2 out of time (ANSWER / GIVE UP), 3 the answer is shown (EASIER ONE / GIVE UP)
function pzAnswer(ch) {
  const p = pz, st = meta.pz, ok = ch == p.q.a, used = clamp((p.t - PZ_IN) / p.base, 0, 1), lv0 = floor(st.s);
  p.pick = ch; p.st = ok ? 1 : ch < 0 ? 2 : 3; p.ok = ok; p.rt = 1.1; p.t = 0;
  st.s = clamp(st.s + (ok ? p.help ? min(.5, pzGain(used)) : pzGain(used) : ch < 0 ? -.8 : -1.2), 0, PZ_TOP);
  st.a[p.k] = clamp((st.a[p.k] || 0) + (ok ? (.5 - used) * .6 : -.6), -2, 2);
  st.n++; st.ok += ok;
  st.h.push(p.k);
  while (st.h.length > 8) st.h.shift();
  saveMeta();
  p.up = floor(st.s) - lv0;
  if (ok) { sfx('clear'); flash(.3, [.6, 1, .8]); } else { sfx('bad'); shake(3); }
}
// the puzzle goes away: a right answer brings the ship back, giving up loses the hull
function pzClose() {
  const ok = pz.ok, n = pz.help ? PZ_HELPED : PZ_LIVES;
  pz = null;
  if (ok) { P.saves = (P.saves | 0) + 1; P.perk.revive += n; hullLost('+' + n + ' ♥', K.i); } else hullLost();
}
// after the answer: another puzzle, lower down. At the bottom it stays at the bottom, with a different kind each time
function pzEasier() {
  const L = max(0, pz.L - PZ_DOWN), help = pz.help + 1;
  pz = null;
  pzOpen('', L, help);
}
// what hangs under the panel: the working (once the answer is shown) and the two buttons
const pzExt = p => p.st < 2 ? 0 : 3 + (p.st == 3 && p.xh ? p.xh + 3 : 0) + PZ_BH;
const pzOy = p => pzY() - round(p.ex / 2);
function pzBtns(p, ox, oy) {
  const y = oy + PZ_H + 3 + (p.st == 3 && p.xh ? p.xh + 3 : 0), gw = PZ_W - PZ_QW - 3;
  return [{ x: ox + (RTL ? 0 : PZ_QW + 3), y, w: gw, h: PZ_BH }, { x: ox + (RTL ? gw + 3 : 0), y, w: PZ_QW, h: PZ_BH }];      // the way on, the way out
}
function pzFrame(dt) {
  const p = pz, ox = round((W - PZ_W) / 2), oy = pzOy(p);
  p.t += dt;
  p.ex += (pzExt(p) - p.ex) * min(1, dt * 14);
  if (!p.st) {
    const left = p.limit - (p.t - PZ_IN);
    p.fr = clamp(left / p.limit, 0, 1);
    if (p.t > PZ_IN) {
      let ch = -1;
      p.rects.forEach((r, i) => { if (tapped(ox + r.x, oy + r.y, r.w, r.h)) ch = i; });
      if (ch < 0 && inp.num && inp.num <= p.rects.length) ch = inp.num - 1;
      if (ch >= 0 || left <= 0) pzAnswer(ch);
      else if (left < 4 && floor(left * 2) != floor((left + dt) * 2)) sfx('tick', 1.5);
    }
  } else if (p.st == 1) { if (p.t > p.rt || p.t > .5 && (inp.tap || inp.enter)) pzClose(); }
  else if (p.t > .35) {                              // a moment first, so the tap that missed cannot press a button
    const [go, quit] = pzBtns(p, ox, oy).map(b => tapped(b.x, b.y, b.w, b.h));
    if (quit) { sfx('click'); pzClose(); }
    else if (go || inp.enter) { sfx('click'); if (p.st == 2) { p.st = 3; p.t = 0; } else pzEasier(); }
  }
  inp.tap = null; inp.act = inp.pause = inp.enter = false; inp.num = 0;
}
// what is written over the scene when the answer is shown
function pzBakeX(p) {
  const c = mkCanvasHR(PZ_SW, p.sh), o = g;
  g = c.getContext('2d');
  try { p.q.xd(PZ_SW, p.sh); } finally { g = o; }
  return c;
}
function pzDraw() {
  const p = pz;
  if (!p) return;
  fireBtns = []; mathBtns = [];                      // nothing under the panel may take a press
  if (!p.cv || p.cvKey != LID + HR) { p.cv = pzBake(p); p.xcv = null; }      // baked in the language and at the fineness in use
  const shown = p.st == 1 || p.st == 3;              // the right answer is lit
  const k = p.st ? 1 : smooth(clamp(p.t / .3, 0, 1)), ox = round((W - PZ_W) / 2), oy = pzOy(p) - round((1 - k) * 24);
  dim(.6 * k, ox, oy, PZ_W, (p.st < 2 ? PZ_H : pzBtns(p, ox, oy)[0].y + PZ_BH - oy));      // a hole under the panel, its working or its buttons cuts nothing out of them
  g.globalAlpha = k; g.drawImage(p.cv, ox, oy, PZ_W, PZ_H); g.globalAlpha = 1;
  if (p.st == 3 && p.sh && p.q.xd) { if (!p.xcv) p.xcv = pzBakeX(p); g.drawImage(p.xcv, ox + 4, oy + 28, PZ_SW, p.sh); }
  glowRect(ox, oy, PZ_W, 1, K.n, .5 * k); glowRect(ox, oy + PZ_H - 1, PZ_W, 1, K.n, .5 * k);
  const fr = p.fr, hot = !p.st && fr < .25 && floor(timeNow * 8) % 2;
  bar(ox + 4, oy + 12, PZ_W - 8, 3, fr, K[hot ? '7' : fr > .5 ? 'b' : fr > .25 ? 'n' : 'i'], K['2']);
  p.rects.forEach((r, i) => {
    const x = ox + r.x, y = oy + r.y;
    if (!p.st) { if (!inp.touch) text(i + 1, x + 3, y + 2, K['4']); return; }
    if (!shown) { g.globalAlpha = .4; g.fillStyle = K['0']; g.fillRect(x + 1, y + 1, r.w - 2, r.h - 2); g.globalAlpha = 1; return; }
    if (i == p.q.a) { const c = K[floor(timeNow * 8) % 2 ? '7' : 'r']; panel(x, y, r.w, r.h, c); panel(x + 1, y + 1, r.w - 2, r.h - 2, c); glowRect(x, y, r.w, r.h, K.r, .35); }
    else {
      g.globalAlpha = p.q.xo ? .3 : .55; g.fillStyle = K['0']; g.fillRect(x + 1, y + 1, r.w - 2, r.h - 2); g.globalAlpha = 1;
      if (i == p.pick) { panel(x, y, r.w, r.h, K.i); const m = min(r.w, r.h) / 2 - 4 | 0, cx = x + (r.w >> 1), cy = y + (r.h >> 1); for (let j = -m; j <= m; j++) { rect(cx + j, cy + j, 2, 1, K.i); rect(cx + j, cy - j, 2, 1, K.i); } }
    }
    if (p.st == 3 && p.q.xo && p.q.xo[i]) pzTag(p.q.xo[i], x + r.w / 2, y + r.h - 8, i == p.q.a ? K.r : K.o);      // what each picture stands for
  });
  if (p.st) {                                        // the verdict takes the title's place
    const s = meta.pz, lvTxt = T('pzLv') + ' ' + (floor(s.s) + 1) + (p.up > 0 ? ' ▲' : p.up < 0 ? ' ▼' : '');
    rect(ox + 2, oy + 2, PZ_W - 4, 9, K['0']);
    text(p.ok ? T('pzSaved') : p.pick < 0 ? T('pzTime') : '', ox + (RTL ? PZ_W - 5 : 5), oy + 3, K[p.ok ? 'r' : 'i'], RTL ? 2 : 0);
    text(lvTxt, ox + (RTL ? 5 : PZ_W - 5), oy + 3, K[p.up > 0 ? (floor(timeNow * 6) % 2 ? '7' : 'n') : p.up < 0 ? 'i' : 'b'], RTL ? 0 : 2);
  }
  if (p.st < 2) return;
  const a = clamp(p.t / .25, 0, 1);                  // the working and the buttons fade in under the panel
  g.globalAlpha = a;
  if (p.st == 3 && p.xh) {
    const y = oy + PZ_H + 3, n = p.x.length, sc = n == 1 && textW(p.x[0]) * 2 <= PZ_W - 12 ? 2 : 1, lh = 10, y0 = y + (p.xh - (n == 1 ? 7 * sc : n * lh - 3)) / 2;
    panel(ox, y, PZ_W, p.xh, K.r, K['0']);
    p.x.forEach((s, i) => { if (sc == 1) fit(PZ_W - 12); text(s, ox + PZ_W / 2 + (sc > 1 ? 0 : .5), round(y0 + i * lh), i == n - 1 ? K.o : K.v, 1, sc); });
  }
  const [go, quit] = pzBtns(p, ox, oy);
  fit(go.w - 6); text(T(p.st == 2 ? 'pzShow' : 'pzEasy'), go.x + go.w / 2, go.y + (go.h - 7) / 2, btnFrame(go.x, go.y, go.w, go.h, B_MAIN), 1);
  fit(quit.w - 6); text(T('pzQuit'), quit.x + quit.w / 2, quit.y + (quit.h - 7) / 2, btnFrame(quit.x, quit.y, quit.w, quit.h, B_DANGER), 1);
  g.globalAlpha = 1;
}

// test hooks
Object.assign(window.NOID, {
  pz(kind, level, help) { pz = null; return pzOpen(kind, level, help) && NOID.pzInfo(); },
  pzInfo() { const ox = round((W - PZ_W) / 2), oy = pz ? pzOy(pz) : 0; return { on: !!pz, skill: meta.pz.s, adj: meta.pz.a, ...(pz ? { k: pz.k, L: pz.L, a: pz.q.a, st: pz.st, limit: pz.limit, help: pz.help, x: pz.x, at: pz.rects.map(r => [ox + r.x + r.w / 2, oy + r.y + r.h / 2]), btn: pzBtns(pz, ox, oy).map(b => [b.x + b.w / 2, b.y + b.h / 2]) } : {}) }; },
  pzKinds() { return Object.keys(PZT).map(k => [k, PZT[k].lo, PZT[k].hi]); },
  // generate one and report what a checker needs: the answers, the right one, how wide the question is in both languages
  pzGen(kind, level) { const q = PZT[kind].g(level), p = { q, ...pzLayout(q) }; if (q.xd) pzBakeX(p); return { x: [].concat(q.x || []).filter(Boolean).map(String), xo: q.xo, xw: [].concat(q.x || []).filter(Boolean).map(s => isPix(('' + s).toUpperCase()) ? textW('' + s) : 999), n: q.o.length, a: q.a, o: q.o.map(v => typeof v == 'function' ? null : v.t || v), qw: [q.q[0], q.q[1], Lp(q.q)].map(s => pzPrompt(s, q.qi, 0, 0, 1)) }; },
  pzShot(kind, level) { const q = PZT[kind].g(level); return pzBake({ L: level, q, ...pzLayout(q) }).toDataURL(); },
  pzSkill(s) { meta.pz.s = s; meta.pz.a = {}; meta.pz.h = []; },
  hurt(d = 999) { P.inv = 0; hurtPlayer(d); },
});
