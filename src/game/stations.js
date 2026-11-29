// ---------- space stations: built from modules; cut a module off from every reactor and it drifts away and blows ----------
const CS = 10;
// H hull, W windows, A armour, T/I truss, S solar (pairs merge), C reactor core (2x2), U turret,
// F fuel tank (explodes), G hangar (pair), D shield generator, N antenna, M mirror plating
// Hull, windows and armour take more than one hit; trusses, solar panels and antennas stay brittle, so the joints are the weak spots
const TPL = [
  ['..NN..', 'SSCCSS', 'SSCCSS', '..UU..'],                                                               // 0 satellite
  ['...NN...', '..HCCH..', 'SSTCCTSS', '..HAAH..', '...UU...'],                                           // 1 outpost
  ['.HAAAAH.', '.HGGGGH.', 'TTTCCTTT', 'TTTCCTTT', '.HWFFWH.', '.U....U.'],                               // 2 hangar bay
  ['SS..HH..SS', 'SSTTCCTTSS', 'SS.HCCH.SS', '...AWWA...', '...U..U...'],                                 // 3 relay
  ['....NN....', '....II....', '..HWAAWH..', 'SSTACCATSS', 'SSTACCATSS', '..HWFFWH..', '..U.UU.U..'],     // 4 tower
  ['....SS....', '....SS....', '....II....', 'SSTTCCTTSS', 'SSTTCCTTSS', '....II....', '....AA....', '....UU....'], // 5 cross
  ['HWWH....HWWH', 'ATTTTCCTTTTA', 'ATTTTCCTTTTA', 'HWWH.AA.HWWH', '.UU..FF..UU.'],                       // 6 twin hull
  ['FF..HAAH..FF', 'IITTWCCWTTII', 'FF..ACCA..FF', '....HWWH....', 'SSTTTAATTTSS', 'SS...UU...SS'],       // 7 refinery
  ['...HWAAWH...', '..HH.II.HH..', '.HH..II..HH.', '.WTTTCCTTTW.', '.WTTTCCTTTW.', '.HH..II..HH.', '..HH.II.HH..', '...HUAAUH...'], // 8 ring
  ['SSSS..NN..SSSS', 'SSSSTTAATTSSSS', '....HHCCHH....', 'SSSSTTCCTTSSSS', 'SSSS.UAAU.SSSS', '......FF......'], // 9 solar array
  ['..AA......AA..', '.AHHA....AHHA.', '.AHWATTTTAWHA.', '..AATTCCTTAA..', '..AATTCCTTAA..', '.AHWATTTTAWHA.', '.AHHA.HH.AHHA.', '..UU......UU..'], // 10 fortress
  ['..SS..HAAH..SS..', '..SSTTHCCHTTSS..', 'HH.I..ACCA..I.HH', 'HWTTTTAWWATTTTWH', 'HH.I..AFFA..I.HH', '..SSTTHGGHTTSS..', '..SS..U..U..SS..'], // 11 dock
];
const TPL_SIZE = [[0, 1, 2], [3, 4, 5, 6, 7], [8, 9, 10, 11]];
const PK = {
  H: { s: 'pHull', hp: 2, sc: 20 },
  W: { s: 'pWin', hp: 2, sc: 25 },
  A: { s: 'pArm', hp: 5, sc: 45 },
  T: { s: 'pTrH', hp: 1, sc: 15, hh: 3 },
  I: { s: 'pTrV', hp: 1, sc: 15, hw: 3 },
  S: { s: 'pSol', hp: 1, sc: 30, w: 2, drop: .15 },
  s: { s: 'pSol1', hp: 1, sc: 20, drop: .09 },
  C: { s: 'pCore', hp: 8, sc: 500, w: 2, h: 2, core: 1, drop: .5 },
  U: { s: 'pTur', hp: 3, sc: 80, tur: 1, drop: .13 },
  F: { s: 'pTank', hp: 1, sc: 40, expl: 1 },
  G: { s: 'pHang', hp: 4, sc: 100, w: 2, hang: 1, drop: .3 },
  D: { s: 'pGen', hp: 5, sc: 120, gen: 1, drop: .3 },
  N: { s: 'pDish', hp: 1, sc: 30, drop: .09 },
  M: { s: 'pMir', hp: 3, sc: 40, mir: 1 },
};

