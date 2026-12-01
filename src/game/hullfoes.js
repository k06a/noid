// ---------- armoured ships: a hull of parts built round a task ----------
// Every maths enemy arrives inside a ship. The ship is a small grid of parts round the core; ordinary fire and the
// ball chew through the parts, and arithmetic only works on the core. Two stages for one enemy: shoot a way in,
// then think.
//   - The core is sealed until one plate that touches it is gone. Sealed, it shows its number behind a riveted frame
//     and math rounds clink off it. Open, it is an ordinary number, but a round still has to fly in through the hole.
//   - A part cut off from the core breaks away and blows, so the joints are worth aiming at.
//   - Linked numbers each get their own, slimmer ship. The link carries a round past armour: open one core, and what
//     lands on it lands on the whole group, sealed members too.
//   - Guns shoot at the ship and engines carry the hull: knock a gun off and that fire stops, knock the engines off
//     and the ship crawls.
//   - A bigger task (rings, an inequality, an equation capsule, the equation boss) is boxed in a shell: plates all
//     round it, the task in plain sight inside. A shell has no hole to aim through; a few plates next to the task
//     gone, and the rest of it bursts off.
// The shape generator (shipGen) grows the left half of the ship cell by cell from the core and mirrors it, so
// whatever comes out reads as a ship. Every ship rolls a few genes from its seed: how far the wings reach and how
// they sweep, how long the nose and the tail are, whether it has forward prongs. Each new cell is the free neighbour
// that fits those genes best, until the budget of parts is spent. The belly under the core is laid first, so no core
// starts open, and it is never more than three plates deep. Then the parts get their jobs: plates that touch the core
// are armour, the lowest outer cells are guns, the rearmost are engines, lone cells at the end of a wing are wing tips.
const HS = 7;                      // one hull cell, in pixels
const HK = {
  A: { s: 'hArm', hp: 5, sc: 15 },                       // armour: the plates round the core
  H: { s: 'hHull', hp: 3, sc: 10 },
  L: { s: 'hWngL', hp: 2, sc: 10 }, R: { s: 'hWngR', hp: 2, sc: 10 },
  G: { s: 'hGun', hp: 3, sc: 30, gun: 1, drop: .06 },
  E: { s: 'hEng', hp: 3, sc: 25, eng: 1 },
};
const HULL_DROP = .02;             // what an ordinary part adds to the drop meter (a station module adds .045)
const hullKey = (x, y) => (y + 32) * 64 + x + 32;

