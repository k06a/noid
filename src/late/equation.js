// ---------- 5: THE EQUATION — an expression wrapped around a prize ----------
// The variable is a real thing: a heart (a spare life) or a power-up, sealed inside 2(3(♥+4)+2). Every operation
// around it is a shell of the shield, and only the outermost one can be touched, with the gun that undoes it:
//   a tail  +5   comes off with the minus guns, in pieces if you like (-4, then -1);
//   a tail  -3   comes off with the plus guns, or, without one that fits, the long way round: × -1 turns it
//                into -(♥)+3, the minus guns take the +3, × -1 again flips the sign back;
//   a factor ×6  comes off with the dividers, in pieces too (÷2, then ÷3);
//   a minus sign comes off with × -1.
// The rules are the ones number enemies obey: a tail never jumps across zero, a division has to be exact. And as
// with them, a gun can also make things worse: × -1 and ×2 always apply, +1 on a +5 tail makes it +6. That is
// algebra. So the player solves the equation backwards, from the outside in, without being told that is what it is.
// Ordinary weapons do nothing to the shield; they are for the escorts. The model below draws nothing.

// layers, innermost first: ['+', n] (n any integer but 0), ['*', m] (m >= 2), ['~'] (a minus sign)
function eqNorm(L) {
  for (let i = 1; i < L.length;) {
    const a = L[i - 1], b = L[i];
    if (a[0] != b[0]) { i++; continue; }
    if (a[0] == '~') L.splice(i - 1, 2);                                   // -(-(…)) is (…)
    else if (a[0] == '*') { a[1] *= b[1]; L.splice(i, 1); }
    else { a[1] += b[1]; L.splice(i, 1); if (!a[1]) L.splice(i - 1, 1); }
    i = max(1, i - 1);
  }
  return L;
}
// one round on the outermost layer: true when it applies (and, unless dry, has been applied)
const EQ_TAIL = 99, EQ_DEEP = 9;
function eqShot(L, q, dry) {
  const t = L[L.length - 1];
  if (!t) return false;
  if (q.op == '×') {
    if (q.n < 0) {
      if (dry) return true;
      if (t[0] == '~') L.pop();
      else if (t[0] == '*') L.push(['~']);
      else { L.pop(); L.push(['~'], ['+', -t[1]]); }
    } else {                                           // a factor more: always true, never a help
      if (t[0] == '*' ? t[1] * q.n > EQ_TAIL : L.length >= EQ_DEEP) return false;
      if (dry) return true;
      L.push(['*', q.n]);
    }
    eqNorm(L);
    return true;
  }
  if (q.op == '÷') { if (t[0] != '*' || t[1] % q.n) return false; if (!dry && (t[1] /= q.n) == 1) L.pop(); return true; }
  if (t[0] != '+') return false;
  const r = mgApply(t[1], q);                          // a tail is a number: same rules, never across zero
  if (r === null || abs(r) > EQ_TAIL) return false;
  if (!dry) { if (r) t[1] = r; else L.pop(); }
  return true;
}
// how good a gun is against the outermost layer: what is left of that layer afterwards (smaller is better), or
// null when the gun would not help. The 3D cockpit picks its round with this: it never grows a layer, and it only
// flips a sign that is in the way (a minus sign, or a tail that none of the guns on board can shrink directly).
function eqRank(L, q, guns) {
  const t = L[L.length - 1];
  if (!t) return null;
  if (q.op == '×') {
    if (q.n > 0) return null;
    if (t[0] == '~') return 0;
    return t[0] == '+' && !(guns || []).some(s => s.q.op != '×' && eqRank(L, s.q) !== null) ? abs(t[1]) : null;
  }
  if (!eqShot(L, q, true)) return null;
  if (q.op == '÷') return t[1] / q.n;
  const r = abs(mgApply(t[1], q));
  return r < abs(t[1]) ? r : null;
}
// fewest rounds, roughly, to strip everything with these guns (the boss bar shows it)
function eqCost(L, ids) {
  const qs = ids.map(mgDef), of = op => qs.filter(q => q.op == op && q.n > 0).map(q => q.n).sort((a, b) => b - a), subs = of('-'), adds = of('+'), divs = of('÷');
  const coins = (v, c) => { let n = 0; for (const s of c) { n += floor(v / s); v %= s; } return v ? 1e9 : n; };
  let n = 0;
  for (const l of L) {
    if (l[0] == '~') n++;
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
  if (prev != '~' && flip) c.push('~', '~');
  if (!c.length) return null;
  const k = pick(c);
  if (k == '+') {
    const neg = adds.length ? chance(.45) : flip && chance(.3), from = neg && adds.length ? adds : subs;
    let n = pick(from); if (chance(.4)) n += pick(from);
    return ['+', neg ? -min(n, 12) : min(n, 12)];
  }
  if (k == '*') { let m = pick(divs); if (i > 1 && chance(.3)) { const d = pick(divs); if (m * d <= 12) m *= d; } return ['*', m]; }
  return ['~'];
}
// a whole expression, depth layers deep: tails and factors alternate, so it nests; minus signs only for a
// player who carries × -1. Whatever comes out can be taken apart with the guns in ids.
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
    else {
      const pre = l[0] == '*' ? '' + l[1] : '-';
      s = sum || (l[0] == '*' && !bare) ? [[pre + '(', i], ...s, [')', i]] : [[pre, i], ...s];
      sum = false;
    }
    bare = false;
  });
  return s;
}
const eqStr = q => eqSegs(q.L, q.atom).map(s => s[0]).join('');
const eqTag = l => l[0] == '+' ? (l[1] > 0 ? '+' : '-') + abs(l[1]) : l[0] == '*' ? '×' + l[1] : '×-1';
// which arm of the gun cross a layer wants: 0 minus, 1 plus, 3 dividers, 4 the sign flip in the centre (as mgArmOf).
// The shells are coloured by it.
const eqKind = l => l[0] == '*' ? 3 : l[0] == '~' ? 4 : l[1] < 0 ? 1 : 0;
const EQ_COL = ['r', 'n', '', 'e', 'j'], EQ_DIM = ['p', 'k', '', 'c', 'g'];

