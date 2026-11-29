// ---------- things that orbit: Dyson sphere shells, asteroid belts ----------
const PANEL_T = {
  kill(p) {
    const o = p.orb;
    award(o.rock ? 40 : 30, p.x, p.y);
    maybeDrop(p.x, p.y, o.rock ? .07 : .05);
    if (o.rock) { boom(p.x, p.y, p.r > 4 ? 1.6 : 1, 'utss32', true); debris(p.x, p.y, 5, 'utss3'); }
    else boom(p.x, p.y, 1.1, p.spr == 'panelA' ? '7onmlk' : p.spr == 'panelP' ? '7jihg' : '7fba98', true);
    sfx('brk', .9 + min(combo, 24) * .03);
    o.alive--;
    if (!o.alive && !o.rock && o.total > 4) { popup(o.c.x, o.c.y - o.R - 4, T('ringDown'), K.b, 1); award(250, o.c.x, o.c.y, false); ringFx(o.c.x, o.c.y, o.R, 40, .4, K.b, 1); }
    if (o.grp) dysonCheck(o.grp);
  },
  hurt() { sfx('hit', 1.2); },
  draw(p) {
    if (p.flash > 0) sprW(p.spr, p.x, p.y); else spr(p.spr, p.x, p.y, p.orb.rock ? 0 : floor(timeNow * 2 + p.ia * 3) % 2);
  },
};
// c: centre (a body, or anything with x/y). o: {rock, grp, hp, spr, gaps, flat, req}
function mkOrbit(c, R, n, w, o = {}) {
  const ob = { c, R, w, a: rnd(TAU), items: [], total: 0, alive: 0, rock: !!o.rock, grp: o.grp || null, flat: o.flat || 1, dead: false };
  const gap = new Set();
  for (let k = 0; k < (o.gaps || 0); k++) { const s = rndi(0, n - 1), l = rndi(2, 3); for (let i = 0; i < l; i++) gap.add((s + i) % n); }
  for (let i = 0; i < n; i++) {
    if (gap.has(i)) continue;
    const big = o.rock && chance(.35);
    const hp = o.rock ? (big ? 3 : 2) : (o.hp || 1);
    const p = {
      orb: ob, ia: i * TAU / n, x: c.x, y: c.y - 400, r: o.rock ? (big ? 5 : 3.3) : 4.3, hp, max: hp, flash: 0, T: PANEL_T,
      spr: o.rock ? (big ? 'rockM' : 'rockS') : o.spr || 'panel', req: !o.rock && o.req !== false, dr: o.rock ? rnd(-3, 3) : 0, dead: false, ghost: false,
    };
    ob.items.push(p); solids.push(p);
  }
  ob.total = ob.alive = ob.items.length;
  if (c.body) c.ext = max(c.ext, R + 6);              // the system must stay on screen as a whole
  orbits.push(ob);
  return ob;
}
function orbitStep(ob, dt) {
  ob.a += ob.w * dt * D.smove;
  const c = ob.c, gone = c.dead || c.leaving;
  let n = 0;
  for (const p of ob.items) {
    if (p.dead) continue;
    n++;
    const a = ob.a + p.ia, R = ob.R + p.dr;
    p.x = c.x + cos(a) * R; p.y = c.y + sin(a) * R * ob.flat;
    if (p.flash > 0) p.flash -= dt;
    if (gone) { p.ghost = true; p.req = false; if (c.dead) p.dead = true; }
  }
  if (!n) ob.dead = true;
}
function orbitsUnder() {
  for (const ob of orbits) if (!ob.rock && ob.alive) dots(ob.c.x, ob.c.y, ob.R, K['3'], floor(ob.R * 1.1), ob.a);
}

// a Dyson sphere: a star wrapped in counter-rotating shells of collector panels
function mkDyson(x, y, nRings, o = {}) {
  const star = mkBody('star', x, y, o.r || 8, { sub: o.sub === undefined ? rndi(0, 3) : o.sub, ey: o.ey, free: o.free });
  const grp = { star, orbits: [], total: 0, collapsed: false };
  const sprs = ['panelA', 'panel', 'panelP'];
  for (let i = 0; i < nRings; i++) {
    const R = (o.r || 8) + 13 + i * 12;
    const ob = mkOrbit(star, R, floor(TAU * R / 10.2), (i % 2 ? -1 : 1) * (.55 - i * .1), { grp, spr: sprs[i % 3], gaps: 1 + (i > 0), hp: 1 + (i == 0 ? 1 : 0) + ceil(D.php / 2) });
    grp.orbits.push(ob); grp.total += ob.total;
  }
  star.dyson = grp;
  return grp;
}
// once only scraps of the shell are left, the whole sphere destabilises
function dysonCheck(grp) {
  if (grp.collapsed) return;
  let alive = 0;
  for (const ob of grp.orbits) alive += ob.alive;
  if (alive > max(3, grp.total * .14)) return;
  grp.collapsed = true;
  const s = grp.star;
  if (alive) { popup(s.x, s.y - 30, T('collapse'), K.m, 1); sfx('collapse'); shock(s.x, s.y, .8, 150); flash(.25, [1, .9, .6]); }
  for (const ob of grp.orbits) for (const p of ob.items) if (!p.dead) later(rnd(.15, 1.1), () => damage(p, 99, null));
  award(500, s.x, s.y, false);
}