const PART_T = {
  kill(p, src) {
    const k = p.K, st = p.st;
    award(p.loose ? k.sc / 2 : k.sc, p.x, p.y);
    maybeDrop(p.x, p.y, k.drop || .045);
    const big = k.core ? 3.6 : k.expl ? 2.3 : p.cw > 1 ? 1.7 : 1.1;
    boom(p.x, p.y, big, k.s == 'pSol' || k.s == 'pSol1' ? '7feddc' : k.gen ? '7fba98' : 'vonmlk', big < 2);
    debris(p.x, p.y, 3 + big * 2 | 0);
    if (big < 2) sfx('brk', .9 + min(combo, 24) * .03);
    if (k.expl) {
      const x = p.x, y = p.y;
      later(.07, () => blast(x, y, 13, 2, src));
      if (D.vol >= .1) for (let i = 0; i < 4; i++) { const a = rnd(TAU); eshot(x, y, cos(a) * 45, sin(a) * 45, 2); }
    }
    if (p.loose) return;
    st.unlink(p);
    if (k.gen) st.shields();
    if (k.core) { st.cores--; shake(4); } else st.lost.push(p);
    st.check(p);
  },
  hurt(p) { sfx('hit', .9 + min(combo, 24) * .03); },
  draw: drawPart,
};

