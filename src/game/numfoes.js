// ---------- number enemies and the math guns on the 2D field ----------
// A number enemy carries an integer and shrugs off everything except arithmetic: bullets, the ball and blasts only
// clink. Each math gun has a button on the right edge (keys 1-4); pressing it fires one round of that operation at
// once. A round that lands shows its formula ('12 ÷ 2 = 6'); one that cannot apply ('4 ÷ 3', '2 - 4') bounces off
// with a red cross. At exactly 0 the enemy dies and pays coins. The rules and the guns live in mathguns.js.
// A clock is a number on a circle of twelve: the same guns, but a result that leaves the face is carried round it
// instead of being refused, the hand sweeps past twelve and the bells ring. Some guns keep jumping over zero.
// A fraction carries its numerator over its denominator. The goal is still 0, so the denominator has to go first:
// reduce it, multiply it away, then finish the whole number that is left. The part a shot changed lights up.
EK.num = { s: 'eGrunt', hp: 1, sc: 60, hw: 7, hh: 6, drop: .15, ramp: '7onba9', free: 1 };
let mguns = [], mshots = [];
const numBtnCol = q => K[q.c];

function mkNum(v, x, cy, hsaOpts) {
  const e = mkFoe('num', x, -16, { cy });
  e.elite = false; e.sh = 0; e.spr = 'eGrunt';
  e.T = NUM_T; e.num = true; e.v = e.v0 = v; e.lk = 0; e.lkT = 0; e.nope = 0; e.ok = 0; e.okc = K['7'];
  e.cx = x; e.amp = rnd(14, max(16, W / 2 - 24)); e.ey = 110 + rnd(40); e.cd = rnd(2.5, 5);
  if (typeof hsaAttachFoe == 'function') hsaAttachFoe(e, hsaOpts);
  numSize(e);
  return e;
}
function mkClock(v, x, cy) {
  const e = mkNum(v, x, cy);
  e.mod = CLOCK_M; e.spr = 'eClock'; e.va = v; e.vt = v; e.vs = 9; e.vd = -1; e.bell = 0;
  numSize(e);
  return e;
}
// the fraction a carrier shows: for a beat after a multiplication the result as the shot left it (6/4), then what it
// reduced to (3/2, or a whole number and no fraction at all).
// The beat shows why it reduces, in three steps on the plate. The numerator and the denominator open up into
// products, 2·3 over 2·2. Then the fraction falls into two, 2/2 · 3/2. Then the 2/2 turns into the 1 it always
// was, 1 · 3/2, and the 1 drops away to leave 3/2. The arithmetic is already done when the beat starts, so the next
// shot can land at any moment and simply cuts it short.
const numFr = e => e.midT > 0 ? e.mid : e.dn ? [e.v, e.dn] : null;
const FRAC_BEAT = 1.3, FRAC_OPEN = .45, FRAC_TWO = .9;  // the whole beat, when the products split in two, when 2/2 becomes 1
const fracW = (k, r) => abs(r) == 1 && k ? textW((r < 0 ? '-' : '') + k) : textW(r < 0 ? '-' + k : k) + 5 + textW(abs(r));
// one line of the opened fraction, k·r with the shared factor k in its own colour
function fracLine(k, r, x, y, ck, col) {
  const sg = r < 0 ? '-' : '', a = abs(r), w = fracW(k, r);
  let px = round(x - w / 2);
  if (sg) { text(sg, px, y, col); px += textW(sg) + 1; }
  text(k, px, y, ck); px += textW(k);
  if (a == 1) return;
  g.fillStyle = col; g.fillRect(px + 2, y + 3, 1, 1);
  text(a, px + 5, y, col);
}
function numSettle(e) {                               // the beat is over: the fraction tidies itself
  e.midT = 0; e.chg = 3; e.chT = .5; e.ok = .2; numSize(e);
  ringFx(e.x, e.y, 3, 40, .2, e.okc);
  if (!e.dn) for (let i = 0; i < 10; i++) part(e.x + rnd(-e.hw, e.hw), e.y + 2, rnd(-50, 50), rnd(10, 60), rnd(.25, .5), '7b', 1);      // the bar snaps
  sfx('select', 1.3, .5);
}
function mkFrac(v, d, x, cy) {
  const e = mkNum(v, x, cy);
  const k = mgGcd(v, d) || 1;                          // always in lowest terms
  e.v = v /= k; d /= k;
  e.dn = d > 1 ? d : 0; e.v0 = v * d; e.chg = 0; e.chT = 0; e.mid = null; e.midT = 0;      // it pays for the denominator too
  numSize(e);
  return e;
}
// what waits in the queue is a number, { c: hour } for a clock, { f: [numerator, denominator] } for a fraction
// { r: [parts of each ring], v } for a ringed number or { iq: band, v } for an inequality (ineq.js)
// Every one of them arrives inside a ship of parts, see hullfoes.js: a number, a clock or a fraction in a hull with a
// hole to shoot through, a ring or an inequality boxed in a shell. bare: no ship, for the smart round; tight: a slimmer ship, for the
// members of a linked group that fly side by side
const mgAboard = () => mguns.length ? mguns.map(s => s.q.id) : mgLoadout();      // the guns on board, not ones earned since
// Every task made here is watched for the skill model (skill.js): its kind and the shortest answer there is
function numMake(it, x, cy, bare, tight) {
  const ids = mgAboard();
  const shell = n => max(4, round(hullBudget() * .5));
  if (it.iq) { const e = mkIneq(it, x, cy); e.sk = skTask('iq', iqPar(it.v, it.iq, ids)); if (!bare && hullWanted()) mkHull(e, shell(), undefined, false, { hw: 23, hh: 22 }); return e; }
  if (it.r) {
    const e = mkRing(it.r, it.v, x, cy), up = e.r + (it.r.length > 2 ? 12 : 2), dn = e.r + 7;      // the counts beside the rings and the gate under them stay inside
    e.sk = skTask('ring', mgPar(it.v, ids));
    if (!bare && hullWanted()) mkHull(e, shell(), undefined, false, { hw: e.r + 16, hh: (up + dn) / 2, oy: (dn - up) / 2 });
    return e;
  }
  if (it && typeof it == 'object' && it.goal) {
    const e = mkNum(it.v, x, cy, it);
    const goalPar = it.par || abs((it.target ?? (it.goal == 'fill10' ? 10 : 0)) - it.v) || 1;
    e.sk = skTask('num', goalPar);
    if (!bare && hullWanted()) mkHull(e, tight ? max(3, round(hullBudget() * .7)) : hullBudget(), undefined, tight);
    return e;
  }
  const e = it.c ? mkClock(it.c, x, cy) : it.f ? mkFrac(it.f[0], it.f[1], x, cy) : mkNum(it, x, cy);
  e.sk = skTask(it.c ? 'clock' : it.f ? 'frac' : 'num', mgPar(e.v, ids, e.mod | 0, e.dn || 1));
  if (!bare && hullWanted()) mkHull(e, tight ? max(3, round(hullBudget() * .7)) : hullBudget(), undefined, tight);
  return e;
}
function numSize(e) {
  if (e.mod) { e.hw = 10; e.hh = 10; return; }
  const tr = numTier(e.v);
  const fr = numFr(e);
  if (fr) {
    const k = fr[2], w = k ? max(fracW(k, fr[0] / k), fracW(k, fr[1] / k)) : max(textW(fr[0]), textW(fr[1]));
    e.hw = max(7 + tr, ceil(w / 2) + 4 + tr); e.hh = 10 + 2 * (tr > 0); return;
  }
  e.hw = max(6 + tr, ceil(textW(e.v) / 2) + 4 + tr); e.hh = 6 + (tr > 0) + (tr > 2); }
