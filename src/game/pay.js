// ---------- pay: what a maths task is worth in coins, and how every extra step eats into it ----------
// Each maths enemy wears its reward under itself as a row of coins, at most PAY_MAX of them (a big reward is the
// same row of heavier coins). Answered in the fewest rounds there were (the task's par, skill.js) the row stays
// whole. Every round over that, a refused one included, knocks the last coin off: it drops, fades and leaves an
// empty socket, so what was lost stays in sight. The first coin is never lost. When the task is answered the coins
// still there fly up to the counter under the top strip, and the counter grows as each of them lands.
const PAY_MAX = 5;
let payFx = [], payBlink = 0;
function payBase(e) {
  if (e.eq) return e.eq.boss ? 2 + 2 * e.eq.depth : 1 + e.eq.depth;
  if (e.iq) return max(1, round(sqrt(abs(e.v0) + 24) / 1.4));
  return max(1, round(sqrt(abs(e.v0) + (e.mod | 0)) / 1.4)) + (e.rings ? ceil(e.L / 4) + e.rings.length : 0);      // a ring's wait is paid for
}
const payTask = e => e.eq ? e.eq.sk : e.sk;
const paySlots = e => min(payBase(e), PAY_MAX);
// the fewest rounds still needed from where the task stands now
function payRem(e, t) {
  const ids = mgAboard();
  let r = -1;
  if (e.eq) r = -1;                                   // its count is a rough one: there only the wasted rounds are held against the player
  else if (e.iq) r = e.open ? 0 : iqPar(e.v, e.iq, ids);
  else if (e.lk) { const grp = numLinked(e); r = grp.length ? (mgSolve(grp.map(o => o.v), ids, grp.map(o => o.mod | 0)) || { length: -1 }).length : 0; }
  else r = e.dead ? 0 : mgPar(e.v, ids, e.mod | 0, e.dn || 1);
  return r < 0 ? max(0, t.par - t.ok) : r;
}
// rounds beyond the fewest, counted the moment they are fired: those spent so far plus those still needed, less the
// par. Worked out once per round fired, and it never goes back down.
function payOver(e) {
  const t = payTask(e);
  if (!t) return 0;
  const n = t.ok + t.bad;
  if (e.payN !== n) { e.payN = n; e.payO = max(e.payO | 0, n + (t.done ? 0 : payRem(e, t)) - t.par); }
  return e.payO;
}
const payKept = e => (typeof ddNonPunitivePay == 'function' && ddNonPunitivePay()) ? paySlots(e) : max(1, paySlots(e) - payOver(e));
const payNow = e => max(1, floor(payBase(e) * payKept(e) / paySlots(e)));
const payHeld = () => payFx.reduce((s, c) => s + (c.v | 0), 0);      // coins still in the air: not on the counter yet
// how far under its middle an enemy ends, whatever it is wearing
function payDown(e) {
  let d = e.rings ? e.r + 3 : e.mod ? 13 : e.iq ? 9 : e.hh + 4;
  if (e.hull) for (const p of e.hull.parts) if (!p.dead && !p.loose) d = max(d, p.y - e.y + HS / 2 + 2);
  return round(d);
}
function payCoin(x, y, on, c) {
  g.fillStyle = on ? K.o : c || K['4'];
  g.fillRect(x + 1, y, 2, 4); g.fillRect(x, y + 1, 4, 2);
  if (on) { g.fillStyle = K['7']; g.fillRect(x + 1, y + 1, 1, 1); g.fillStyle = K.n; g.fillRect(x + 2, y + 3, 1, 1); g.fillRect(x + 3, y + 2, 1, 1); }
  else { g.fillStyle = K['0']; g.fillRect(x + 1, y + 1, 2, 2); }
}
// the row under an enemy; a coin that has just gone is sent falling from here
function payDraw(e) {
  if (smUp() || e.dead) return;                       // the smart round pays at its end, not per number
  const n = paySlots(e), k = payKept(e), x0 = round(e.x) - (n * 5 - 1 >> 1), y = round(e.y) + payDown(e);
  if (e.payK > k) {
    for (let i = k; i < e.payK; i++) payFx.push({ x: x0 + i * 5, y, vx: rnd(-14, 14), vy: -34, l: .9, m: .9 });
    e.payAt = timeNow; sfx('tick', .7, .5);
  }
  e.payK = k; e.payX = x0; e.payY = y;
  const red = timeNow - e.payAt < .45 && floor(timeNow * 14) % 2;
  for (let i = 0; i < n; i++) payCoin(x0 + i * 5, y, i < k, red && i == k ? K.i : 0);
}
// the task is answered: its coins leave for the counter one after another, each carrying its share
function payFly(e, coins) {
  const k = payKept(e), x0 = e.payX === undefined ? e.x - k * 2.5 : e.payX, y = e.payY === undefined ? e.y : e.payY;
  for (let i = 0; i < k; i++) payFx.push({ x: x0 + i * 5, y, fx: x0 + i * 5, fy: y, d: i * .07, t: 0, v: floor(coins * (i + 1) / k) - floor(coins * i / k) });
}
const payAt = () => [mx(W - 9, 4), 14];                        // where the counter's coin sign stands
function payStep(dt) {
  if (payBlink > 0) payBlink -= dt;
  for (const c of payFx) {
    if (c.v === undefined) { c.l -= dt; c.vy += 190 * dt; c.x += c.vx * dt; c.y += c.vy * dt; if (c.l <= 0) c.dead = true; continue; }
    if ((c.d -= dt) > 0) continue;
    const u = min(1, (c.t += dt) / .5), s = u * u * (3 - 2 * u), [tx, ty] = payAt();
    c.x = c.fx + (tx - c.fx) * s; c.y = c.fy + (ty - c.fy) * s - sin(u * PI) * 14;
    if (u >= 1) { c.dead = true; payBlink = .18; sfx('pick', 1.9, .35); }
  }
  prune(payFx);
}
function payFxDraw() {
  for (const c of payFx) {
    if (c.v === undefined) { g.globalAlpha = clamp(c.l / c.m * 1.6, 0, 1); payCoin(round(c.x), round(c.y), 0, K.i); g.globalAlpha = 1; }
    else payCoin(round(c.x), round(c.y), 1);
  }
}
// the purse on the play screen, under the top strip: it grows as the coins land
function payHud() {
  text(meta.coins - payHeld() + ' ¤', W - 3, 14, payBlink > 0 ? K['7'] : K.o, 2);
}