// n: parts to spend; wc x hc: the core's box in cells; maxHalf: how many cells a wing may reach from the core's edge
// wrap: a shell, every cell round the core is laid before the shape grows (a big task is boxed in on all sides)
function shipGen(n, seed, wc = 2, hc = 2, maxHalf = 4, wrap) {
  const R = mulberry(seed), mid = (wc - 1) / 2, my = (hc - 1) / 2, half = floor(mid), cells = new Map();
  const inCore = (x, y) => x >= 0 && x < wc && y >= 0 && y < hc, has = (x, y) => cells.has(hullKey(x, y));
  const depth = n < 10 ? 1 : n < 18 ? 2 : 3, x0 = -maxHalf, y0 = -3, y1 = hc + 2;
  let count = 0;
  const put = (x, y) => { for (const X of x == wc - 1 - x ? [x] : [x, wc - 1 - x]) { cells.set(hullKey(X, y), { x: X, y, k: 'H', adj: false }); count++; } };
  for (let x = 0; x <= half; x++) put(x, hc);                     // the belly: the side the player shoots from starts closed
  if (wrap) {
    for (let x = 0; x <= half; x++) put(x, -1);
    if (maxHalf > 0) for (let y = 0; y < hc; y++) put(-1, y);
    n = max(n, count + wrap);
  }
  const cutX = max(0, mid - 1.5), cutY = max(0, my - 1);          // a wide core counts as a narrow one when the shape grows
  const G = {
    span: .3 + R() * .7, sweep: R() * 2.4 - 1.2, wy: R() * 2 - 1, nose: R(), tail: R(),
    claw: R() < .4 ? 1.5 + R.i(0, max(0, maxHalf - 2)) : 0,
  };
  const fit = (x, y) => {
    const dx = max(0, mid - x - cutX), dy = sign(y - my) * max(0, abs(y - my) - cutY);                              // out from the axis, and forward (towards the player)
    const wing = 2.2 * G.span - abs(dy - G.wy - G.sweep * dx) * 1.3 - dx * (1 - G.span) * .9;
    const spine = 1.6 - dx * 1.6 - (dy > 0 ? dy * (1.3 - G.nose) : -dy * (1.3 - G.tail)) * .8;
    const claw = G.claw && abs(dx - G.claw) < .6 && dy > 0 ? 1.8 - dy * .35 : -9;
    return max(wing, spine, claw) - .04 * (dx * dx + dy * dy) + R() * .5;
  };
  while (count < n) {
    let best = null, bs = -1e9;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= half; x++) {
      if (inCore(x, y) || has(x, y) || (x >= 0 && y >= hc + depth)) continue;
      if (![[1, 0], [-1, 0], [0, 1], [0, -1]].some(([i, j]) => has(x + i, y + j) || inCore(x + i, y + j))) continue;
      const s = fit(x, y);
      if (s > bs) { bs = s; best = [x, y]; }
    }
    if (!best) break;
    put(best[0], best[1]);
  }
  // jobs
  const list = [...cells.values()], at = (x, y) => cells.get(hullKey(x, y)), left = list.filter(c => c.x < mid);
  for (const c of list) if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([i, j]) => inCore(c.x + i, c.y + j))) { c.adj = true; c.k = 'A'; }
  const both = (c, k) => { c.k = k; const m = at(wc - 1 - c.x, c.y); m.k = k == 'L' ? 'R' : k; };
  const guns = left.filter(c => c.x < 0 && !has(c.x, c.y + 1)).sort((a, b) => b.y - a.y || a.x - b.x);
  for (const c of guns.slice(0, n >= 16 ? 2 : n >= 6 ? 1 : 0)) both(c, 'G');
  const engs = list.filter(c => c.x <= mid && c.k != 'G' && c.y <= my && !has(c.x, c.y - 1) && !inCore(c.x, c.y - 1)).sort((a, b) => a.y - b.y || b.x - a.x);
  for (const c of engs.slice(0, n >= 18 ? 2 : n >= 8 ? 1 : 0)) both(c, 'E');
  for (const c of left) if (c.k == 'H' && !has(c.x - 1, c.y) && !has(c.x, c.y - 1) && !has(c.x, c.y + 1) && has(c.x + 1, c.y)) both(c, 'L');
  return { cells: list, wc, hc, seed };
}
// the plan as text, one row per line: # core, then the part letters (for tests and for looking at shapes)
function shipText(s) {
  const xs = s.cells.map(c => c.x), ys = s.cells.map(c => c.y), x0 = min(0, ...xs), x1 = max(s.wc - 1, ...xs), y0 = min(0, ...ys), y1 = max(s.hc - 1, ...ys), rows = [];
  for (let y = y0; y <= y1; y++) {
    let r = '';
    for (let x = x0; x <= x1; x++) { const c = s.cells.find(c => c.x == x && c.y == y); r += c ? c.k : x >= 0 && x < s.wc && y >= 0 && y < s.hc ? '#' : '.'; }
    rows.push(r);
  }
  return rows;
}

// how tough a part is: it grows with the round and with the sector's armour modifier
const hullHp = k => ceil(k.hp * (1 + (roundN - 1) * .12) + (D ? D.php : 0) * .5);
// parts a ship gets: a scout of four or so in round 1, a layered hull later; phones get a little less
const hullBudget = () => clamp(round(4 + (roundN - 1) * 1.8 + (waveN - 1) + rnd(-1, 2)), 3, W < 200 ? 18 : 26);
// every number arrives in a ship, except the first ones of a run's first wave: those teach the arithmetic alone
const hullWanted = () => scrName == 'play';             // not in the 3D cockpit and not in the smart round

const HULL_T = {
  kill(p, src) {
    const k = p.K, h = p.st;
    award(p.loose ? k.sc / 2 : k.sc, p.x, p.y);
    maybeDrop(p.x, p.y, k.drop || HULL_DROP);
    boom(p.x, p.y, 1, k.eng ? '7onmlk' : 'vutsmk', true);
    debris(p.x, p.y, 3);
    sfx('brk', .9 + min(combo, 24) * .03);
    if (p.loose || !h.own) return;
    h.map.delete(hullKey(p.cx, p.cy));
    if (k.gun) h.guns--;
    if (k.eng) h.engs--;
    if (p.adj && !h.open && ++h.gone >= h.need) hullOpen(h);
    if (h.own) h.check(p);
  },
  hurt(p) { sfx('hit', .9 + min(combo, 24) * .03); },
  // attached parts are drawn by their core, under its plate. A core that went without being zeroed (a debug hook,
  // a cleared field) must not leave unseen plates behind for bullets to hit: they go with it
  draw(p) { if (p.loose) drawHullPart(p); else if (!p.st.own || p.st.own.dead) p.dead = true; },
};