// a handful per wave; their numbers grow with the round and the sector's threat
// The numbers are the wave's math tasks, and the wave lasts until every one of them is zeroed. They come in turns:
// a few on the field, the rest queued and arriving as the field empties. While any task is open, packs of ordinary
// invaders of changing kinds keep arriving; each later pack pays less score and drops less, so stalling earns nothing.
// The numbers on the field are linked: they arrive as a group of two (three from round 4), a round that lands on one
// lands on all of them, and it goes through only when the operation applies to every one. The next group comes when
// the whole group is zeroed. Groups are built around divisors the numbers share (mgGroup), so the link is a shortcut.
let numQueue = [], numT = 0, packT = 0, packN = 0, lkSeq = 0;      // the queue holds groups: arrays of items
const NUM_FIELD = () => 2 + (roundN > 3);                       // numbers on the field at once: the size of a group
const numLinked = e => e.lk ? foes.filter(o => o.num && !o.dead && o.lk == e.lk) : [e];
// put a group on the field side by side; its members sway together, so the chain between them never tangles
function numGroup(items, y = fieldY(.25 + .3 * random()), drop = 0, bare) {
  const k = items.length, lk = k > 1 ? ++lkSeq : 0, ph = rnd(TAU), made = [];
  items.forEach((it, i) => {
    const e = numMake(it, k > 1 || !numsAlive() ? W * (i + 1) / (k + 1) : rnd(24, W - 24), y + (k == 2 ? (i ? 9 : -5) : 0), bare, k > 1);      // three stand level, so their sums stack above them
    if (lk) { e.lk = lk; e.ph = ph; e.t = 0; e.amp = max(6, W / (k + 1) - 18); }
    if (drop) e.ey = drop;
    made.push(e);
  });
  if (lk) {                                           // a linked group is one task: its members share the count
    const t = skTask('link', items.par || (mgSolve(made.map(e => e.v), mgAboard(), made.map(e => e.mod | 0)) || []).length);
    if (t) t.left = k;
    for (const e of made) e.sk = t;
  }
  if (lk && meta.lk < 3 && scrName == 'play') { meta.lk++; saveMeta(); popup(W / 2, y + 44, T('linkHint'), K.o, 1); }
  return made;
}
const PACK_PAY = n => max(.1, 1 - .25 * n);                      // what the n-th pack pays: 100%, 75%, 50%, 25%, then 10%
let waveTasks = 0;                                     // how many tasks the wave started with (the HUD counts them down)
function spawnNums() {
  if (typeof ddIsCadet == 'function' && ddIsCadet() && typeof bfsSpawnStage == 'function') {
    const st = getDdState(), focus = ddNextFocus(st);
    if (st && st.I < 3.5) {
      for (const f of foes) if (!f.num) f.dead = true;
      formations = [];
    }
    const seed = (roundN * 97 + waveN * 31 + (meta.zeroed | 0) * 13 + 42) >>> 0;
    bfsSpawnStage(focus.stage, seed);
    numT = 1.2; packT = st && st.I < 3.5 ? 999 : 16; packN = 0;
    return;
  }
  // one number fewer from round 2 on: by then each of them has a hull to get through first
  const n = clamp(3 + floor(roundN / 2) + (sector.type == 0 ? 1 : 0) + (chance(.4) ? 1 : 0) - (roundN > 1), 3, 7), ids = mgAboard();
  // The wave's part in the round (skill.js): 0 warm-up, 1 the theme, 2 the mix. A kind is made at its own level,
  // the one the player has earned in it, so the numbers no longer grow with the round but with how they are solved.
  const ph = clamp(waveN - 1, 0, 2), th = rplan.theme;
  const can = k => SK_ON[k](ids) && (k == th ? ph > 0 : skMet(k));
  const lv = (k, i) => max(1, skLvl(k) + SK_WAVE[ph] + i * .35 + (chance(D.elite) ? 2 : 0));
  numQueue = [];
  // Plain numbers and clocks come as a linked group, each next one a little bigger; a linked group clears in fewer
  // rounds than its numbers apart, so it is built a notch larger. Inequalities, rings and fractions fly on their own.
  for (let i = 0, k = NUM_FIELD(); i < n;) {
    const m = min(k, n - i);
    let kind = ph == 1 && can(th) && (!i || chance(SK_SHARE)) ? th
      : can('iq') && chance(.22) ? 'iq' : can('ring') && chance(RING_SHARE) ? 'ring' : can('frac') && chance(MG_FRAC) ? 'frac'
      : can('link') ? 'link' : can('clock') && chance(.3) ? 'clock' : 'num';
    const fr = kind == 'frac' && mgFraction(lv('frac', i), ids);
    if (kind == 'frac' && !fr || kind == 'link' && m < 2) kind = 'num';
    if (kind == 'link') { const g = mgGroup(lv('link', i) * 1.3 + 1, m, ids, can('clock') && chance(.45)); g.items.par = g.par; numQueue.push(g.items); i += m; continue; }
    numQueue.push([kind == 'iq' ? iqMake(lv('iq', i), ids) : kind == 'ring' ? ringItem(ids) : fr ? { f: fr } : kind == 'clock' ? { c: mgClock(lv('clock', i), ids) } : mgNumber(lv('num', i), ids)]);
    i++;
  }
  waveTasks = numQueue.reduce((s, q) => s + q.length, 0);
  // the field fills at once: a group, or as many lone tasks as it holds. The numbers that open a run come without a ship
  for (let on = 0; numQueue.length && (!on || on + numQueue[0].length <= NUM_FIELD());) { const q = numQueue.shift(); on += q.length; numGroup(q); }
  numT = 1.2; packT = 12; packN = 0;
}
const numsAlive = () => { let n = 0; for (const e of foes) if (e.num && !e.eq && !e.dead) n++; return n; };
const numsLeft = () => numQueue.reduce((s, q) => s + q.length, 0) + numsAlive();
function numDirector(dt) {
  if (numQueue.length && (!numsAlive() || numsAlive() + numQueue[0].length <= NUM_FIELD()) && (numT -= dt) <= 0) { numT = 1.2; numGroup(numQueue.shift()); sfx('spawn', .8); }
  if (typeof ddIsCadet == 'function' && ddIsCadet() && getDdState() && getDdState().I < 3.5) return;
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
  if (e.eq && !e.hull) eqStep(e, dt);                            // a loot capsule: an expression around a power-up (late/equation.js)
  if (e.ey > 0) e.ey = max(0, e.ey - dt * 60);
  if (e.nope > 0) e.nope -= dt;
  if (e.ok > 0) e.ok -= dt;
  if (e.chT > 0) e.chT -= dt;
  if (e.midT > 0 && (e.midT -= dt) <= 0) numSettle(e);
  if (e.mod) clockTurn(e, dt);
  if (e.rings) ringStep(e, dt);
  if (typeof hsaStep == 'function') hsaStep(e, dt);
  const h = e.hull, mw = max(e.rings ? e.r + 20 : e.hw, h ? h.mw : 0);      // a ringed number keeps its counts on the field too
  slingPath(e, clamp(e.cx + sin((h && !e.lk && !h.shell ? h.mt : e.t) * .45 * D.espd + e.ph) * e.amp, mw + 2, W - mw - 2),      // a ship flies on its engines (linked ones keep step with each other)
    e.cy + sin(e.t * 1.3 + e.ph) * 6 - e.ey, dt);                                                                              // unless a black hole has it in hand
  if (e.lkT > 0) e.lkT -= dt;
  if (e.iq) iqTick(e, dt);
  if (h) hullStep(e, dt);
  if (e.st >= 7 || (h && h.guns > 0)) return;          // nothing shoots while a hole whirls it; a ship with guns left does its shooting with them
  if (typeof ddAllowNumFire == 'function' && !ddAllowNumFire()) return;
  const fmul = typeof ddNextFocus == 'function' && ddIsCadet() ? max(.35, ddNextFocus().fireMul) : 1;
  if ((e.cd -= dt * fmul) <= 0 && e.ey <= 0) { e.cd = rnd(3, 5.5) / D.fire / (1 + roundN * .04); eshot(e.x, e.y + e.hh, 0, 62 * D.bspd); sfx('ebul'); }
}
// The hand of a clock runs to its new hour the way the operation went: backwards for minus, forwards for plus and
// multiplying, as many laps as the arithmetic took. va and vt count hours without wrapping until it gets there.
function clockTurn(e, dt) {
  if (e.bell > 0) e.bell -= dt;
  if (e.va == e.vt) return;
  const was = e.va, m = e.mod;
  e.va = e.vd < 0 ? max(e.vt, e.va - dt * e.vs) : min(e.vt, e.va + dt * e.vs);
  if (floor(was / m) != floor(e.va / m)) {             // through twelve: the bells ring
    e.bell = .5;
    ringFx(e.x, e.y - 7, 2, 70, .3, K.n, 1);
    for (let i = 0; i < 8; i++) part(e.x + rnd(-8, 8), e.y - 11, rnd(-40, 40), rnd(-60, -15), rnd(.25, .5), '7onm', 1);
    sfx('pick', 2, .5);
  }
  if (e.va == e.vt) e.va = e.vt = (e.vt % m + m) % m;
}
function clockSet(e, v, r, q) {                        // send the hand from hour v to hour r, the way the shot took it
  const m = e.mod, to = q.n < 0 ? v - ((v - r) % m + m) % m : mgRaw(v, q), d = abs(to - v);      // × -1 just swings back to the mirror hour
  e.va = v; e.vt = to; e.vd = to > v ? 1 : -1; e.vs = max(9, d / (.42 + .012 * d));
}
const NUM_T = {
  kill(e) {
    award(EK.num.sc + abs(e.v0) * 4, e.x, e.y);
    maybeDrop(e.x, e.y, EK.num.drop);
    boom(e.x, e.y, 2, EK.num.ramp);
    ringFx(e.x, e.y, 3, 90, .3, K['7'], 1);
    hullShed(e);
  },
  draw(e) { drawNum(e); payDraw(e); },
};
// The bigger the number, the nastier the thing carrying it. Five looks, by the value it holds right now:
// a harmless plate, then horns and eyes, then fangs, then claws and a dark aura, then a spiked horror that
// flickers and drips. Beating a monster down makes it shrink back through the same looks.
const numTier = v => (v = abs(v)) < 10 ? 0 : v < 30 ? 1 : v < 100 ? 2 : v < 300 ? 3 : 4;
function drawNum(e) {
  if (e.hull) hullDraw(e);
  if (e.mod) return drawClock(e);
  if (e.rings) ringDraw(e);
  const hGoal = e.hsa && e.hsa.goal;
  const isBeacon = hGoal == 'fill10' || hGoal == 'track' || hGoal == 'equalize' || hGoal == 'grow' || hGoal == 'fold1', isCore = hGoal == 'core';
  const tr = isBeacon ? 0 : numTier(e.v), jx = e.nope > 0 ? round(sin(e.nope * 70) * 2) : tr > 3 && chance(.08) ? rsign() : 0;
  const x = round(e.x) + jx, y = round(e.y), w = e.hw, h = e.hh, f = floor(e.t * 4) % 2, pul = .5 + .5 * sin(e.t * (3 + tr));
  const hot = e.flash > 0 || e.ok > 0;
  const base = hGoal == 'fill10' ? 'a' : hGoal == 'track' ? 'd' : hGoal == 'equalize' ? (e.v == e.hsa.target ? 'b' : 'o') : hGoal == 'grow' ? 'm' : hGoal == 'fold1' ? 'e' : isCore ? 'f' : ['b', 'o', 'n', 'i', floor(e.t * 10) % 3 ? 'i' : '6'][tr];
  const edge = e.nope > 0 ? K.i : hot ? e.okc : K[base], dark = K[tr > 2 ? '0' : '1'];
  if (tr > 2) { glow(x, y, w + 6 + pul * 4, K[tr > 3 ? '5' : 'h'], .12 + pul * .12); }      // an aura that breathes
  g.fillStyle = edge;
  if (tr > 0 && !isCore) {                               // horns, longer with every look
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
  const fr = numFr(e);
  if (fr) {                                           // numerator, bar, denominator: the part just changed burns in the gun's colour
    const ty = y - h + 2 + 2 * (tr > 0), ink = tr > 2 ? K.o : K.v, lit = e.chT > 0 ? e.chg : 0, on = floor(e.chT * 12) % 2 ? K['7'] : e.okc;
    const k = fr[2];
    if (k) {
      const a = fr[0] / k, b = fr[1] / k, u = FRAC_BEAT - e.midT, ck = e.okc;
      const fw = max(fracW(k, a), fracW(k, b)), kw = textW(k), rw = max(textW(a), textW(b)), x0 = round(x - (kw + 5 + rw) / 2);
      if (u < FRAC_OPEN) {                            // 2·3 over 2·2, the shared factor burning on both lines
        g.fillStyle = edge; g.fillRect(x - ceil(fw / 2) - 1, ty + 8, fw + 2, 1);
        fracLine(k, a, x, ty, ck, ink); fracLine(k, b, x, ty + 10, ck, ink);
      } else {                                        // two fractions side by side: 2/2 · 3/2, and then 1 · 3/2
        const rx = x0 + kw + 5 + rw / 2, one = u >= FRAC_TWO, fade = one ? clamp((FRAC_BEAT - u) / (FRAC_BEAT - FRAC_TWO) * 1.6, 0, 1) : 1;
        text(a, rx, ty, ink, 1); text(b, rx, ty + 10, ink, 1);
        g.fillStyle = edge; g.fillRect(round(rx - rw / 2) - 1, ty + 8, rw + 2, 1);
        g.globalAlpha = fade;
        g.fillStyle = ink; g.fillRect(x0 + kw + 2, ty + 8, 1, 1);
        if (one) { text(1, x0 + kw / 2, ty + 5 + round((1 - fade) * 4), K['7'], 1); glow(x0 + kw / 2, ty + 8, 5, e.okc, .5 * fade); }
        else { text(k, x0, ty, ck); text(k, x0, ty + 10, ck); g.fillStyle = e.okc; g.fillRect(x0 - 1, ty + 8, kw + 2, 1); }
        g.globalAlpha = 1;
      }
    } else {
      const bw = max(textW(fr[0]), textW(fr[1])) + 2;
      text(fr[0], x, ty, lit & 1 ? on : ink, 1);
      g.fillStyle = edge; g.fillRect(x - ceil(bw / 2), ty + 8, bw, 1);
      text(fr[1], x, ty + 10, lit & 2 ? on : ink, 1);
      if (lit & 1) glow(x, ty + 3, 7, e.okc, .5);
      if (lit & 2) glow(x, ty + 13, 7, e.okc, .5);
    }
  } else text(e.v, x, y - 3 + (tr > 0 ? 2 : 0), hot ? K['7'] : tr > 2 ? K.o : K.v, 1);
  if (typeof drawHsaBody == 'function' && (!e.hull || e.hull.open)) drawHsaBody(e);
  if (e.hull && !e.hull.open) return hullSeal(e);
  if (e.nope > 0) {                                   // it did not work: a red cross over the number
    g.fillStyle = K.i;
    for (let i = -4; i <= 4; i++) { g.fillRect(x + i, y + i, 1, 1); g.fillRect(x + i, y - i, 1, 1); }
  }
}

// An alarm clock: twelve pips round the face, the hours it shows lit from twelve round to the hand, the hour itself
// in the middle. Twelve o'clock, the goal, is the gold pip under the bells.
function drawClock(e) {
  const m = e.mod, jx = e.nope > 0 ? round(sin(e.nope * 70) * 2) : e.bell > 0 ? round(sin(e.bell * 90) * 1.5) : 0;
  const x = round(e.x) + jx, y = round(e.y), hot = e.flash > 0 || e.ok > 0, f = floor(e.t * 4) % 2;
  const at = (e.va % m + m) % m, col = e.nope > 0 ? K.i : hot ? e.okc : K.b, run = e.va != e.vt;
  spr('eClock', x, y);
  if (e.nope > 0 || hot) circ(x, y, 10, col);
  if (e.bell > 0) for (const sd of [-1, 1]) { glow(x + sd * 7, y - 11, 4, K.n, .8); g.fillStyle = K['7']; g.fillRect(x + sd * 7 - 1, y - 12, 3, 2); }
  for (let h = 0; h < m; h++) {
    const a = h * TAU / m, hx = x + round(sin(a) * 7), hy = y - round(cos(a) * 7), back = ((e.vd < 0 ? h - at : at - h) % m + m) % m;
    // a hand on the move leaves the hours it has just left burning behind it
    g.fillStyle = h == 0 ? (e.bell > 0 ? K['7'] : K.n) : run && back < 3 ? K[back < 1 ? '7' : back < 2 ? 'o' : 'n'] : h <= at + .01 ? col : K['3'];
    g.fillRect(hx, hy, 1, 1);
    if (h == 0) { g.fillRect(hx, hy - 1, 1, 1); if (e.bell > 0) glow(hx, hy, 3, K.n, .9); }
  }
  // the hand is a bead that rides the rim: on the hour it shows, and round past twelve when a shot carries it there
  const a = at * TAU / m, bx = x + sin(a) * 9.5, by = y - cos(a) * 9.5;
  disc(bx, by, 1, K['7']); glow(bx, by, 3, run ? K.o : col, .9);
  glow(x, y, 9, col, hot ? .45 : .14);
  text(e.v, x + 1, y - 3, hot ? K['7'] : K.v, 1);
  g.fillStyle = K.t; g.fillRect(x - 7 - f, y + 12, 1, 1); g.fillRect(x + 7 + f, y + 12, 1, 1);      // it shuffles on its feet
  if (e.hull && !e.hull.open) return hullSeal(e);
  if (e.nope > 0) {
    g.fillStyle = K.i;
    for (let i = -4; i <= 4; i++) { g.fillRect(x + i, y + i, 1, 1); g.fillRect(x + i, y - i, 1, 1); }
  }
}

// ---- the guns on the ship ----
function mathArm() { mguns = mgArm(); mshots = []; }
function mathPress(i) {
  const s = mguns[i];
  if (smUp()) return smPress(i);
  if (!s || scrName != 'play' || paused || P.dead || pzUp()) return;
  const lockTg = typeof hsaPickLock == 'function' ? hsaPickLock() : null;
  if (s.q.id == 'imp' && typeof bfsTriggerImpulse == 'function') {
    if (bfsTriggerImpulse(lockTg)) s.kick = .18;
    return;
  }
  if (lockTg && typeof hsaDoorState == 'function' && !lockTg.eq && !lockTg.iq) {
    const grp = numLinked(lockTg);
    let blocked = 0;
    for (const o of grp) {
      if (!o.hsa) hsaAttachFoe(o);
      const st = hsaDoorState(o.hsa, s.q, o.mod | 0, o.dn || 1);
      if (st.code > 0) { blocked = st.code; o.hsa.wallFlash = .38; o.hsa.wallKind = st.code; }
      else if (o.rectLock && typeof bfsStepGun == 'function' && !bfsStepGun(o.hsa, s.q, true)) {
        blocked = 2; o.hsa.wallFlash = .38; o.hsa.wallKind = 2;
      }
    }
    if (blocked > 0) { s.doorFlash = .38; sfx('tick', .55, .55); return; }
  }
  const q = mgTake(s);
  if (!q) { sfx('tick', .6, .6); return; }
  if (typeof getDdState == 'function' && getDdState()) getDdState().idleT = 0;
  mshots.push({ q, x: P.x, y: padY() - 8, vx: 0, vy: -330, life: 2.6, t: 0, tg: lockTg });
  P.muz = .07; sfx('shot', 1.6 + MG.indexOf(q) * .08);
}
function mathStep(dt) {
  if (typeof hsaPickLock == 'function') hsaPickLock();
  const spd = P.reload > 0 ? 2.5 : 1;
  mgTick(mguns, dt * spd);
  if (typeof bfsTick == 'function') bfsTick(dt, spd);
  for (const m of mshots) {
    m.t += dt;
    if ((m.life -= dt) <= 0) { m.dead = true; continue; }
    // a light lock-on: the nearest number above the ship within a cone pulls the round towards it (a sealed core
    // inside its armour does not: the round would only be thrown away on the plates)
    if (!m.tg || m.tg.dead) {
      let bd = 1e9; m.tg = null;
      for (const e of foes) { if (!e.num || e.dead || e.y > m.y - 4 || (e.hull && !e.hull.open)) continue; const dx = e.x - m.x, dy = e.y - m.y; if (abs(dx) > -dy * 1.1) continue; const d = dx * dx + dy * dy; if (d < bd) { bd = d; m.tg = e; } }
    }
    if (m.tg) { const dx = m.tg.x - m.x, dy = m.tg.y - m.y, d = hypot(dx, dy) || 1; m.vx += (dx / d * 330 - m.vx) * min(1, dt * 6); m.vy += (dy / d * 330 - m.vy) * min(1, dt * 6); }
    grav(m.x, m.y); m.vx += GX * dt; m.vy += GY * dt;
    m.x += m.vx * dt; m.y += m.vy * dt;
    if (m.x < -6 || m.x > W + 6 || m.y < TOPY - 4 || m.y > H) { m.dead = true; continue; }
    for (const e of foes) {
      if (!e.num || e.dead || e.ey > 0) continue;
      if (e.hull && hullShot(e, m)) { m.dead = true; break; }                       // armour, or a sealed core (hullfoes.js)
      if (e.rings) { if (ringShot(e, m)) { m.dead = true; break; } continue; }      // then the plates of its rings (ringfoes.js)
      if (!hitTest(m.x, m.y, 2, e)) continue;
      m.dead = true;
      numStruck(e, m);
      break;
    }
  }
  prune(mshots);
}
// A round lands. On a linked group it is put to every member at once: if one of them refuses, nobody takes it
// (the ones in the way show the cross and their sum), otherwise all of them change together.
function numStruck(e, m) {
  if (e.iq) return iqStruck(e, m);                    // a band to enter, not a zero to reach (ineq.js)
  if (e.eq) return eqStruck(e, m);                    // a layered shield, not a number (late/equation.js)
  const q = m.q, grp = numLinked(e);
  const bad = grp.filter(o => {
    if (!mgFormula(o.v, q, o.mod, o.dn || 1).ok) return true;
    if (o.hsa && typeof hsaDoorState == 'function' && hsaDoorState(o.hsa, q, o.mod | 0, o.dn || 1).code > 0) return true;
    if (o.hsa && o.rectLock && typeof bfsStepGun == 'function' && !bfsStepGun(o.hsa, q, true)) return true;
    return false;
  });
  if (grp.length > 1) for (const o of grp) { o.lkT = .3; o.lkC = bad.length ? K.i : numBtnCol(q); }
  skShot(e.sk, !bad.length);
  if (bad.length) {                                   // 4 ÷ 3, 2 - 4: nothing happens, and it shows
    for (const o of bad) { o.nope = .5; popup(o.x, o.y - numUp(o), mgFormula(o.v, q, o.mod, o.dn || 1).txt + ' ×', K.i); }
    for (let i = 0; i < 6; i++) part(m.x, m.y, rnd(-60, 60), rnd(20, 70), rnd(.2, .4), '7ihg', 1, 0, 1);
    sfx('bad', 1.5, .6);
  } else {
    const paid = grp.map(o => numTake(o, q));         // the whole group changes first, then whoever reached 0 is paid
    for (const p of paid) if (p) p();
  }
  if (smUp()) smShot();
}
const numUp = e => e.mod ? 21 : e.rings ? e.r + 22 : e.dn ? e.hh + 6 : e.hsa ? e.hh + 18 : 12;      // the words go above the bells, the rings, the bar, the cube frame
function numTake(e, q) {
  const calm = smUp(), up = numUp(e);
  const f = calm ? mgFormula(e.v, q, e.mod, e.dn || 1) : mgHit(e.v0, e.v, q, e.mod, e.dn || 1);      // the smart round pays at the end, not per number
  if (e.hsa && typeof hsaApply == 'function' && !e.mod && !e.dn) hsaApply(e.hsa, q, true);
  popup(e.x, e.y - up, f.txt, numBtnCol(q));
  if (e.mod) clockSet(e, e.v, f.r, q);
  if (e.dn) {
    e.chg = 1; e.chT = .7;
    if (f.mid && f.r) { e.mid = [f.mid[0], f.mid[1], f.mid[0] / f.r]; e.midT = FRAC_BEAT; }      // 6/4 opens up for a beat before it settles to 3/2
    else e.midT = 0;
    e.dn = f.d > 1 ? f.d : 0;
  }
  e.v = f.r; e.flash = .09; e.ok = .25; e.okc = numBtnCol(q); numSize(e);
  if (q.op == '+' && f.r > 0 && f.r % 10 == 0 && (!e.hsa || e.hsa.goal == 'drain0') && typeof bfsWakeRoundTen == 'function') bfsWakeRoundTen(f.r);
  ringFx(e.x, e.y, 3, 50, .2, numBtnCol(q));
  sfx('pick', 1 + .1 * min(6, abs(e.v0) / max(1, abs(e.v))), .6);
  if (e.equalId && typeof bfsFinishEqualGroup == 'function') {
    const eqGrp = foes.filter(o => o.num && !o.dead && o.equalId == e.equalId);
    bfsFinishEqualGroup(eqGrp);
    return;
  }
  const goalDone = e.hsa && !e.mod && !e.dn ? f.r === e.hsa.target : f.r === 0;
  if (!goalDone) return;
  if (!calm && !f.zero) {
    f.coins = max(1, round(sqrt(abs(e.v0) + 10) / 1.4));
    meta.coins += f.coins;
    f.unlocked = mgZeroed(1);
    saveMeta();
  }
  e.hp = 0; e.dead = true;
  const t = e.sk, best = t && (t.left === undefined || --t.left <= 0) && skDone(t) >= 1;      // the shortest way, no mistake: a star
  if (typeof ddRecordTask == 'function' && getDdState()) {
    const usedImp = typeof getBfsState == 'function' && getBfsState().wakeT > 0;
    const hGoal = e.hsa && e.hsa.goal;
    const topic = e.bridgeId ? 'bridge10' : hGoal && hGoal != 'drain0' ? hGoal : 'roundup';
    const ddr = ddRecordTask(getDdState(), { shots: t ? t.ok : 1, par: t ? t.par : 1, bad: t ? t.bad : 0, usedImpulse: usedImp, solveSec: max(1, e.t || 3), topic });
    ddSyncMeta();
    if (ddr.overdriveTriggered) { P.reload = max(P.reload, 6); P.shield = max(P.shield, 1); popup(W / 2, fieldY(.42), '★ OVERDRIVE ★', K.n, 1); sfx('select', 1.5, .8); }
  }
  if (calm) { boom(e.x, e.y, 2, EK.num.ramp); ringFx(e.x, e.y, 3, 90, .3, K['7'], 1); return; }
  NUM_T.kill(e);
  for (const u of (f.unlocked || [])) { popup(W / 2, fieldY(.4), T('newGun') + ' ' + mgLabel(u), K[u.c], 1); sfx('select'); }
  return () => {                                      // what the steps have left of the reward (pay.js)
    const c = payNow(e) + (best && typeof ddIsCadet == 'function' && ddIsCadet() ? 1 : 0);
    meta.coins += c - (f.coins || 0); saveMeta(); payFly(e, c);
    popup(e.x, e.y - up - 10, '+' + c + ' ¤' + (best ? ' ★' : ''), K.o);
  };
}
const smUp = () => scrName == 'smart';                // the smart round (late/smart.js) is on: calm rules
// the chain between linked numbers: beads of light running from one to the next; it flares in the gun's colour when
// a round goes through all of them and in red when one of them refuses
function drawLinks() {
  const seen = {};
  for (const e of foes) {
    if (!e.lk || e.dead || seen[e.lk]) continue;
    seen[e.lk] = 1;
    const grp = numLinked(e).sort((a, b) => a.x - b.x);
    for (let i = 1; i < grp.length; i++) {
      const a = grp[i - 1], b = grp[i], hot = a.lkT > 0, col = hot ? a.lkC : K.o;
      const dx = b.x - a.x, dy = b.y - a.y, d = hypot(dx, dy) || 1, ux = dx / d, uy = dy / d;
      const x0 = a.x + ux * (a.hw + 2), y0 = a.y + uy * (a.hw + 2), len = d - a.hw - b.hw - 4;
      if (len < 2) continue;
      if (hot) { zap(x0, y0, x0 + ux * len, y0 + uy * len, col); continue; }
      const run = (timeNow * 14) % 6;
      for (let p = 0; p < len; p += 2) {
        const lit = ((p - run) % 6 + 6) % 6 < 2, x = round(x0 + ux * p), y = round(y0 + uy * p + sin(p * .35 + timeNow * 3) * 1.2);
        g.fillStyle = lit ? K['7'] : K.n; g.fillRect(x, y, 1, 1);
        if (lit) { gg.fillStyle = col; gg.fillRect(x - 1, y - 1, 3, 3); }
      }
      for (const [o, sx] of [[a, 1], [b, -1]]) { const cx = round(o.x + sx * ux * (o.hw + 1)), cy = round(o.y + sx * uy * (o.hw + 1)); g.fillStyle = K.o; g.fillRect(cx - 1, cy - 1, 2, 3); glow(cx, cy, 3, K.o, .6); }
    }
  }
  if (typeof drawBfsBridges == 'function') drawBfsBridges();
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
// ---- the cross: a joystick made of the operations ----
// Minus runs to the left of the hub and plus to the right, multiplying goes up and dividing down, × -1 sits in the
// centre. Small operands are next to the hub, stronger ones further out, so each arm grows as guns are fitted.
// Cells are finger-sized on the device in hand (~56 CSS px whatever the canvas scale) and touch each other, so
// there is no dead gap to miss into.
// The cross can be dragged anywhere on the field: a press on a cell fires at once, and if the finger then travels
// further than MATH_GRAB it carries the whole cross along (that finger does not steer the ship). The place is
// remembered as the hub's share of the width and its height above the console, so it survives a rotated screen.
const MATH_GRAB = 10;
let mathPos = store.get('cross', null), mathBox = null, mathHub = null, mathGrab = 0;
const mathCell = () => clamp(ceil(56 / SCALE), 16, 28);
// what the cross takes of the left edge (the power-up column goes above it) and of the bottom right corner
// (the HUD is drawn mirrored in a right-to-left language and the cross is not, so its box is mirrored for the HUD)
const mathBoxX = () => RTL ? [W - mathBox.x1, W - mathBox.x0] : [mathBox.x0, mathBox.x1];
const mathColH = by => mathBox && mathBoxX()[0] < 26 && mathBox.y1 > by - 60 ? by - mathBox.y0 + 2 : 0;
const mathBallX = () => mathBox && mathHub && mathBoxX()[1] > W - 14 && mathBox.y1 > mathHub.by - 16 ? mathBoxX()[0] - 6 : W - 6;
function mathDrag(dx, dy) {
  if (!mathHub || scrName != 'play') return;
  mathPos = { x: (mathHub.x + dx) / W, d: mathHub.by - (mathHub.y + dy) }; mathGrab = .25;
}
function mathDrop() { if (mathPos) store.set('cross', mathPos); }
function drawMathHud(by) {
  mathBtns = []; mathBox = mathHub = null;
  if (!mguns.length) return;
  // Right-to-left: the cross stays where the player put it, but its horizontal arms swap, minus to the right
  // and plus to the left, like every other control. Up and down stay. The HUD around it is drawn mirrored; the cross
  // itself is not, so its cells are where the finger finds them.
  const wasMir = MIR;
  mirOff();
  const c = mathCell(), arms = [[], [], [], [], []];
  mguns.forEach((s, i) => { const a = mgArmOf(s.q); arms[a == 4 && arms[4].length ? 1 : a].push([s, i]); });
  for (const a of arms) a.sort((x, y) => abs(x[0].q.n) - abs(y[0].q.n));
  const L = arms[RTL ? 1 : 0].length, R = arms[RTL ? 0 : 1].length, U = arms[2].length, Dn = arms[3].length;
  // where the player left it (until they move it: bottom right, bottom left in a right-to-left language), kept whole on the field between the top strip and the console
  const x0 = 2 + L * c + c / 2, x1 = W - 2 - R * c - c / 2, y0 = TOPY + 12 + U * c + c / 2, y1 = by - 4 - Dn * c - c / 2;
  const cx = round(clamp(mathPos ? mathPos.x * W : RTL ? x0 : x1, x0, max(x0, x1))), cy = round(clamp(mathPos ? by - mathPos.d : y1, y0, max(y0, y1)));
  if (mathPos) mathPos = { x: cx / W, d: by - cy };
  mathHub = { x: cx, y: cy, by };
  mathBox = { x0: cx - c / 2 - L * c, x1: cx + c / 2 + R * c, y0: cy - c / 2 - U * c, y1: cy + c / 2 + Dn * c };
  if (mathGrab > 0) mathGrab -= frameDt;
  g.globalAlpha = mathGrab > 0 ? .6 : .88;
  const sx = RTL ? -1 : 1, dir = [[-sx, 0], [sx, 0], [0, -1], [0, 1]];
  for (let a = 0; a < 4; a++) arms[a].forEach(([s, i], k) => mathCellDraw(s, i, cx + dir[a][0] * (k + 1) * c, cy + dir[a][1] * (k + 1) * c, c));
  if (arms[4].length) mathCellDraw(arms[4][0][0], arms[4][0][1], cx, cy, c, true);
  g.globalAlpha = 1;
  if (wasMir) mirOn();
}
function mathCellDraw(s, i, x, y, c, hub) {
  const q = s.q, x0 = round(x - c / 2), y0 = round(y - c / 2), lab = mgLabel(q);
  if (q.id == 'imp' && typeof bfsInspectField == 'function') {
    const inf = bfsInspectField(), hot = inf.active && bfsImpCd <= 0, col = hot ? K.n : K['4'];
    panel(x0, y0, c - 1, c - 1, hot ? (floor(timeNow * 5) % 2 ? K.o : K.n) : K['3'], K[s.kick > 0 ? '3' : '2']);
    text(inf.glyph, x0 + (c - 1) / 2, y0 + (c - 6) / 2 - 4, col, 1, 2);
    if (bfsImpCd > 0) bar(x0 + 2, y0 + c - 4, c - 5, 2, 1 - bfsImpCd / BFS_IMP_CD, K.o, K['2']);
    else if (hot) { g.fillStyle = K.o; g.fillRect(x0 + 3, y0 + c - 4, c - 7, 1); glow(x, y, c * .55, K.n, .25); }
    mathBtns.push({ x: x0, y: y0, w: c, h: c, i });
    return;
  }
  const cadetBrl = typeof bfsCadetBarrel != 'undefined' && bfsCadetBarrel;
  const woken = typeof bfsWakeT != 'undefined' && bfsWakeT > 0 && bfsWakeId == q.id;
  const empty = cadetBrl ? bfsBarrelCd > 0 : s.ammo <= 0;
  const col = woken && floor(timeNow * 8) % 2 ? K['7'] : numBtnCol(q);
  panel(x0, y0, c - 1, c - 1, empty ? K['4'] : col, K[s.kick > 0 ? '3' : hub ? '2' : '1']);
  if (woken) glowRect(x0, y0, c - 1, c - 1, K.n, .45);
  const sc = textW(lab) * 2 <= c - 1 ? 2 : 1;
  text(lab, x0 + (c - 1) / 2, y0 + (c - 6) / 2 - (sc > 1 ? 7 : 4), empty ? K['4'] : col, 1, sc);
  if (!inp.touch) text(i + 1, x0 + c - 3, y0 + 2, K['4'], 2);
  if (cadetBrl) {
    const fr = bfsBarrelCd > 0 ? 1 - bfsBarrelCd / bfsBarrelMax : 1;
    bar(x0 + 2, y0 + c - 4, c - 5, 2, fr, empty ? K['5'] : col, K['2']);
  } else {
    const pw = max(1, min(3, floor((c - 5) / s.cap) - 1)), ph = c >= 20 ? 3 : 2;
    for (let k = 0; k < s.cap; k++) { g.fillStyle = k < s.ammo ? col : K['3']; g.fillRect(x0 + 2 + k * (pw + 1), y0 + c - ph - 4, pw, ph); }
    if (s.ammo < s.cap) { g.fillStyle = col; g.fillRect(x0 + 2, y0 + c - 3, round((c - 5) * s.rt / q.rl), 1); }
  }
  if (typeof drawHsaCellOverlay == 'function') drawHsaCellOverlay(s, x0, y0, c);
  mathBtns.push({ x: x0, y: y0, w: c, h: c, i });
}
