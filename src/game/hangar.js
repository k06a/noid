// ---------- hangar: pick a ship, fit artifacts. Everything here survives between runs. ----------
// Ships differ in hull, gun and — above all — in how many artifact slots they have.
// Artifacts come out of boss capsules; each carries one to three stats that can be compared.
const SHIPS = [
  { n: ['VANGUARD', 'АВАНГАРД'], d: ['BALANCED ALL-ROUNDER', 'УНИВЕРСАЛ БЕЗ СЛАБЫХ МЕСТ'], hull: 100, wide: 1, rate: 1, dmg: 1, slots: 3, barrels: 1, need: 0 },
  { n: ['LANCER', 'УЛАН'], d: ['FAST GUNS, THIN HULL', 'БЫСТРЫЕ ПУШКИ, ТОНКИЙ КОРПУС'], hull: 70, wide: .85, rate: 1.3, dmg: 1.15, slots: 3, barrels: 1, need: 1 },
  { n: ['BASTION', 'БАСТИОН'], d: ['WIDE, TOUGH, TWO BARRELS', 'ШИРОКИЙ, КРЕПКИЙ, ДВА СТВОЛА'], hull: 160, wide: 1.25, rate: .85, dmg: 1, slots: 2, barrels: 2, need: 3 },
  { n: ['ARTIFICER', 'АРТИФЕКТОР'], d: ['FIVE ARTIFACT SLOTS', 'ПЯТЬ СЛОТОВ ДЛЯ АРТЕФАКТОВ'], hull: 90, wide: 1, rate: 1, dmg: .9, slots: 5, barrels: 1, need: 5 },
];
for (const [i, m] of [[1, '9g ah bi fj'], [2, '9k al bm fn'], [3, '94 a5 b6 f7']]) for (const n of ['padCap', 'padM', 'padC']) recolor(n + i, n, m);

// rarity tiers, shared by capsules and artifacts. k: text colour, g: glow, ramp: particles
const RAR = [
  { n: ['COMMON', 'ОБЫЧНАЯ'], k: 'u', g: 't', ramp: 'vuts' },
  { n: ['RARE', 'РЕДКАЯ'], k: 'e', g: 'd', ramp: '7fedc' },
  { n: ['EPIC', 'ЭПИЧЕСКАЯ'], k: '6', g: '5', ramp: '76543' },
  { n: ['LEGENDARY', 'ЛЕГЕНДАРНАЯ'], k: 'n', g: 'm', ramp: '7onmlk' },
  { n: ['MYTHIC', 'МИФИЧЕСКАЯ'], k: 'i', g: 'h', ramp: '7jihg' },
  { n: ['COSMIC', 'КОСМИЧЕСКАЯ'], k: 'j', g: 'i', ramp: '7bnie6', cyc: 'inbe6' },
  { n: ['SECRET', 'СЕКРЕТНАЯ'], k: 'r', g: 'p', ramp: '7rqp1', cyc: 'rr7rqr' },
  { n: ['DIVINE', 'БОЖЕСТВЕННАЯ'], k: 'o', g: 'n', ramp: '77onv', cyc: '7oon' },
  { n: ['SINGULAR', 'СИНГУЛЯРНАЯ'], k: '7', g: '5', ramp: '7654321', cyc: '7765' },
];
const RAR_TOP = RAR.length - 1;
// the upper tiers do not hold still: their colour cycles
const rarCol = r => { const c = RAR[r].cyc; return K[c ? c[floor(timeNow * 9) % c.length] : RAR[r].k]; };