function mkStation(ti, cx, y, o = {}) {
  const tpl = TPL[ti], rows = tpl.length, cols = tpl[0].length;
  const margin = (W - cols * CS) / 2 - 2;
  const st = {
    x: 0, y: 0, bx: cx - cols * CS / 2, by: y, ey: o.ey === undefined ? 300 : o.ey, lv: 0, cols, rows,
    grid: new Array(cols * rows).fill(null), parts: [], lost: [], cores: 0, total: 0, t: rnd(9),
    ax: clamp(o.ax === undefined ? 12 : o.ax, 0, max(0, margin - abs(cx - W / 2))), fw: (.45 + rnd(.3)) * D.smove,
    rg: 6, dead: false, leaving: false, boss: !!o.boss,
    partAt(wx, wy) {
      const gx = floor((wx - this.x) / CS), gy = floor((wy - this.y) / CS);
      return gx < 0 || gy < 0 || gx >= cols || gy >= rows ? null : this.grid[gy * cols + gx];
    },
    link(p) { for (let j = 0; j < p.ch; j++) for (let i = 0; i < p.cw; i++) this.grid[(p.cy + j) * cols + p.cx + i] = p; },
    unlink(p) { for (let j = 0; j < p.ch; j++) for (let i = 0; i < p.cw; i++) if (this.grid[(p.cy + j) * cols + p.cx + i] == p) this.grid[(p.cy + j) * cols + p.cx + i] = null; },
    free(p) { for (let j = 0; j < p.ch; j++) for (let i = 0; i < p.cw; i++) if (this.grid[(p.cy + j) * cols + p.cx + i]) return false; return true; },
    // generator cover: everything within two cells of a live generator is untouchable
    shields() {
      const gens = this.parts.filter(p => !p.dead && p.K.gen);
      for (const p of this.parts) p.shd = !p.K.gen && !p.K.core && gens.some(q => max(abs(q.cx - p.cx - (p.cw - 1) / 2), abs(q.cy - p.cy - (p.ch - 1) / 2)) <= 2.2);
    },
    // flood from the reactors; whatever is not reached breaks away
    check(from) {
      const seen = new Set(), q = [];
      for (const p of this.parts) if (!p.dead && p.K.core) { seen.add(p); q.push(p); }
      while (q.length) {
        const p = q.pop();
        for (let j = -1; j <= p.ch; j++) for (let i = -1; i <= p.cw; i++) {
          if ((i == -1 || i == p.cw) == (j == -1 || j == p.ch)) continue;      // edges only, no corners / inside
          const x = p.cx + i, y2 = p.cy + j;
          if (x < 0 || y2 < 0 || x >= cols || y2 >= rows) continue;
          const n = this.grid[y2 * cols + x];
          if (n && !seen.has(n)) { seen.add(n); q.push(n); }
        }
      }
      let cut = 0;
      for (const p of this.parts) {
        if (p.dead || seen.has(p)) continue;
        cut++;
        this.unlink(p);
        p.loose = true; p.shd = false; p.req = false;
        const dx = p.x - (from ? from.x : this.x + cols * CS / 2), dy = p.y - (from ? from.y : this.y), d = hypot(dx, dy) || 1;
        p.vx = dx / d * rnd(8, 26) + rnd(-6, 6); p.vy = dy / d * rnd(8, 22) + rnd(-6, 8);
        p.lt = .25 + d * .012 + rnd(.5);
        looseParts.push(p);
      }
      this.parts = this.parts.filter(p => !p.dead && !p.loose);
      if (cut > 2) {
        const cx2 = this.x + cols * CS / 2;
        popup(cx2, this.y + rows * CS / 2, T('collapse') + ' ×' + cut, K.m, 1);
        award(cut * 40, cx2, this.y, false);
        sfx('collapse'); shake(3);
      }
      if (!this.parts.length) this.dead = true;
    },
  };
  // --- mutate the blueprint by difficulty, then build modules ---
  const ch = tpl.map(r => [...r]);
  const lowest = [];
  for (let x = 0; x < cols; x++) for (let yy = rows - 1; yy >= 0; yy--) if (ch[yy][x] != '.') { lowest.push([x, yy]); break; }
  for (let yy = 0; yy < rows; yy++) for (let x = 0; x < cols; x++) {
    if (ch[yy][x] != 'H') continue;
    if (chance(D.armor)) ch[yy][x] = 'A';
    else if (chance(D.reflect)) ch[yy][x] = 'M';
    else if (chance(D.vol)) ch[yy][x] = 'F';
  }
  shuffle(lowest);
  let gens = min(3, D.gens);
  for (const [x, yy] of lowest) {
    const c = ch[yy][x];
    if (!'HWAM'.includes(c)) continue;
    if (gens > 0) { ch[yy][x] = 'D'; gens--; }
    else if (chance(D.turrets)) ch[yy][x] = 'U';
  }
  const hull = pick(['pHull', 'pHull2', 'pHull3']);
  const used = new Set();
  for (let yy = 0; yy < rows; yy++) for (let x = 0; x < cols; x++) {
    let c = ch[yy][x];
    if (c == '.' || used.has(yy * cols + x)) continue;
    const pair = x + 1 < cols && ch[yy][x + 1] == c && !used.has(yy * cols + x + 1);
    if (c == 'S' && !pair) c = 's';
    if (c == 'G' && !pair) c = 'H';
    const k = PK[c], cw = k.w || 1, chh = k.h || 1;
    for (let j = 0; j < chh; j++) for (let i = 0; i < cw; i++) used.add((yy + j) * cols + x + i);
    let hp = k.hp;
    if (k.core) hp = round((k.hp + roundN * 1.5 + D.php * 2) * (o.boss ? 1 : 1));
    else if ('HWAM'.includes(c)) hp += D.php;
    const p = {
      st, kind: c, K: k, T: PART_T, cx: x, cy: yy, cw, ch: chh, x: 0, y: -400, hw: k.hw || cw * CS / 2, hh: k.hh || chh * CS / 2,
      hp, max: hp, flash: 0, req: !!k.core, mir: !!k.mir, shd: false, loose: false, dead: false, cd: rnd(1.5, 4),
      spr: c == 'H' ? hull : k.s,
    };
    st.link(p); st.parts.push(p); solids.push(p);
    if (k.core) st.cores++;
  }
  st.total = st.parts.length;
  st.shields();
  stations.push(st);
  stationStep(st, 0);
  return st;
}