// box: a shell round a task bigger than a number: { hw, hh, oy } is what it must clear (oy: its centre below e.y).
// A shell has no hole to aim through: when enough of its plates are gone (need) the rest of it bursts off, and the
// rings, the band or the brackets inside are played as they always were
function mkHull(e, n = hullBudget(), seed = rndi(1, 1e9), tight, box) {
  const bw = box ? box.hw : e.hw, bh = box ? box.hh : e.hh, oy = box ? box.oy || 0 : 0;
  const wc = clamp(ceil((2 * bw - 1) / HS), 2, box ? 26 : 4), hc = clamp(ceil((2 * bh - 1) / HS), 2, box ? 12 : 3);
  const reach = box ? clamp(floor((W / 2 - 4 - wc * HS / 2) / HS), 0, 2) : tight ? 2 : clamp(floor(W * .19 / HS - wc / 2), 2, 6);
  const plan = shipGen(n, seed, wc, hc, reach, box ? max(2, round(n / 3)) : 0), mid = (wc - 1) / 2, my = (hc - 1) / 2;
  const h = e.hull = {
    own: e, wc, hc, mid, my, seed, bw, bh, oy, shell: !!box, need: box ? 2 + (roundN > 2) + (roundN > 5) : 1, gone: 0, parts: [], map: new Map(), open: false, guns: 0, engs: 0, eng0: 0, mt: e.t, say: 0, mw: 0, up: 0, dn: 0, total: 0,
    partAt(wx, wy) { return this.map.get(hullKey(round((wx - e.x) / HS + mid), round((wy - e.y - oy) / HS + my))) || null; },
    // flood from the plates that touch the core; whatever is not reached breaks away
    check(from) {
      const seen = new Set(), q = [];
      for (const p of this.parts) if (!p.dead && p.adj) { seen.add(p); q.push(p); }
      while (q.length) {
        const p = q.pop();
        for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const o = this.map.get(hullKey(p.cx + i, p.cy + j)); if (o && !seen.has(o)) { seen.add(o); q.push(o); } }
      }
      let cut = 0;
      for (const p of this.parts) if (!p.dead && !seen.has(p)) { cut++; hullLoose(this, p, from || e, .25); }
      this.parts = this.parts.filter(p => !p.dead && !p.loose);
      if (cut > 1) { popup(e.x, e.y - this.up - 6, T('collapse') + ' ×' + cut, K.m); award(cut * 20, e.x, e.y, false); sfx('collapse', 1.3, .6); }
    },
  };
  for (const c of plan.cells) {
    const k = HK[c.k], hp = hullHp(k);
    const p = {
      st: h, kind: c.k, K: k, T: HULL_T, cx: c.x, cy: c.y, cw: 1, ch: 1, adj: c.adj, x: e.x, y: -400, hw: HS / 2, hh: HS / 2,
      hp, max: hp, flash: 0, loose: false, dead: false, cd: rnd(2, 5), spr: k.s,
    };
    h.parts.push(p); h.map.set(hullKey(c.x, c.y), p); solids.push(p);
    if (k.gun) h.guns++;
    if (k.eng) h.engs++;
    h.mw = max(h.mw, abs(c.x - mid) * HS + HS / 2); h.up = max(h.up, (my - c.y) * HS + HS / 2 - oy); h.dn = max(h.dn, (c.y - my) * HS + HS / 2 + oy);
  }
  h.eng0 = h.engs; h.total = h.parts.length;
  if (e.cy != null) e.cy = max(e.cy, TOPY + 12 + h.up);     // the whole ship stays on the field (a boss flies itself)
  if (e.amp != null) e.amp = min(e.amp, max(box ? 0 : 8, W / 2 - h.mw - 6));
  hullStep(e, 0);
  if ((meta.hullSeen | 0) < 3 && scrName == 'play') { meta.hullSeen = (meta.hullSeen | 0) + 1; saveMeta(); popup(W / 2, fieldY(.12), T('hullHint'), K.n, 1); }
  return h;
}
function hullLoose(h, p, from, lt) {
  h.map.delete(hullKey(p.cx, p.cy));
  if (p.K.gun) h.guns--;
  if (p.K.eng) h.engs--;
  p.loose = true;
  const dx = p.x - from.x, dy = p.y - from.y, d = hypot(dx, dy) || 1;
  p.vx = dx / d * rnd(10, 30) + rnd(-6, 6); p.vy = dy / d * rnd(10, 26) + rnd(-6, 8);
  p.lt = lt + d * .012 + rnd(.4);
  looseParts.push(p);
}
// the core is gone (or the wave is): what is left of the ship flies apart
function hullShed(e) {
  const h = e.hull;
  if (!h) return;
  for (const p of h.parts) if (!p.dead) hullLoose(h, p, e, .1);
  h.parts = []; h.own = null; e.hull = null;
}
// the 3D cockpit flies among plain numbers: hulls are taken off without a sound when it starts
function hullStripAll() {
  for (const e of foes) if (e.hull) { for (const p of e.hull.parts) p.dead = true; e.hull.own = null; e.hull = null; }
}
function hullOpen(h) {
  const e = h.own;
  h.open = true;
  e.ok = .45; e.okc = K.n;
  ringFx(e.x, e.y, 4, 80, .3, K.n, 1); ringFx(e.x, e.y, 2, 40, .25, K['7']);
  for (let i = 0; i < 10; i++) part(e.x + rnd(-e.hw, e.hw), e.y + rnd(-e.hh, e.hh), rnd(-50, 50), rnd(-50, 50), rnd(.25, .5), '7onut', 1);
  popup(e.x, e.y - h.up - 8, T('coreOpen'), K.n);
  sfx('select', 1.4, .6);
  if (h.shell) { sfx('collapse', 1.2, .6); hullShed(e); }
}
// how fast the ship flies: its engines carry it, and without them it crawls
const hullSpeed = h => !h.eng0 ? 1 : min(1.35, .45 + .3 * h.engs);
function hullStep(e, dt) {
  const h = e.hull;
  h.mt += dt * hullSpeed(h);
  if (h.say > 0) h.say -= dt;
  const live = e.ey <= 0 && dt > 0 && e.st < 7;
  for (const p of h.parts) {
    p.x = e.x + (p.cx - h.mid) * HS; p.y = e.y + h.oy + (p.cy - h.my) * HS;
    if (p.flash > 0) p.flash -= dt;
    if (live && p.K.gun && (p.cd -= dt) <= 0) { p.cd = rnd(3.4, 6) / D.fire / (1 + roundN * .04); aimShot(p.x, p.y + 4, 66, .07); }
  }
}
// a math round near an armoured ship: true when the round is spent on a plate or on the shutters of a sealed core
function hullShot(e, m) {
  const h = e.hull;
  if (abs(m.x - e.x) > h.mw + 3 || m.y - e.y > h.dn + 3 || e.y - m.y > h.up + 3) return false;
  let hit = null;
  for (const p of h.parts) if (!p.dead && hitTest(m.x, m.y, 2, p)) { hit = p; break; }
  if (hit) hit.flash = .06;
  else if (!h.open && abs(m.x - e.x) < h.bw + 2 && abs(m.y - e.y - h.oy) < h.bh + 2) e.nope = .3;
  else return false;
  for (let i = 0; i < 5; i++) part(m.x, m.y, rnd(-50, 50), rnd(10, 60), rnd(.15, .35), '7uts', 1, 0, 1);
  if (h.say <= 0) { h.say = 1.2; popup(e.x, e.y - h.up - 8, T('armour'), K.u); }
  sfx('wall', 1.5, .5);
  return true;
}
function drawHullPart(p) {
  if (p.loose && floor(timeNow * 20) % 3 == 0) return;
  const k = p.K, f = k.eng ? floor(timeNow * 10) % 2 : 0;
  if (p.flash > 0) { sprW(p.spr, p.x, p.y, f); return; }
  spr(p.spr, p.x, p.y, f);
  const fr = p.hp / p.max, x = round(p.x - HS / 2), y = round(p.y - HS / 2);
  if (fr <= .67) { g.fillStyle = K['3']; g.fillRect(x + 2, y + 1, 1, 2); g.fillRect(x + 3, y + 3, 1, 1); if (fr <= .34) { g.fillRect(x + 4, y + 4, 1, 2); g.fillRect(x + 1, y + 4, 2, 1); g.fillRect(x + 5, y + 2, 1, 1); } }
  if (k.gun && p.cd < .45 && !p.loose) { g.fillStyle = K['7']; g.fillRect(x + 3, y + 6, 1, 1); glow(p.x, p.y + 3, 3, K.i, .8); }
  if (k.eng && !p.loose) glow(p.x, p.y - 3, 3, K.m, .5);
}
function hullDraw(e) { for (const p of e.hull.parts) if (!p.dead) drawHullPart(p); }
// shutters over a sealed core: the number stays bright behind them, so the sum can be planned while the guns work
function hullSeal(e) {
  const x = round(e.x), y = round(e.y), w = e.hw, h = e.hh, c = K[e.nope > 0 ? 'i' : 't'];
  g.fillStyle = c;
  g.fillRect(x - w + 1, y - h, 2 * w - 2, 1); g.fillRect(x - w + 1, y + h - 1, 2 * w - 2, 1);      // the frame goes grey
  g.fillRect(x - w, y - h + 1, 1, 2 * h - 2); g.fillRect(x + w - 1, y - h + 1, 1, 2 * h - 2);
  for (const i of [-1, 1]) for (const j of [-1, 1]) g.fillRect(x + i * (w - 2) - (i > 0), y + j * (h - 2) - (j > 0), 1, 1);      // and is riveted shut
}