// stats an artifact can carry: [english, russian, unit]
const STAT = { rate: ['RATE', 'ТЕМП', '%'], dmg: ['DAMAGE', 'УРОН', '%'], rad: ['RADIUS', 'РАДИУС', '%'], hull: ['HULL', 'КОРПУС', ''], luck: ['LUCK', 'УДАЧА', '%'], brl: ['BARRELS', 'СТВОЛЫ', ''] };
const STAT_KEYS = ['rate', 'dmg', 'rad', 'hull', 'luck', 'brl'];
const ART_NOUN = [['CORE', 'СЕРДЕЧНИК'], ['COIL', 'КАТУШКА'], ['LENS', 'ЛИНЗА'], ['PRISM', 'ПРИЗМА'], ['GYRO', 'ГИРОСКОП'], ['RELIC', 'РЕЛИКТ']];
const ART_OF = { rate: ['OF HASTE', 'ТЕМПА'], dmg: ['OF POWER', 'МОЩИ'], rad: ['OF BLAST', 'ВЗРЫВА'], hull: ['OF ARMOR', 'БРОНИ'], luck: ['OF LUCK', 'УДАЧИ'], brl: ['OF BARRELS', 'СТВОЛОВ'] };
const ART_ICON = { rate: 'i_arc', dmg: 'i_fire', rad: 'i_smart', hull: 'i_shield', luck: 'i_x2', brl: 'i_pulse' };
const ART_CAP = 27;

let meta = (() => {
  const m = store.get('meta', null) || {};
  return { ship: m.ship | 0, arts: Array.isArray(m.arts) ? m.arts : [], eq: Array.isArray(m.eq) ? m.eq : [], nid: m.nid || 1, cleared: m.cleared | 0 };
})();
function saveMeta() { store.set('meta', meta); }
const shipOpen = si => meta.cleared >= SHIPS[si].need;
const artById = id => meta.arts.find(a => a.id == id);
const artName = a => ART_NOUN[a.t][LANG] + ' ' + ART_OF[a.k][LANG];
const statText = (k, v) => STAT[k][LANG] + ' +' + v + STAT[k][2];

// rarity decides how many stats and how big; a quality roll makes two of the same kind differ
function genArtifact(r) {
  const n = [1, chance(.5) ? 2 : 1, 2, chance(.5) ? 3 : 2, 3, 3, 4, 4, 5][r];
  const keys = shuffle(STAT_KEYS.filter(k => k != 'brl' || r >= 3)).slice(0, n), s = {};
  for (const k of keys) {
    const q = rnd(.6, 1);
    s[k] = k == 'brl' ? (r >= 7 ? 3 : r >= 5 || (r == 4 && chance(.4)) ? 2 : 1) : round((k == 'hull' ? 10 + r * 11 : k == 'rad' ? 12 + r * 11 : k == 'luck' ? 8 + r * 7 : 6 + r * 6.5) * q);
  }
  return { id: meta.nid++, r, k: keys[0], t: rndi(0, ART_NOUN.length - 1), s };
}
// returns false when the hold is full of better things
function addArtifact(a) {
  if (meta.arts.length >= ART_CAP) {
    const worn = new Set(meta.eq.flat());
    let wi = -1;
    meta.arts.forEach((q, i) => { if (!worn.has(q.id) && (wi < 0 || q.r < meta.arts[wi].r)) wi = i; });
    if (wi < 0 || meta.arts[wi].r >= a.r) return false;
    meta.arts.splice(wi, 1);
  }
  meta.arts.push(a);
  saveMeta();
  return true;
}
function shipSlots(si) {
  let e = meta.eq[si];
  if (!Array.isArray(e)) e = meta.eq[si] = [];
  e.length = SHIPS[si].slots;
  for (let i = 0; i < e.length; i++) if (!e[i] || !artById(e[i])) e[i] = 0;
  return e;
}
// ship + fitted artifacts -> the numbers a run starts with
function loadoutStats(si = meta.ship) {
  const sh = SHIPS[si], t = { rate: 0, dmg: 0, rad: 0, hull: 0, luck: 0, brl: 0 };
  for (const id of shipSlots(si)) { const a = id && artById(id); if (a) for (const k in a.s) t[k] += a.s[k]; }
  return { rate: sh.rate * (1 + t.rate / 100), dmg: sh.dmg * (1 + t.dmg / 100), rad: 1 + t.rad / 100, hull: sh.hull + t.hull, luck: 1 + t.luck / 100, brl: sh.barrels + t.brl, wide: sh.wide };
}