// ---- the view on the 2D field ----
EK.eq = { s: 'eGrunt', hp: 1, sc: 0, hw: 10, hh: 9, drop: 0, ramp: '7onba9', free: 1 };
const eqHW = n => 10 + 4 * n, eqHH = n => 9 + 4 * n;
function eqIcon(id, x, y) {
  if (id == 'life') { text('♥', x + .5, y - 3, K[floor(timeNow * 3) % 2 ? 'i' : 'j'], 1); glow(x, y, 6, K.i, .7); return; }
  const u = DROPS[id];
  if (u.c == 'g') { panel(x - 8, y - 6, 17, 12, K[GUN_COL[u.k]], K['1']); text(GUN_SIGN[u.k] + u.n, x + .5, y - 4, K[GUN_COL[u.k]], 1); return; }
  spr(u.c == 'w' ? 'chipW' : 'chipU', x, y, floor(timeNow * 5) % 2); spr('i_' + id, x, y);
}
function drawEq(e) {
  const q = e.eq, L = q.L, n = L.length, jx = e.nope > 0 ? round(sin(e.nope * 70) * 2) : 0;
  const x = round(e.x) + jx, y = round(e.y), pul = .5 + .5 * sin(e.t * 5), top = n - 1;
  // the shells, outermost first: the one that can be hit burns, the rest wait in the dark
  for (let i = top; i >= 0; i--) {
    const w = eqHW(i + 1), h = eqHH(i + 1), k = eqKind(L[i]), out = i == top;
    const c = out ? (e.nope > 0 ? K.i : e.ok > 0 ? K['7'] : K[EQ_COL[k]]) : K[EQ_DIM[k]];
    if (out) { g.globalAlpha = .82; g.fillStyle = K['0']; g.fillRect(x - w + 1, y - h + 1, 2 * w - 2, 2 * h - 2); g.globalAlpha = 1; }
    g.fillStyle = c;
    g.fillRect(x - w + 2, y - h, 2 * w - 4, 1); g.fillRect(x - w + 2, y + h - 1, 2 * w - 4, 1);
    g.fillRect(x - w, y - h + 2, 1, 2 * h - 4); g.fillRect(x + w - 1, y - h + 2, 1, 2 * h - 4);
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) g.fillRect(x + sx * (w - 1) - (sx > 0), y + sy * (h - 1) - (sy > 0), 1, 1);
    if (out) {
      g.fillRect(x - w + 3, y - h + 1, 2 * w - 6, 1); g.fillRect(x - w + 3, y + h - 2, 2 * w - 6, 1);
      g.fillRect(x - w + 1, y - h + 3, 1, 2 * h - 6); g.fillRect(x + w - 2, y - h + 3, 1, 2 * h - 6);
      glowRect(x - w, y - h, 2 * w, 2 * h, c, .25 + pul * .3 + (q.warn > 0 ? .4 : 0));
    }
  }
  // the cell in the middle, and the variable alive inside it
  panel(x - 10, y - 9, 20, 18, K[n ? 't' : '7'], K['1']);
  eqIcon(q.prize, x, y + round(sin(e.t * 2.4) * 1.5));
  if (!n) return;
  const w = eqHW(n), h = eqHH(n), k = eqKind(L[top]), col = e.nope > 0 ? K.i : K[EQ_COL[k]];
  // the tag of the outermost layer, big: this is what has to be undone now
  const tag = eqTag(L[top]), tw = textW(tag) * 2 + 7, ty = y + h + 2;
  panel(x - ceil(tw / 2), ty, tw, 19, e.ok > 0 ? K['7'] : col, K['1']);
  text(tag, x + .5, ty + 3, e.ok > 0 ? K['7'] : col, 1, 2);
  g.fillStyle = col; g.fillRect(x - 1, ty - 2, 2, 2);
  if (e.nope > 0) { g.fillStyle = K.i; for (let i = -6; i <= 6; i++) { g.fillRect(x + i, ty + 9 + i, 2, 1); g.fillRect(x + i, ty + 9 - i, 2, 1); } }
  // the whole expression above: the outermost layer in its colour, everything inside it dimmed
  const segs = eqSegs(L, q.atom), tw1 = textW(segs.map(s => s[0]).join('')), sc = tw1 * 2 <= W - 10 ? 2 : 1, tot = tw1 * sc;
  let tx = clamp(x - round(tot / 2), 4, W - 4 - tot);
  const ly = y - h - 5 - 7 * sc;
  g.globalAlpha = .8; g.fillStyle = K['0']; g.fillRect(tx - 3, ly - 2, tot + 6, 7 * sc + 4); g.globalAlpha = 1;
  for (const [t, i] of segs) {
    text(t, tx, ly, i < 0 ? K[q.prize == 'life' ? 'i' : 'n'] : i == top ? col : K.u, 0, sc);
    tx += (textW(t) + 1) * sc;
  }
}
const EQ_T = { kill() { }, draw: drawEq };

