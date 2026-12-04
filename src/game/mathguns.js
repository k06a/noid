// ---------- math guns: the arithmetic arsenal against number enemies ----------
// A pure model, shared by every view (the 2D field here, a 3D cockpit or anything else): what each gun does,
// the arithmetic, unlocks, magazines and reloads, coins, the loadout and how big an enemy's number gets.
// Nothing in this file draws, aims or knows where a shot flies: a view arms the guns (mgArm), ticks them
// (mgTick), asks for a round (mgTake) and, when a round lands, applies it (mgHit).
//
// Rules: an enemy is beaten when its number is exactly 0. Division only works when it is exact (4 ÷ 3 does nothing).
// Adding and subtracting never jump across zero (2 - 4 and -2 + 4 do nothing). Multiplying grows the number and
// × -1 flips its sign, which swaps the finishing arm: a positive number is finished with minus, a negative one with
// plus. Nothing may leave the range -999..999.
// A clock is a number that lives on a circle (m = 12 hours, twelve o'clock is 0), and there nothing is refused but an
// inexact division: every result is taken round the circle. 3 - 4 lands on 11, 11 + 2 on 1, 4 × 3 on 0, × -1 mirrors
// the face. So a gun can jump over zero for ever: -3 from 1 only ever sees 10, 7, 4, 1, while -5 shares no factor
// with 12 and gets to 0 from anywhere.
// A fraction is a number with a denominator in the way (d > 1, kept below the numerator v), always in lowest
// terms. The goal is still 0, which no fraction reaches until it is whole. One rule says what a shot touches: it
// acts on the numerator, and the fraction then tidies itself, which is shown as a step of its own. So 3/4 × 2 =
// 6/4 = 3/2, × 2 again = 6/2 = 3, and 3 is an ordinary number; 3/4 × 3 = 9/4 just grows. Dividing works only when
// it goes into the numerator (3/4 ÷ 3 = 1/4, 3/4 ÷ 2 does nothing, as 3 ÷ 2 does nothing). Plus and minus move
// the value by whole units, written in the fraction's own parts so the numerator is seen to move (7/4 - 4/4 = 3/4),
// and never across zero (3/4 - 1 does nothing). The denominator never grows.
// op: '-', '+', '×' or '÷'; n: the operand; rl: seconds to reload one round (the stronger the gun, the longer);
// c: colour; need: numbers zeroed in total (over all runs) before the gun is earned. Keep the list sorted by need.
// A view lays the guns out as a cross: '-' left, '+' right, '×' up, '÷' down, × -1 in the centre; a gun may name
// its own place with arm: 0 left, 1 right, 2 up, 3 down, 4 centre.
const MG = [
  { id: 's1', op: '-', n: 1, rl: .55, c: 'r', need: 0 },
  { id: 'neg', op: '×', n: -1, rl: 1.2, c: '7', need: 0 },
  { id: 'd2', op: '÷', n: 2, rl: 1.0, c: 'b', need: 0 },
  { id: 's2', op: '-', n: 2, rl: .9, c: 'r', need: 4 },
  { id: 'a1', op: '+', n: 1, rl: .55, c: 'v', need: 7 },
  { id: 'd3', op: '÷', n: 3, rl: 1.5, c: 'e', need: 10 },
  { id: 'm2', op: '×', n: 2, rl: 1.0, c: 'm', need: 15 },
  { id: 's4', op: '-', n: 4, rl: 1.4, c: 'o', need: 20 },
  { id: 's3', op: '-', n: 3, rl: 1.15, c: 'f', need: 24 },
  { id: 'a2', op: '+', n: 2, rl: .9, c: 'v', need: 28 },
  { id: 'd5', op: '÷', n: 5, rl: 2.1, c: '6', need: 35 },
  { id: 's5', op: '-', n: 5, rl: 1.6, c: 'j', need: 40 },
  { id: 'm3', op: '×', n: 3, rl: 1.5, c: 'm', need: 45 },
  { id: 's8', op: '-', n: 8, rl: 2.1, c: 'n', need: 55 },
  { id: 'd7', op: '÷', n: 7, rl: 2.8, c: 'i', need: 80 },
  // Stage-lent structural & place-value calibers (need: 999 keeps classic Hangar unlock ladder untouched)
  { id: 'a3', op: '+', n: 3, rl: 1.0, c: 'b', need: 999 },
  { id: 'a4', op: '+', n: 4, rl: 1.2, c: 'a', need: 999 },
  { id: 'm4', op: '×', n: 4, rl: 1.7, c: 'm', need: 999 },
  { id: 's10', op: '-', n: 10, rl: 1.8, c: 'n', need: 999 },
  { id: 'd4', op: '÷', n: 4, rl: 1.6, c: 'b', need: 999 },
  { id: 'd6', op: '÷', n: 6, rl: 1.8, c: 'e', need: 999 },
  { id: 'd9', op: '÷', n: 9, rl: 2.0, c: '6', need: 999 },
  { id: 'imp', op: '⇄', n: 0, rl: .4, c: 'o', arm: 4, lbl: '⇄', need: 999 },
];
const MG_FIXED = ['s1', 'neg']; // always carried: '-1' so every number can reach 0, × -1 as the hub of the cross
const MG_SLOTS = 6;             // guns carried into a run, the fixed ones included
const MG_BASE = 's1', MG_TOP = 999;
const mgArmOf = q => q.arm !== undefined ? q.arm : q.op == '×' && q.n < 0 ? 4 : q.op == '-' ? 0 : q.op == '×' ? 2 : q.op == '÷' ? 3 : 1;
const MAG0 = 3, MAG_MAX = 10; // rounds in a magazine: three to start, bought one at a time up to ten
const MG_GAP = .12;           // shortest time between two rounds of the same gun
const CLOCK_M = 12;           // hours on a clock enemy
const CLOCK_NEED = 6;         // numbers zeroed in total before clocks start to turn up
const mgDef = id => MG.find(q => q.id == id);
const mgLabel = q => q.id == 'imp' ? (typeof bfsInspectField == 'function' ? bfsInspectField().glyph : '⇄') : (q.lbl || q.op + q.n);
const mgOpen = q => q.need < 500 && (meta.zeroed | 0) >= q.need;
// one more round in the magazine; prices double each time and the stronger guns cost a little more
const mgMagLvl = q => (meta.mag[q.id] | 0);
const mgMag = q => MAG0 + mgMagLvl(q);
const mgPrice = q => round(6 * pow(2, mgMagLvl(q)) * (1 + MG.indexOf(q) * .15));
function mgBuyMag(q) {
  if (mgMag(q) >= MAG_MAX || meta.coins < mgPrice(q)) return false;
  meta.coins -= mgPrice(q); meta.mag[q.id] = mgMagLvl(q) + 1; saveMeta();
  return true;
}
// The player's own order of the earned guns that are not fixed (meta.mg, kept across runs): a gun earned since the
// last look joins at the end. The fixed ones and the first of this list, MG_SLOTS in all, go into a run.
function mgOrder() {
  const ok = id => { const q = mgDef(id); return q && mgOpen(q) && !MG_FIXED.includes(id); };
  const ids = meta.mg.filter((id, i) => ok(id) && meta.mg.indexOf(id) == i);
  for (const q of MG) if (ok(q.id) && !ids.includes(q.id)) ids.push(q.id);
  return meta.mg = ids;
}
// ---- what a round asks for ----
// A kind of maths task says which guns it is built around: mgTask(id, on, guns). on() tells whether the kind is in
// play yet; guns are the ones it would like on board, any one of them will do. When a sector is offered, mgPlan()
// turns the tasks of the coming round into its mandatory guns (mgReq while the round lasts): plain numbers always
// name a divider, then one more kind, picked at random, names a gun of its own. The round brings these itself, so
// they ride above the player's list and cannot be left at home; the player fills the places that remain. A gun
// that is not earned yet may be asked for too, if it is one of the next MG_LEND on the ladder: it is lent for the
// round. Every generator builds its tasks from the guns on board, so whatever is asked for is also what the
// numbers are made of, and nothing on the field ever needs a gun that stayed at home.
// MG_REQ_MAX keeps the mandatory part smaller than the free places, so there is always a choice left.
const MG_TASKS = [], MG_REQ_MAX = 2, MG_LEND = 2;
const mgTask = (id, on, guns) => { MG_TASKS.push({ id, on, guns }); };
let mgReq = [];
// may a round ask for this gun: it is earned, or one of the next MG_LEND on the ladder
function mgCan(id) {
  const q = mgDef(id);
  return !!q && q.need < 500 && !MG_FIXED.includes(id) && (mgOpen(q) || MG.filter(q => q.need < 500 && !mgOpen(q)).slice(0, MG_LEND).includes(q));
}
// theme: the kind of task the round is about (skill.js); it names its gun right after the numbers
function mgPlan(theme) {
  const req = [], rest = shuffle(MG_TASKS.slice(1)), th = rest.find(t => t.id == theme);
  for (const t of [MG_TASKS[0], ...(th ? [th] : []), ...rest.filter(t => t != th)]) {
    if (req.length >= MG_REQ_MAX || !t.on()) continue;
    const c = t.guns.filter(id => mgCan(id) && !req.includes(id));
    if (c.length) req.push(pick(c));
  }
  return req;
}
// fixed, then what the round asks for, then the player's own order
function mgLoadout() {
  const ids = MG_FIXED.slice();
  for (const id of [...mgReq, ...mgOrder()]) if (mgDef(id) && !ids.includes(id) && ids.length < MG_SLOTS) ids.push(id);
  return ids;
}
// is there anything to decide before a round: do more guns wait than there are free places?
const mgChoice = () => mgOrder().filter(id => !mgReq.includes(id)).length > MG_SLOTS - new Set([...MG_FIXED, ...mgReq]).size;
// the arithmetic: the new value, or null when the operation does not apply. m is the modulus of a clock (0: a plain
// number); mgRaw is the same result before it is taken round the circle (3 - 4 is -1 there, and 11 on the face)
function mgRaw(v, q) {
  const n = q.n;
  if (q.op == '÷') return !v || v % n ? null : v / n;
  return q.op == '×' ? v * n : q.op == '+' ? v + n : v - n;
}
function mgApply(v, q, m = 0) {
  const n = q.n;
  let r;
  if (m) { r = mgRaw(v, q); return r === null ? null : (r % m + m) % m; }
  if (q.op == '÷') { if (!v || v % n) return null; r = v / n; }
  else if (q.op == '×') r = v * n;
  else { r = q.op == '+' ? v + n : v - n; if (r && (v ? (r > 0) != (v > 0) : r < 0)) return null; }      // never across zero
  return abs(r) > MG_TOP ? null : r + 0;
}
// the same for a fraction v/d in lowest terms: [numerator, denominator, parts changed (1 numerator, 2 denominator),
// the result before it was reduced as [numerator, denominator] or undefined], or null. A denominator of 1 means the
// number is whole again. Only a multiplication ever leaves something to reduce.
const mgGcd = (a, b) => { a = abs(a); b = abs(b); while (b) [a, b] = [b, a % b]; return a; };
function mgFrac(v, d, q) {
  const n = q.n;
  let a;
  if (q.op == '÷') { if (!v || v % n) return null; a = v / n; }
  else if (q.op == '×') a = v * n;
  else { a = q.op == '+' ? v + n * d : v - n * d; if (a && (a > 0) != (v > 0)) return null; }
  if (abs(a) > MG_TOP) return null;
  if (!a) return [0, 1, 1];
  const k = mgGcd(a, d);
  return [a / k, d / k, k > 1 ? 3 : 1, k > 1 ? [a, d] : undefined];
}
const mgFrS = (v, d) => d > 1 ? v + '/' + d : '' + v;
// what a hit looks like in words: '12 ÷ 2 = 6', or '4 ÷ 3' with ok false. On a clock the twelves that fell away are
// written out, '3 - 4 + 12 = 11' or '5 × 3 - 12 = 3', and laps says how many (signed: below zero is negative).
// A fraction (d > 1) reads '3/4 × 3 = 9/4', and with the reduction as its own step '3/4 × 2 = 6/4 = 3/2'; plus and
// minus are written in its own parts, '7/4 - 4/4 = 3/4'.
// d is the denominator after the hit (1: whole), ch the parts of the fraction that changed, mid the unreduced result.
function mgFormula(v, q, m = 0, d = 1) {
  if (d > 1) {
    const f = mgFrac(v, d, q), s = mgFrS(v, d);
    if (!f) return { r: null, ok: false, laps: 0, d, txt: s + ' ' + q.op + ' ' + q.n };
    return { r: f[0], ok: true, laps: 0, d: f[1], ch: f[2], mid: f[3], txt: s + ' ' + q.op + ' ' + (q.op == '+' || q.op == '-' ? q.n * d + '/' + d : q.n) + (f[3] ? ' = ' + f[3][0] + '/' + f[3][1] : '') + ' = ' + mgFrS(f[0], f[1]) };
  }
  const r = mgApply(v, q, m), s = v + ' ' + q.op + ' ' + q.n, laps = m && r !== null ? (mgRaw(v, q) - r) / m : 0;
  return { r, ok: r !== null, laps, d: 1, txt: r !== null ? s + (laps ? (laps > 0 ? ' - ' : ' + ') + abs(laps) * m : '') + ' = ' + r : s };
}