// artifact tile: rarity frame + icon of its leading stat
function artTile(a, x, y, on) {
  const col = a ? rarCol(a.r) : K['3'];
  panel(x, y, 17, 17, on ? K['7'] : col, a ? K['1'] : null);
  if (!a) return;
  g.fillStyle = K[RAR[a.r].g]; g.fillRect(x + 2, y + 13, 13, 2);
  spr(ART_ICON[a.k], x + 8, y + 7);
  const n = Object.keys(a.s).length;
  g.fillStyle = col; for (let i = 0; i < n; i++) g.fillRect(x + 3 + i * 3, y + 3, 2, 1);      // pips: how many stats it carries
}

let hg = null;
SCR.hangar = {
  enter() {
    if (!shipOpen(meta.ship)) meta.ship = 0;
    hg = { ship: meta.ship, slot: 0, sel: 0, sure: 0 };
    bgWarpT = .1; fxs.tint = [1, 1, 1];
    if (typeof musicMode == 'function') musicMode('menu');
  },
  draw() {
    bgDraw();
    dim(.35);
    const ox = round((W - 180) / 2), si = hg.ship, sh = SHIPS[si], open = shipOpen(si), slots = shipSlots(si), st = loadoutStats(si), cx = W / 2;
    textS(T('hangar'), cx, 5, K.o, 1, 2);
    // ---- ship carousel ----
    if (button(ox + 6, 27, 16, 16, '◄', K.e, inp.keys.ArrowLeft && inp.any)) { hg.ship = (si + SHIPS.length - 1) % SHIPS.length; hg.slot = 0; hg.sel = 0; return; }
    if (button(ox + 158, 27, 16, 16, '►', K.e, inp.keys.ArrowRight && inp.any)) { hg.ship = (si + 1) % SHIPS.length; hg.slot = 0; hg.sel = 0; return; }
    const hw = round(14 * sh.wide), py = 32 + round(sin(scrT * 2.5) * 1.5), sx = si || '', c = SP['padCap' + sx], m = SP['padM' + sx], pc = SP['padC' + sx];
    if (!open) g.globalAlpha = .35;
    g.drawImage(ATLAS, m.x, m.y, 1, 7, cx - hw + 6, py, 2 * hw - 12, 7);
    g.drawImage(ATLAS, c.x, c.y, 6, 7, cx - hw, py, 6, 7);
    g.drawImage(ATLAS, c.x + 6, c.y, 6, 7, cx + hw - 6, py, 6, 7);
    g.drawImage(ATLAS, pc.x, pc.y, pc.w, pc.h, cx - 4, py - 2, pc.w, pc.h);
    g.globalAlpha = 1;
    if (open) glow(cx, py + 3, hw, K[['a', 'i', 'm', '5'][si]], .35);
    text(sh.n[LANG], cx, 46, open ? K[['b', 'j', 'n', '6'][si]] : K.t, 1);
    text(open ? sh.d[LANG] : T('locked') + sh.need, cx, 56, open ? K['5'] : K.i, 1);
    // ---- what the run would start with ----
    const rows = [[T('hull'), st.hull], [STAT.rate[LANG], '×' + st.rate.toFixed(2)], [STAT.dmg[LANG], '×' + st.dmg.toFixed(2)], [STAT.rad[LANG], '×' + st.rad.toFixed(2)], [STAT.luck[LANG], '×' + st.luck.toFixed(2)], [STAT.brl[LANG], st.brl]];
    rows.forEach((r, i) => { const x = ox + 6 + (i % 2) * 88, y = 67 + (i >> 1) * 9; text(r[0], x, y, K.t); text(r[1], x + 80, y, K.v, 2); });
    // ---- slots ----
    const sw = 20, sx0 = round(cx - sh.slots * sw / 2);
    text(T('slots') + ' ' + slots.filter(v => v).length + '/' + sh.slots, cx, 96, K.u, 1);
    for (let i = 0; i < sh.slots; i++) {
      const a = slots[i] ? artById(slots[i]) : null, x = sx0 + i * sw + 1;
      artTile(a, x, 105, hg.slot == i);
      if (hg.slot == i) { g.fillStyle = K['7']; g.fillRect(x + 6, 123, 5, 1); }
      if (tapped(x - 1, 104, sw, 20)) { hg.slot = i; hg.sel = slots[i] || hg.sel; hg.sure = 0; sfx('tick'); }
    }
    // ---- hold ----
    text(T('arts') + ' ' + meta.arts.length + '/' + ART_CAP, cx, 127, K.u, 1);
    const worn = new Set(slots);
    meta.arts.forEach((a, i) => {
      const x = ox + 5 + (i % 9) * 19, y = 136 + floor(i / 9) * 19;
      artTile(a, x, y, hg.sel == a.id);
      if (worn.has(a.id)) { g.fillStyle = K.r; g.fillRect(x + 12, y + 2, 3, 3); }      // green tag: fitted on this ship
      if (tapped(x - 1, y - 1, 19, 19)) { hg.sel = a.id; hg.sure = 0; sfx('tick'); }
    });
    if (!meta.arts.length) wrapText(T('noArts'), 168).forEach((ln, i) => text(ln, cx, 146 + i * 9, K['4'], 1));
    // ---- the selected artifact, compared with what sits in the chosen slot ----
    const sel = hg.sel ? artById(hg.sel) : null, cur = slots[hg.slot] ? artById(slots[hg.slot]) : null, dy = 196;
    if (sel) {
      const col = rarCol(sel.r), isWorn = worn.has(sel.id), vs = cur && cur != sel && !isWorn ? cur : null;
      panel(ox + 4, dy, 172, 22 + 9 * 3, col, K['1']);
      text(artName(sel), ox + 9, dy + 3, col);
      text(RAR[sel.r].n[LANG], ox + 9, dy + 12, K[RAR[sel.r].g]);
      if (vs) text('VS ' + artName(vs), ox + 171, dy + 12, K['4'], 2);
      let ly = dy + 22;
      for (const k of STAT_KEYS) {
        const v = sel.s[k] || 0, o = vs ? vs.s[k] || 0 : 0;
        if (!v && !o) continue;
        text(STAT[k][LANG], ox + 9, ly, v ? K.v : K.t);
        text((v ? '+' + v : '0') + STAT[k][2], ox + 100, ly, v ? K.v : K.t, 2);
        if (vs && v != o) text((v > o ? '▲' : '▼') + abs(v - o), ox + 108, ly, v > o ? K.r : K.i);      // better or worse than the slot
        ly += 9;
      }
      // ---- fit / remove / scrap ----
      const by = H - 38;
      if (isWorn) { if (button(ox + 4, by, 84, 15, T('remove'), K.n)) { slots[slots.indexOf(sel.id)] = 0; saveMeta(); } }
      else if (open && button(ox + 4, by, 84, 15, T('equip'), K.r)) { slots[hg.slot] = sel.id; saveMeta(); sfx('wpn'); ringFx(sx0 + hg.slot * sw + 9, 113, 4, 60, .25, col); }
      if (!meta.eq.flat().includes(sel.id) && button(ox + 92, by, 84, 15, hg.sure ? T('sure') : T('scrap'), K.i)) {
        if (!hg.sure) hg.sure = 1;
        else { meta.arts.splice(meta.arts.indexOf(sel), 1); hg.sel = 0; hg.sure = 0; saveMeta(); sfx('brk'); }
      }
    } else if (meta.arts.length) text(T('tapArt'), cx, dy + 12, K['4'], 1);
    fxDraw();
    // ---- leave / launch ----
    const ly2 = H - 19;
    if (button(ox + 4, ly2, 60, 15, T('back'), K.e, inp.pause)) { setScreen('title'); return; }
    if (open) {
      if (button(ox + 68, ly2, 108, 15, T('startBtn') + ' ►', K.b, inp.enter)) { meta.ship = si; saveMeta(); startRun(); }
    } else text(T('locked') + sh.need, ox + 122, ly2 + 4, K.i, 1);
  },
  frame(dt) { fxStep(dt); },
};
