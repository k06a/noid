// ---------- ring enemies: the least common multiple, as something you can watch ----------
// A number enemy inside two or three rings of shield plates. A ring "of 3" is a circle cut into 3 parts: two plates
// and one window. Every ring turns one part per beat, so the window of a ring of 3 faces the ship every 3 beats and
// the window of a ring of 7 every 7. A math round only gets in from below through the windows of all the rings at
// once, and that happens every lcm beats: 21 for 3 and 7, but 12 (not 24) for 4 and 6.
// Nothing has to be kept in the head: each ring prints its own count ("2/3", "5/7"; the window is down when the
// count is full) and the enemy prints the beat under the gate, which starts again after the shared window.
// Inside sits an ordinary small number, finished the ordinary way: bring it to exactly 0.
// The ladder, by numbers zeroed over all runs: one ring, then pairs with no common factor, then wider pairs such as
// 3 and 7, then pairs that share a factor, then three rings.
const RING_LADDER = [
  { need: 12, sets: [[2], [3], [4]] },
  { need: 20, sets: [[2, 3], [3, 4], [2, 5]] },
  { need: 32, sets: [[3, 5], [3, 7], [4, 5], [2, 7]] },
  { need: 48, sets: [[4, 6], [6, 9], [6, 8], [2, 4], [3, 6]] },
  { need: 70, sets: [[2, 3, 4], [2, 3, 5], [3, 4, 6], [2, 4, 5]] },
];
const RING_SHARE = .22;            // of a wave's numbers, once rings are on
const RING_R0 = 14, RING_GAP = 6;  // radius of the inner ring, and from ring to ring
const RING_TURN = .2;              // seconds a ring takes to click one part round
const RING_COL = ['b', 'n', 'j'];  // inner, middle, outer: teal, gold, pink
const ringGcd = (a, b) => b ? ringGcd(b, a % b) : a;
const ringLcm = ps => ps.reduce((l, p) => l * p / ringGcd(l, p), 1);
const ringStage = () => RING_LADDER.filter(s => (meta.zeroed | 0) >= s.need).length;      // 0: not yet
const ringsOn = () => ringStage() > 0;
// the newest step of the ladder most of the time, an older one now and then
function ringPick() {
  const n = min(ringStage(), 1 + floor(skOf('ring').s / 2));      // the ladder opens with the count, and is climbed with skill
  return pick(RING_LADDER[n > 1 && chance(.4) ? rndi(0, n - 2) : n - 1].sets);
}
// what sits inside: a small number one or two rounds from 0 with the guns on board, so the wait is for the window
// and not for the arithmetic
function ringNumber(ids = mgLoadout()) {
  const ok = [];
  for (let v = 1; v <= 16; v++) { const p = mgPar(v, ids); if (p > 0 && p <= 2) ok.push(v); }
  return ok.length ? pick(ok) : 1;
}
const ringItem = ids => ({ r: ringPick(), v: ringNumber(ids) });
// a beat is slow enough to count along with; long cycles tick a little faster so the wait stays bearable
const ringBeat = L => clamp(10 / L, .4, .8);
// the shared window stays longer than a beat. At first long enough to fire on seeing it (a round needs most of a
// second to get there); as the player's skill with rings grows it shortens until the round has to be sent a beat ahead
const ringHold = () => clamp(2 - skOf('ring').s * .08, 1.2, 2);