// ---- runtime: one magazine per gun. Reload is free and endless but not instant: one round every q.rl seconds ----
function mgArm(ids = mgLoadout()) {
  return ids.map(id => { const q = mgDef(id), cap = mgMag(q); return { q, cap, ammo: cap, rt: 0, cd: 0, kick: 0 }; });
}
function mgTick(guns, dt) {
  for (const s of guns) {
    if (s.cd > 0) s.cd -= dt;
    if (s.kick > 0) s.kick -= dt;
    if (s.ammo < s.cap) { if ((s.rt += dt) >= s.q.rl) { s.rt = 0; s.ammo++; } }
    else s.rt = 0;
  }
}
// a round leaves the gun: returns its definition, or null when the magazine is empty or the gun still recoiling
function mgTake(s) {
  if (!s) return null;
  if (typeof bfsCadetBarrel != 'undefined' && bfsCadetBarrel) {
    if (bfsBarrelCd > 0) return null;
    bfsBarrelCd = bfsBarrelMax;
    s.kick = .15;
    return s.q;
  }
  if (s.ammo <= 0 || s.cd > 0) return null;
  s.ammo--; s.cd = MG_GAP; s.kick = .15;
  return s.q;
}
// a round lands on a number: the formula, plus coins and unlocks when it reaches 0
function mgHit(v0, v, q, m = 0, d = 1) {
  const f = mgFormula(v, q, m, d);
  f.zero = f.r === 0;
  if (f.zero) {
    const before = MG.filter(mgOpen).length;
    meta.zeroed = (meta.zeroed | 0) + 1;
    f.coins = max(1, round(sqrt(abs(v0) + m) / 1.4));
    meta.coins += f.coins;
    f.unlocked = MG.filter(mgOpen).slice(before);
    saveMeta();
  }
  return f;
}

