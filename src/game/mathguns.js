// ---------- math guns: the arithmetic arsenal against number enemies ----------
// A pure model, shared by every view (the 2D field here, a 3D cockpit or anything else): what each gun does,
// the arithmetic, unlocks, magazines and reloads, coins, the loadout and how big an enemy's number gets.
// Nothing in this file draws, aims or knows where a shot flies: a view arms the guns (mgArm), ticks them
// (mgTick), asks for a round (mgTake) and, when a round lands, applies it (mgHit).
//
// Rules: division only works when it is exact (4 ÷ 3 does nothing), subtraction never goes below zero
// (2 - 4 does nothing). An enemy is beaten when its number is exactly 0, so you divide to shrink, subtract to finish.
// op: '-' or '÷'; n: the operand; rl: seconds to reload one round (the stronger the gun, the longer); c: colour;
// need: numbers zeroed in total (over all runs) before the gun is earned.
// '×-1' does nothing to a plain number (they never go below zero); it is the key to minus signs in an equation.
const MG = [
  { id: 's1', op: '-', n: 1, rl: .55, c: 'r', need: 0 },
  { id: 'd2', op: '÷', n: 2, rl: 1.0, c: 'b', need: 0 },
  { id: 's2', op: '-', n: 2, rl: .9, c: 'r', need: 4 },
  { id: 'neg', op: '×', n: -1, rl: 1.2, c: 'm', need: 6 },      // flips a sign: only an equation has one (late/equation.js)
  { id: 'd3', op: '÷', n: 3, rl: 1.5, c: 'e', need: 10 },
  { id: 's4', op: '-', n: 4, rl: 1.4, c: 'o', need: 20 },
  { id: 'd5', op: '÷', n: 5, rl: 2.1, c: '6', need: 35 },
  { id: 's8', op: '-', n: 8, rl: 2.1, c: 'n', need: 55 },
  { id: 'd7', op: '÷', n: 7, rl: 2.8, c: 'i', need: 80 },
];
const MG_SLOTS = 4;           // guns carried into a run; '-1' is always one of them, so every number can reach 0
const MG_BASE = 's1';
const MAG0 = 3, MAG_MAX = 10; // rounds in a magazine: three to start, bought one at a time up to ten
const MG_GAP = .12;           // shortest time between two rounds of the same gun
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
// the loadout: earned guns only, '-1' first and always there, at most MG_SLOTS
function mgLoadout() {
  const ids = [MG_BASE];
  for (const id of meta.mg) { const q = mgDef(id); if (q && mgOpen(q) && !ids.includes(id) && ids.length < MG_SLOTS) ids.push(id); }
  return ids;
}
function mgToggle(id) {        // returns 'on', 'off', 'full' or 'fixed'
  if (id == MG_BASE) return 'fixed';
  const cur = mgLoadout().slice(1);
  if (cur.includes(id)) { meta.mg = cur.filter(v => v != id); saveMeta(); return 'off'; }
  if (cur.length + 1 >= MG_SLOTS) return 'full';
  meta.mg = [...cur, id]; saveMeta(); return 'on';
}
// the arithmetic: the new value, or -1 when the operation does not apply
function mgApply(v, q) {
  if (q.op == '÷') return v > 0 && v % q.n == 0 ? v / q.n : -1;
  if (q.op != '-') return -1;
  return v - q.n >= 0 ? v - q.n : -1;
}
// what a hit looks like in words: '12 ÷ 2 = 6', or '4 ÷ 3' with ok false
function mgFormula(v, q) {
  const r = mgApply(v, q), s = v + ' ' + q.op + ' ' + q.n;
  return { r, ok: r >= 0, txt: r >= 0 ? s + ' = ' + r : s };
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
function mgHit(v0, v, q) {
  const f = mgFormula(v, q);
  f.zero = f.r == 0;
  if (f.zero) {
    const before = MG.filter(mgOpen).length;
    meta.zeroed = (meta.zeroed | 0) + 1;
    f.coins = max(1, round(sqrt(v0) / 1.4));
    meta.coins += f.coins;
    f.unlocked = MG.filter(mgOpen).slice(before);
    saveMeta();
  }
  return f;
}

// ---- how big a number gets: grows with the difficulty level and is built from the divisors the player carries,
// so dividing is worth it; from level 2 some carry a remainder that has to be subtracted first (25 = 3·8 + 1) ----
function mgNumber(lvl, ids = mgLoadout()) {
  const qs = ids.map(mgDef), divs = qs.filter(q => q.op == '÷').map(q => q.n), subs = qs.filter(q => q.op == '-').map(q => q.n);
  const top = min(999, round(8 + 8 * lvl + 2 * lvl * lvl));
  let v = rndi(1, 3 + min(6, lvl));
  for (let i = 0; i < 9 && divs.length; i++) {
    const d = pick(divs);
    if (v * d > top) break;
    v *= d;
    if (chance(.2)) break;
  }
  if (lvl >= 2 && chance(min(.6, .12 * lvl))) v += rndi(1, max(...subs));
  return clamp(v, 1, 999);
}
// fewest rounds that bring v to 0 with these guns (breadth-first over the values below v)
function mgPar(v, ids = mgLoadout()) {
  const qs = ids.map(mgDef), seen = new Map([[v, 0]]), q = [v];
  for (let i = 0; i < q.length; i++) {
    const x = q[i], d = seen.get(x);
    if (x == 0) return d;
    for (const g of qs) { const y = mgApply(x, g); if (y >= 0 && !seen.has(y)) { seen.set(y, d + 1); q.push(y); } }
  }
  return -1;
}