// pieces of a shell fly off along its outline
function eqBurst(e, n, k) {
  const w = eqHW(n), h = eqHH(n), ramp = '7' + EQ_COL[k] + EQ_DIM[k];
  for (let i = 0; i < 26; i++) {
    const a = rnd(TAU), cx = cos(a), sy = sin(a), m = min(w / (abs(cx) + .01), h / (abs(sy) + .01));
    part(e.x + cx * m, e.y + sy * m, cx * rnd(30, 90), sy * rnd(30, 90) - 10, rnd(.3, .7), ramp, chance(.4) ? 2 : 1, 60, 1);
  }
  ringFx(e.x, e.y, w, 70, .3, K[EQ_COL[k]], 1);
}
// a math round lands on the shield (called from numStruck, in 2D and from the 3D cockpit alike)
function eqStruck(e, m) {
  const q = e.eq, L = q.L, g0 = m.q, c = numBtnCol(g0), b = q.boss;
  if (!L.length || b.intro) return;
  const n0 = L.length, t0 = L[n0 - 1], k0 = eqKind(t0), v0 = t0[1];
  if (!eqShot(L, g0)) {                               // the wrong gun for this layer: nothing happens, and it shows
    e.nope = .5;
    popup(e.x, e.y + eqHH(n0) + 26, eqTag(t0) + ' ' + mgLabel(g0) + ' ×', K.i);
    for (let i = 0; i < 6; i++) part(m.x, m.y, rnd(-60, 60), rnd(20, 70), rnd(.2, .4), '7ihg', 1, 0, 1);
    sfx('bad', 1.5, .6);
    b.miss();
    return;
  }
  const n1 = L.length, py = e.y + eqHH(n0) + 26;
  e.flash = .09; e.ok = .25;
  const lab = l => l[0] == '+' ? (l[1] > 0 ? '+' : '') + l[1] : eqTag(l);
  if (g0.op == '×') popup(e.x, py, mgLabel(g0), c);
  else popup(e.x, py, lab([t0[0], v0]) + ' ' + g0.op + ' ' + g0.n + ' = ' + (L[n0 - 1] === t0 ? lab(t0) : g0.op == '÷' ? '1' : '0'), c);
  if (n1 < n0) { eqBurst(e, n0, k0); sfx('clear', 1.3 + .08 * (q.depth - n1), .7); shake(1.5); }
  else if (n1 > n0) { ringFx(e.x, e.y, eqHW(n1) + 14, -60, .25, K.j, 1); sfx('zap'); }
  else { ringFx(e.x, e.y, 3, 50, .2, c); sfx('pick', 1.2, .6); }
  if (!n1) b.free();
}