// ---- how big a number gets: grows with the difficulty level and is built from the divisors the player carries,
// so dividing is worth it; from level 2 some carry a remainder to subtract first (25 = 3·8 + 1) or, with a plus gun
// on board, fall short of a round number (23 = 3·8 - 1); from level 3 some arrive negative. Always solvable. ----
function mgNumber(lvl, ids = mgLoadout()) {
  const qs = ids.map(mgDef), of = op => qs.filter(q => q.op == op && q.n > 0).map(q => q.n), divs = of('÷'), subs = of('-'), adds = of('+');
  const top = min(MG_TOP, round(8 + 8 * lvl + 2 * lvl * lvl));
  for (let t = 0; t < 12; t++) {
    let v = rndi(1, 3 + min(6, lvl));
    for (let i = 0; i < 9 && divs.length; i++) {
      const d = pick(divs);
      if (v * d > top) break;
      v *= d;
      if (chance(.2)) break;
    }
    if (lvl >= 2 && chance(min(.6, .12 * lvl))) v += adds.length && chance(.4) ? -rndi(1, max(...adds)) : rndi(1, max(...subs));
    v = clamp(v, 1, MG_TOP);
    if (lvl >= 3 && chance(.2)) v = -v;
    if (mgPar(v, ids) >= 0) return v;
  }
  return rndi(1, 9);
}
// A fraction for the queue, [numerator, denominator] in lowest terms, or null when the loadout cannot clear a
// denominator. The denominator is built from the multipliers on board (×2: 2, 4, 8; ×3: 3, 9; both: 6, 12 too) and
// the numerator shares nothing with it. Always solvable.
function mgFraction(lvl, ids = mgLoadout()) {
  const muls = ids.map(mgDef).filter(q => q.op == '×' && q.n > 1).map(q => q.n);
  if (!muls.length) return null;
  for (let t = 0; t < 20; t++) {
    let d = 1, v;
    for (let i = 0, k = rndi(1, lvl < 3 ? 2 : 3); i < k; i++) { const n = pick(muls); if (d * n <= (lvl < 6 ? 12 : 18)) d *= n; }
    do v = rndi(1, round(3 + min(27, lvl * 2))); while (mgGcd(v, d) > 1);
    if (lvl >= 3 && chance(.2)) v = -v;
    if (mgPar(v, ids, 0, d) >= 0) return [v, d];
  }
  return null;
}
const MG_FRAC = .28;          // the share of a wave's numbers that are fractions, once a multiplier is carried
// where a clock starts: any hour but twelve. The level says how far from twelve it is in rounds, with these guns:
// one or two at first, as far as the guns allow later
function mgClock(lvl = 1, ids = mgLoadout()) {
  const ps = [];
  for (let h = 1; h < CLOCK_M; h++) ps.push([h, mgPar(h, ids, CLOCK_M)]);
  const want = min(1 + lvl / 3, max(...ps.map(p => p[1]))), hs = ps.filter(p => p[1] > want - 1 && p[1] <= want + 1);
  return hs.length ? pick(hs)[0] : rndi(1, CLOCK_M - 1);
}
const mgClocksOn = () => (meta.zeroed | 0) >= CLOCK_NEED;
mgTask('num', () => true, ['d2', 'd3', 'd5', 'd7']);      // numbers are products of the dividers on board
mgTask('frac', () => true, ['m2', 'm3']);                 // a denominator is cleared by multiplying
mgTask('clock', mgClocksOn, ['s3', 's5', 'a2']);          // steps that land on twelve from either side
// fewest rounds that bring v (or the fraction v/d) to 0 with these guns: breadth-first over -999..999, round the
// clock, or over fractions whose denominator only ever shrinks. -1 when there is no way
function mgPar(v, ids = mgLoadout(), m = 0, d = 1) {
  const qs = ids.map(mgDef), key = (x, b) => x * 64 + b, seen = new Map([[key(v, d), 0]]), q = [[v, d]];
  for (let i = 0; i < q.length; i++) {
    const [x, b] = q[i], n = seen.get(key(x, b));
    if (x == 0) return n;
    for (const g of qs) {
      let y, c = 1;
      if (b > 1) { const f = mgFrac(x, b, g); if (!f) continue; [y, c] = f; }
      else if ((y = mgApply(x, g, m)) === null) continue;
      if (!seen.has(key(y, c))) { seen.set(key(y, c), n + 1); q.push([y, c]); }
    }
  }
  return -1;
}