function mkRing(ps, v, x, cy) {
  const e = mkNum(v, x, cy);
  ps = ps.slice().sort((a, b) => a - b);               // fewer parts inside, where a part is still long enough to see
  e.rings = ps.map((p, i) => ({ p, r: RING_R0 + RING_GAP * i, hit: 0 }));
  e.r = e.rings[ps.length - 1].r + 1;                 // the ball and plain bullets meet the outer ring
  e.L = ringLcm(ps); e.beat = ringBeat(e.L); e.hold = ringHold();
  e.B = max(1, e.L - rndi(3, 5)); e.bt = 0; e.gate = 0;      // the first shared window is a few beats away
  e.amp = rnd(6, max(8, W / 2 - e.r - 26));
  if ((meta.ringSeen | 0) < 3) { meta.ringSeen = (meta.ringSeen | 0) + 1; saveMeta(); popup(W / 2, fieldY(.12), T('ringHint'), K.n, 1); }
  return e;
}
const ringOpen = e => e.B == e.L && e.bt >= RING_TURN;
// how far ring k has turned, in parts: whole on the beat, sliding during the click between two beats
const ringCount = e => e.B - 1 + min(1, e.bt / RING_TURN);
// where the middle of its window is (canvas angle, straight down is PI / 2)
const ringGapAt = (e, k) => PI / 2 + TAU * ringCount(e) / k.p;
function ringStep(e, dt) {
  for (const k of e.rings) if (k.hit > 0) k.hit -= dt;
  if (e.gate > 0) e.gate -= dt;
  if (e.ey > 0) return;                                // the count starts once it has flown in
  e.bt += dt;
  const dur = e.B == e.L ? e.hold : e.beat;
  if (e.bt < dur) return;
  e.bt -= dur; e.B = e.B % e.L + 1;
  if (e.B == e.L) { e.gate = .5; sfx('pick', 1.7, .35); ringFx(e.x, e.y + e.r, 2, 40, .3, K.n); }
  else sfx('tick', e.L - e.B < 3 ? 1.5 : 1, .12);
}
// A math round near a ringed enemy: true when the round is spent. It has to cross every ring, the outer one first,
// inside that ring's window; then it reaches the number like any other round.
function ringShot(e, m) {
  const dx = m.x - e.x, dy = m.y - e.y, d = hypot(dx, dy), R = e.rings;
  if (m.re != e) { m.re = e; m.rk = R.length; }
  while (m.rk > 0 && d <= R[m.rk - 1].r + 2) {
    const k = R[m.rk - 1];
    let off = (atan2(dy, dx) - ringGapAt(e, k)) % TAU;
    if (off > PI) off -= TAU; else if (off < -PI) off += TAU;
    if (abs(off) > PI / k.p) {                        // a plate: the round is gone, and the ring says what it was counting
      k.hit = .35; skShot(e.sk, false);
      popup(e.x, e.y - e.r - 22, (e.B % k.p || k.p) + '/' + k.p + ' ×', K.i);
      for (let i = 0; i < 6; i++) part(m.x, m.y, rnd(-60, 60), rnd(20, 70), rnd(.2, .4), '7ihg', 1, 0, 1);
      sfx('bad', 1.5, .6);
      return true;
    }
    m.rk--;
  }
  if (!m.rk && abs(dx) < e.hw + 2 && abs(dy) < e.hh + 2) { numStruck(e, m); return true; }
  return false;
}
// Each ring: its plates, the window as a faint dotted part (so a ring of 3 counts as 3), and its count beside it.
function ringDraw(e) {
  const x = round(e.x), y = round(e.y), open = ringOpen(e), n = e.rings.length, R = e.r - 1;
  e.rings.forEach((k, i) => {
    const col = k.hit > 0 ? K.i : open ? K['7'] : K[RING_COL[i]], ga = ringGapAt(e, k), half = PI / k.p, da = .8 / k.r, cut = 2.2 / k.r;
    for (let j = 0; j < k.p; j++) {
      const a0 = ga + j * TAU / k.p;
      let s = 0;
      for (let a = -half + cut; a <= half - cut; a += da, s++) {
        const c = cos(a0 + a), sn = sin(a0 + a);
        if (j) { g.fillStyle = col; g.fillRect(round(x + c * k.r), round(y + sn * k.r), 1, 1); g.fillRect(round(x + c * (k.r + 1)), round(y + sn * (k.r + 1)), 1, 1); }
        else if (s % 3 == 0) { g.fillStyle = K['5']; g.fillRect(round(x + c * k.r), round(y + sn * k.r), 1, 1); }
      }
    }
    const c = e.B % k.p || k.p, full = c == k.p, tc = full ? K['7'] : K[RING_COL[i]], s = c + '/' + k.p;
    if (i == 0 && n > 1) text(s, x - R - 3, y - 3, tc, 2);
    else if (i == 1 || n == 1) text(s, x + R + 4, y - 3, tc, 0);
    else text(s, x, y - R - 11, tc, 1);
  });
  // the gate: two marks under the outer ring and the beat between them
  const gy = y + R + 3, gc = open ? K.n : K['5'];
  g.fillStyle = gc;
  for (const sd of [-1, 1]) { g.fillRect(x + sd * 8, gy, 1, 3); g.fillRect(x + sd * 7, gy, 1, 1); g.fillRect(x + sd * 9, gy + 2, 1, 1); }
  text(e.B, x + 1, gy + 1, open ? K['7'] : K.t, 1);
  if (open) { glow(x, y + R, 7, K.n, .5 + .3 * sin(e.t * 14)); glow(x, y, R + 3, K.n, .1); }
}