function stationStep(st, dt) {
  st.t += dt;
  if (st.ey > 0) st.ey = max(0, st.ey - dt * (50 + st.ey * 2.4));
  if (st.leaving) st.lv += dt * (40 + st.lv * 2);
  st.x = st.bx + sin(st.t * st.fw) * st.ax;
  st.y = st.by - st.ey + st.lv + sin(st.t * .8) * 1.5;
  const live = st.ey <= 0 && !st.leaving;
  for (const p of st.parts) {
    p.x = st.x + (p.cx + p.cw / 2) * CS; p.y = st.y + (p.cy + p.ch / 2) * CS;
    if (p.flash > 0) p.flash -= dt;
    if (!live) continue;
    const k = p.K;
    if (k.tur && (p.cd -= dt) <= 0) {
      p.cd = rnd(2.4, 3.8) / D.fire;
      aimShot(p.x, p.y + 6, 80, 0);
    } else if (k.hang && (p.cd -= dt) <= 0) {
      p.cd = rnd(6, 9) - min(4, D.hang);
      if (foes.length < 26) { mkFoe('mini', p.x, p.y + 4); sfx('spawn'); ringFx(p.x, p.y, 2, 40, .2, K.r); }
    }
  }
  // regeneration: a lost module grows back next to a live one
  const rgk = max(D.regen, st.rgk || 0);
  if (rgk && live && st.cores > 0 && st.lost.length && (st.rg -= dt) <= 0) {
    st.rg = max(2.2, 8.5 - rgk * 1.3);
    const c = st.lost.filter(p => st.free(p) && [[-1, 0], [p.cw, 0], [0, -1], [0, p.ch]].some(([i, j]) => {
      const x = p.cx + i, y2 = p.cy + j;
      return x >= 0 && y2 >= 0 && x < st.cols && y2 < st.rows && st.grid[y2 * st.cols + x];
    }));
    if (c.length) {
      const p = pick(c);
      st.lost.splice(st.lost.indexOf(p), 1);
      p.dead = false; p.hp = p.max; p.flash = .25; p.loose = false;
      st.link(p); st.parts.push(p); solids.push(p);
      st.shields();
      p.x = st.x + (p.cx + p.cw / 2) * CS; p.y = st.y + (p.cy + p.ch / 2) * CS;
      ringFx(p.x, p.y, 9, -30, .25, K.r); sfx('spawn', 1.5, .6);
    }
  }
  if (st.y > H + 20) { for (const p of st.parts) p.dead = true; st.dead = true; }
}
function loosePartsStep(dt) {
  for (const p of looseParts) {
    if (p.dead) continue;
    grav(p.x, p.y);
    p.vx += GX * dt * .5; p.vy += GY * dt * .5;
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.flash > 0) p.flash -= dt;
    if ((p.lt -= dt) <= 0) { p.hp = 0; p.dead = true; p.T.kill(p, null); }
  }
  prune(looseParts);
}
function drawPart(p) {
  const k = p.K, f = k.core || k.gen ? floor(timeNow * 4) % 2 : 0;
  if (p.loose && floor(timeNow * 20) % 3 == 0) return;
  if (p.flash > 0) { sprW(p.spr, p.x, p.y, f); return; }
  spr(p.spr, p.x, p.y, f);
  if (p.max > 1 && p.cw == 1 && p.ch == 1) { const fr = p.hp / p.max; if (fr <= .67) spr('crack', p.x, p.y, fr <= .34 ? 1 : 0); }
  if (k.core) {
    glow(p.x, p.y, 9, K.i, .45 + .2 * sin(timeNow * 6));
    const n = ceil(p.hp / p.max * 8);                       // integrity pips around the reactor
    g.fillStyle = K.n;
    for (let i = 0; i < n; i++) { const a = i / 8 * TAU - PI / 2; g.fillRect(round(p.x + cos(a) * 7 - .5), round(p.y + sin(a) * 7 - .5), 1, 1); }
  }
  if (k.tur && p.cd < .45) { px(p.x - 1, p.y + 5, K['7']); glow(p.x, p.y + 5, 3, K.i, .8); }
  if (p.shd) {
    const x = round(p.x - p.hw), y = round(p.y - p.hh), w = p.hw * 2, h = p.hh * 2, ph = floor(timeNow * 8);
    g.fillStyle = K.b;
    for (let i = (ph + p.cx + p.cy) % 3; i < w; i += 3) { g.fillRect(x + i, y, 1, 1); g.fillRect(x + w - 1 - i, y + h - 1, 1, 1); }
    for (let i = (ph + p.cx + p.cy) % 3; i < h; i += 3) { g.fillRect(x, y + h - 1 - i, 1, 1); g.fillRect(x + w - 1, y + i, 1, 1); }
  }
  if (k.gen) glow(p.x, p.y - 1, 6, K.a, .6);
}