function bossEquation() {
  const ids = mguns.length ? mguns.map(s => s.q.id) : mgLoadout();
  const depth = clamp(1 + roundN + (sector && sector.lvl > 5 ? 1 : 0), 2, 7), L = eqMake(depth, ids);
  // what x is: a heart while lives are short (and now and then anyway), else a power-up. It is the whole reward.
  const prize = P.perk.revive < 2 || (P.perk.revive < 5 && chance(.3)) ? 'life' : pickDrop();
  const e = mkFoe('eq', W / 2, -80);
  e.elite = false; e.sh = 0; e.T = EQ_T; e.num = true; e.v = e.v0 = 0; e.nope = 0; e.ok = 0; e.ey = 1;
  const hp = max(1, eqCost(L, ids));
  const b = { id: 5, name: T('bs5'), hp, max: hp, t: 0, x: W / 2, y: -80, intro: true, at: 3, seq: 0, noDrops: true, core: e, fly: null,
    grow: clamp(roundN - 2, 0, 2), gt: 15 };
  const q = e.eq = { L, prize, atom: prize == 'life' ? '♥' : '★', boss: b, depth: L.length, warn: 0 };
  showBanner(b.name, T('eqHint'), K.n, 2.2);
  b.miss = () => { if (roundN > 1 && !P.dead) later(.25, () => { if (boss == b && !e.dead) aimShot(e.x, e.y + e.hh, 74, .04, 2); }); };
  b.free = () => {                                   // the last layer is gone: x flies to the ship
    b.hp = 0;
    b.fly = { t: runT, x: e.x, y: e.y };
    const before = MG.filter(mgOpen).length, coins = 3 + 2 * q.depth;
    meta.zeroed = (meta.zeroed | 0) + 1; meta.coins += coins; saveMeta();
    popup(e.x, e.y - 22, (q.atom) + ' ' + T('eqFree') + '  +' + coins + ' ¤', K.o, 1);
    for (const u of MG.filter(mgOpen).slice(before)) { popup(W / 2, fieldY(.4), T('newGun') + ' ' + mgLabel(u), K[u.c], 1); sfx('select'); }
    later(.8, () => {
      b.fly = null;
      if (P.dead) return;
      if (q.prize == 'life') { P.perk.revive++; popup(P.x, padY() - 14, '+1 ♥', K.i, 1); sfx('wpn', 1.4); ringFx(P.x, padY(), 4, 90, .3, K.i, 1); glowFx(P.x, padY(), 18, K.i, .35); }
      else collect({ id: q.prize });
    });
  };
  b.update = dt => {
    b.t += dt;
    const n = L.length, ty = 53 + eqHH(n);
    if (b.intro) { b.y += (ty - b.y) * min(1, dt * 1.6) + dt * 6; if (b.y >= ty - .5) b.intro = false; }
    else b.y += (ty - b.y) * min(1, dt * 3);
    b.x = W / 2 + sin(b.t * .42) * max(0, W / 2 - eqHW(n) - 8);
    e.x = b.x; e.y = b.y; e.hw = eqHW(n); e.hh = eqHH(n); e.ey = b.intro ? 1 : 0;
    if (e.nope > 0) e.nope -= dt;
    if (e.ok > 0) e.ok -= dt;
    if (n) { b.hp = max(1, eqCost(L, ids)); b.max = max(b.max, b.hp); }
    if (b.intro || !n) return;
    const ph = b.hp < b.max * .35 ? 2 : b.hp < b.max * .7 ? 1 : 0;
    // from round 3 it writes itself a new layer now and then; the shield glows before it does
    if (q.warn > 0) {
      if ((q.warn -= dt) <= 0) {
        const l = L.length < 8 && eqLayer(L[L.length - 1][0], ids, 2);
        if (l) { L.push(l); popup(e.x, e.y - eqHH(L.length) - 22, T('eqWrap') + ' ' + eqTag(l), K[EQ_COL[eqKind(l)]], 1); ringFx(e.x, e.y, eqHW(L.length) + 20, -70, .3, K[EQ_COL[eqKind(l)]], 1); sfx('charge', 1.2, .6); }
      }
    } else if (b.grow > 0 && (b.gt -= dt) <= 0) { b.grow--; b.gt = 17; q.warn = 1.3; sfx('warn', 1.5, .4); }
    if ((b.at -= dt) <= 0) {
      const a = b.seq++ % 3, by = e.y + e.hh + 22;
      if (a == 0) {
        for (let i = 0; i < 2 + ph; i++) later(i * .2, () => { if (boss == b && !e.dead) aimShot(e.x, e.y + e.hh + 22, 80, .06); });
        b.at = bcd(2.2 - ph * .3);
      } else if (a == 1) {
        const k = 5 + ph * 2;
        for (let i = 0; i < k; i++) { const an = PI / 2 + (i - (k - 1) / 2) * .22; eshot(e.x, by, cos(an) * 60, sin(an) * 60, 2); }
        sfx('ebul'); b.at = bcd(2.4 - ph * .3);
      } else {
        for (let i = 0; i < 1 + ph; i++) { const m = mkFoe('mini', e.x + (i - ph / 2) * 14, by); m.vx = (i - ph / 2) * 40; }
        sfx('spawn'); b.at = bcd(2.6 - ph * .3);
      }
    }
  };
  b.draw = () => {
    if (!b.fly) return;
    const p = clamp((runT - b.fly.t) / .8, 0, 1), s = p * p * (3 - 2 * p);
    const x = b.fly.x + (P.x - b.fly.x) * s, y = b.fly.y + (padY() - 8 - b.fly.y) * s - sin(p * PI) * 24;
    glow(x, y, 9, K[q.prize == 'life' ? 'i' : 'n'], .8);
    eqIcon(q.prize, round(x), round(y));
    if (chance(.6)) part(x, y, rnd(-10, 10), rnd(-10, 10), .3, q.prize == 'life' ? '7ji' : '7on', 1);
  };
  b.pts = () => [[b.x, b.y], [b.x - 14, b.y - 8], [b.x + 14, b.y - 8], [b.x - 10, b.y + 10], [b.x + 10, b.y + 10]];
  b.cleanup = () => { e.dead = true; };
  return b;
}
BOSS_MAKERS.push(bossEquation);
