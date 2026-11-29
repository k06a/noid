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
const mgLabel = q => q.op + q.n;
const mgOpen = q => (meta.zeroed | 0) >= q.need;
// one more round in the magazine; prices double each time and the stronger guns cost a little more
const mgMagLvl = q => (meta.mag[q.id] | 0);
const mgMag = q => MAG0 + mgMagLvl(q);
const mgPrice = q => round(6 * pow(2, mgMagLvl(q)) * (1 + MG.indexOf(q) * .15));
function mgBuyMag(q) {
  if (mgMag(q) >= MAG_MAX || meta.coins < mgPrice(q)) return false;
  meta.coins -= mgPrice(q); meta.mag[q.id] = mgMagLvl(q) + 1; saveMeta();
  return true;
}
// the loadout: earned guns only, the fixed ones first and always there, at most MG_SLOTS
function mgLoadout() {
  const ids = MG_FIXED.slice();
  for (const id of meta.mg) { const q = mgDef(id); if (q && mgOpen(q) && !ids.includes(id) && ids.length < MG_SLOTS) ids.push(id); }
  return ids;
}
function mgToggle(id) {        // returns 'on', 'off', 'full' or 'fixed'
  if (MG_FIXED.includes(id)) return 'fixed';
  const cur = mgLoadout().slice(MG_FIXED.length);
  if (cur.includes(id)) { meta.mg = cur.filter(v => v != id); saveMeta(); return 'off'; }
  if (cur.length + MG_FIXED.length >= MG_SLOTS) return 'full';
  meta.mg = [...cur, id]; saveMeta(); return 'on';
}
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
  else { r = q.op == '+' ? v + n : v - n; if (r && (r > 0) != (v > 0)) return null; }      // never across zero
  return abs(r) > MG_TOP ? null : r + 0;
}
// what a hit looks like in words: '12 ÷ 2 = 6', or '4 ÷ 3' with ok false. On a clock the twelves that fell away are
// written out, '3 - 4 + 12 = 11' or '5 × 3 - 12 = 3', and laps says how many (signed: below zero is negative)
function mgFormula(v, q, m = 0) {
  const r = mgApply(v, q, m), s = v + ' ' + q.op + ' ' + q.n, laps = m && r !== null ? (mgRaw(v, q) - r) / m : 0;
  return { r, ok: r !== null, laps, txt: r !== null ? s + (laps ? (laps > 0 ? ' - ' : ' + ') + abs(laps) * m : '') + ' = ' + r : s };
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
  if (!s || s.ammo <= 0 || s.cd > 0) return null;
  s.ammo--; s.cd = MG_GAP; s.kick = .15;
  return s.q;
}
// a round lands on a number: the formula, plus coins and unlocks when it reaches 0
function mgHit(v0, v, q, m = 0) {
  const f = mgFormula(v, q, m);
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
// where a clock starts: any hour but twelve
const mgClock = () => rndi(1, CLOCK_M - 1);
const mgClocksOn = () => (meta.zeroed | 0) >= CLOCK_NEED;
// fewest rounds that bring v to 0 with these guns (breadth-first over -999..999, or round the clock), -1 when there is no way
function mgPar(v, ids = mgLoadout(), m = 0) {
  const qs = ids.map(mgDef), seen = new Map([[v, 0]]), q = [v];
  for (let i = 0; i < q.length; i++) {
    const x = q[i], d = seen.get(x);
    if (x == 0) return d;
    for (const g of qs) { const y = mgApply(x, g, m); if (y !== null && !seen.has(y)) { seen.set(y, d + 1); q.push(y); } }
  }
  return -1;
}