// ---- linked numbers: several numbers that take every round together ----
// One round lands on all of them at once, and it only goes through when the operation applies to every one that is
// still above zero: 12 and 18 take ÷2 and ÷3, but ÷5 is refused by both and the round is spent. So the divisors
// the numbers share are the fast way down, and nobody has to say "greatest common divisor".
// vs: the values, ms: their moduli (0 a plain number, 12 a clock). A member at 0 is gone and no longer has a say.
// Returns the new values, or null when some member refuses; bad (optional) collects the indices that refused.
function mgLink(vs, q, ms = [], bad) {
  const out = [];
  let ok = true;
  for (let i = 0; i < vs.length; i++) {
    if (!vs[i]) { out.push(0); continue; }
    const r = mgApply(vs[i], q, ms[i] | 0);
    if (r === null) { ok = false; if (bad) bad.push(i); }
    out.push(r);
  }
  return ok ? out : null;
}
// The shortest way to bring a linked group to zero with these guns: the gun ids in order, or null when none was
// found. Breadth-first, so the first answer is the shortest. Values may wander up to a few times the biggest start
// (multiplying further out never pays) and the search gives up after cap states.
function mgSolve(vs, ids = mgLoadout(), ms = [], cap = 40000) {
  const qs = ids.map(mgDef), B = 2 * MG_TOP + 1, lim = max(36, 3 * max(...vs.map(abs)));
  const key = a => a.reduce((k, v) => k * B + v + MG_TOP, 0);
  const seen = new Map([[key(vs), null]]), todo = [vs];
  for (let i = 0; i < todo.length && todo.length < cap; i++) {
    const x = todo[i];
    if (x.every(v => !v)) { const path = []; for (let k = key(x), p; (p = seen.get(k)); k = p[0]) path.unshift(p[1]); return path; }
    for (const g of qs) {
      const y = mgLink(x, g, ms);
      if (!y || y.some(v => abs(v) > lim)) continue;
      const k = key(y);
      if (!seen.has(k)) { seen.set(k, [key(x), g.id]); todo.push(y); }
    }
  }
  return null;
}
// A linked group of k for the field: a common part built from the divisors on board, times a small factor of its
// own for each member (12 and 18 are 6·2 and 6·3). From level 2 the whole group may sit a step off its round
// numbers (13 and 19: subtract first), from level 3 it may arrive below zero. With clock, one member is a clock
// whose hour shares a divisor with the rest when it can. Kept only when the shortest way through the link is no
// longer than taking the numbers one at a time, so a link never makes a wave longer.
// Items are a number or { c: hour }; par is the length of the shortest way.
function mgGroup(lvl, k, ids = mgLoadout(), clock = false) {
  const qs = ids.map(mgDef), of = op => qs.filter(q => q.op == op && q.n > 0).map(q => q.n), divs = of('÷'), subs = of('-'), adds = of('+');
  const top = min(MG_TOP, round(8 + 8 * lvl + 2 * lvl * lvl)), cmax = 2 + min(5, floor(lvl)) + (k > 2);
  let best = null;
  for (let t = 0; t < 14; t++) {
    let c = 1;
    for (let i = 0; i < 1 + lvl / 2 && divs.length; i++) { const d = pick(divs); if (c * d * cmax > top) break; c *= d; }
    const cof = shuffle(Array.from({ length: cmax }, (_, i) => i + 1)).slice(0, k);
    let vs = cof.map(f => c * f);
    const ms = vs.map(() => 0);
    if (clock) {
      const hs = []; for (let h = 1; h < CLOCK_M; h++) if (mgGcd(h, c) > 1) hs.push(h);
      vs[0] = hs.length ? pick(hs) : mgClock(lvl, ids); ms[0] = CLOCK_M;
    }
    if (lvl >= 2 && chance(min(.5, .1 * lvl))) {
      const r = adds.length && chance(.35) ? -rndi(1, max(...adds)) : rndi(1, max(...subs));
      vs = vs.map((v, i) => ms[i] ? ((v + r) % ms[i] + ms[i]) % ms[i] || 1 : max(1, v + r));
    }
    if (lvl >= 3 && !clock && chance(.18)) vs = vs.map(v => -v);
    if (new Set(vs).size < k && k > 1 && t < 10) continue;                 // twins are dull
    const path = mgSolve(vs, ids, ms);
    if (!path) continue;
    const solo = vs.reduce((s, v, i) => s + mgPar(v, ids, ms[i]), 0), g = { items: vs.map((v, i) => ms[i] ? { c: v } : v), vs, ms, par: path.length, solo, path };
    if (path.length <= solo) return g;
    if (!best || g.par - g.solo < best.par - best.solo) best = g;
  }
  if (best) return best;
  const vs = Array.from({ length: k }, (_, i) => (i + 1) * (divs[0] || 2));        // nothing fitted: the plainest group there is
  return { items: vs, vs, ms: vs.map(() => 0), par: (mgSolve(vs, ids) || []).length, solo: vs.reduce((s, v) => s + mgPar(v, ids), 0), path: mgSolve(vs, ids) };
}
// numbers zeroed outside a hit (the smart round pays for the whole puzzle at once): returns the guns just earned
function mgZeroed(n) {
  const before = MG.filter(mgOpen).length;
  meta.zeroed = (meta.zeroed | 0) + n;
  return MG.filter(mgOpen).slice(before);
}
