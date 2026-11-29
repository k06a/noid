// ---------- hangar: pick a ship, fit artifacts. Everything here survives between runs. ----------
// Ships differ in hull, gun and — above all — in how many artifact slots they have.
// Artifacts come out of boss capsules; each carries one to three stats that can be compared.
const SHIPS = [
  { n: ['VANGUARD', 'АВАНГАРД'], d: ['BALANCED ALL-ROUNDER', 'УНИВЕРСАЛ БЕЗ СЛАБЫХ МЕСТ'], hull: 100, wide: 1, rate: 1, dmg: 1, slots: 3, barrels: 1, need: 0, c: 'b' },
  { n: ['LANCER', 'УЛАН'], d: ['FAST GUNS, THIN HULL', 'БЫСТРЫЕ ПУШКИ, ТОНКИЙ КОРПУС'], hull: 70, wide: .85, rate: 1.3, dmg: 1.15, slots: 3, barrels: 1, need: 1, c: 'j', m: '9g ah bi fj' },
  { n: ['BASTION', 'БАСТИОН'], d: ['WIDE, TOUGH, TWO BARRELS', 'ШИРОКИЙ, КРЕПКИЙ, ДВА СТВОЛА'], hull: 160, wide: 1.25, rate: .85, dmg: 1, slots: 2, barrels: 2, need: 3, c: 'n', m: '9k al bm fn' },
  { n: ['ARTIFICER', 'АРТИФЕКТОР'], d: ['FIVE ARTIFACT SLOTS', 'ПЯТЬ СЛОТОВ ДЛЯ АРТЕФАКТОВ'], hull: 90, wide: 1, rate: 1, dmg: .9, slots: 5, barrels: 1, need: 5, c: '6', m: '94 a5 b6 f7' },
  { n: ['HORNET', 'ШЕРШЕНЬ'], d: ['RAPID FIRE, NARROW', 'ШКВАЛЬНЫЙ ОГОНЬ, УЗКИЙ'], hull: 60, wide: .8, rate: 1.55, dmg: .9, slots: 3, barrels: 1, need: 7, c: 'r', m: '9p aq br fr' },
  { n: ['WARDEN', 'СТРАЖ'], d: ['A WALL WITH A GUN', 'СТЕНА С ПУШКОЙ'], hull: 220, wide: 1.35, rate: .75, dmg: 1.1, slots: 2, barrels: 1, need: 9, c: 'u', m: '9s at bu fv' },
  { n: ['HYDRA', 'ГИДРА'], d: ['THREE LIGHT BARRELS', 'ТРИ ЛЁГКИХ СТВОЛА'], hull: 100, wide: 1.1, rate: .85, dmg: .8, slots: 3, barrels: 3, need: 12, c: 'm', m: '9g al bm fn' },
  { n: ['RAZOR', 'БРИТВА'], d: ['HEAVY HITS, THIN HULL', 'ТЯЖЁЛЫЙ УДАР, ТОНКИЙ КОРПУС'], hull: 75, wide: .9, rate: .9, dmg: 1.5, slots: 3, barrels: 1, need: 15, c: 'e', m: '9c ad be ff' },
  { n: ['ORACLE', 'ОРАКУЛ'], d: ['SIX ARTIFACT SLOTS', 'ШЕСТЬ СЛОТОВ ДЛЯ АРТЕФАКТОВ'], hull: 85, wide: 1, rate: .95, dmg: .85, slots: 6, barrels: 1, need: 18, c: 'o', m: '9l am bn fo' },
  { n: ['TITAN', 'ТИТАН'], d: ['HUGE, TOUGH, TWO BARRELS', 'ОГРОМНЫЙ, КРЕПКИЙ, ДВА СТВОЛА'], hull: 260, wide: 1.45, rate: .9, dmg: 1.2, slots: 3, barrels: 2, need: 22, c: '5', m: '9c a4 b5 f6' },
  { n: ['PHANTOM', 'ФАНТОМ'], d: ['FAST AND DEADLY', 'БЫСТРЫЙ И СМЕРТОНОСНЫЙ'], hull: 90, wide: 1.05, rate: 1.35, dmg: 1.3, slots: 4, barrels: 2, need: 26, c: 'i', m: '93 a5 bi fj' },
  { n: ['ZENITH', 'ЗЕНИТ'], d: ['THE BEST OF EVERYTHING', 'ЛУЧШЕЕ ВО ВСЁМ'], hull: 150, wide: 1.2, rate: 1.25, dmg: 1.25, slots: 5, barrels: 3, need: 30, c: '7', m: '95 a6 b7 fo' },
];
defSprites(`
#lock
.sss.
s...s
s...s
nnnnn
nmkmn
nmmmn
nnnnn
`);
SHIPS.forEach((s, i) => { if (s.m) for (const n of ['padCap', 'padM', 'padC']) recolor(n + i, n, s.m); });
// the list opens gradually: every open ship, the next locked one in full, the one after as a silhouette
const SHIP_AHEAD = 2;
const shipsShown = () => { let i = 0; while (i < SHIPS.length && shipOpen(i)) i++; return min(SHIPS.length, i + SHIP_AHEAD); };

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

// the profile in the active save slot; read again whenever the slot changes
let meta;
function loadMeta() {
  const m = store.get('meta', null) || {};
  meta = { ship: m.ship | 0, arts: Array.isArray(m.arts) ? m.arts : [], eq: Array.isArray(m.eq) ? m.eq : [], nid: m.nid || 1, cleared: m.cleared | 0,
    mg: Array.isArray(m.mg) ? m.mg : ['d2'], mag: m.mag && typeof m.mag == 'object' ? m.mag : {}, coins: m.coins | 0, zeroed: m.zeroed | 0, ringSeen: m.ringSeen | 0, hullSeen: m.hullSeen | 0,
    pz: { s: +(m.pz && m.pz.s) || 0, a: m.pz && m.pz.a && typeof m.pz.a == 'object' ? m.pz.a : {}, h: m.pz && Array.isArray(m.pz.h) ? m.pz.h : [], n: m.pz && m.pz.n | 0, ok: m.pz && m.pz.ok | 0 } };      // rescue puzzles: skill, per-kind correction, recent kinds, asked, solved
}
loadMeta();
function saveMeta() { store.set('meta', meta); }
const shipOpen = si => meta.cleared >= SHIPS[si].need;
const artById = id => meta.arts.find(a => a.id == id);
// most languages put the noun first ('CORE OF HASTE'); a translation may swap the two with the key '@art': '{1} {0}'
const artName = a => (DICT && DICT.get('@art') || '{0} {1}').replace('{0}', Lp(ART_NOUN[a.t])).replace('{1}', Lp(ART_OF[a.k]));
const statText = (k, v) => Lp(STAT[k]) + ' +' + v + STAT[k][2];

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

// ---- the hangar screen: ONE vertical list — ships on top, every add-on (artifact) below ----
// All rows share the same six stat columns, so anything can be compared by running an eye down a column.
// Tap a ship to take it; tap an add-on to fit it or take it off (the ship's slots are the limit).
let hg = null;
const fmtMul = v => (v < 1 ? ('' + +v.toFixed(2)).slice(1) : '' + +v.toFixed(2));      // 1.3, 1.15, .85
SCR.hangar = {
  enter() {
    if (!shipOpen(meta.ship)) meta.ship = 0;
    hg = { ship: meta.ship, sc: 0, h: 0, sure: 0, msg: 0, gm: 0, gk: '' };
    bgWarpT = .1; fxs.tint = [1, 1, 1];
    if (typeof musicMode == 'function') musicMode('menu');
  },
  frame(dt) { fxStep(dt); if (hg.msg > 0) hg.msg -= dt; if (hg.gm > 0) hg.gm -= dt; },
  mir: 1,
  draw() {
    bgDraw();
    dim(.4);
    const cw = 172, ox = round((W - cw) / 2), top = 32, bot = H - 37, si = hg.ship, sh = SHIPS[si], open = shipOpen(si), slots = shipSlots(si);
    const colX = k => ox + 28 + k * 24 + 12;              // centre of stat column k
    const cols = (y, vals, col) => vals.forEach((v, k) => { if (v !== '') text(v, colX(k), y, col, 1); else { g.fillStyle = K['3']; g.fillRect(colX(k) - 1, y + 3, 2, 1); } });
    textS(T('hangar'), W / 2, 4, K.o, 1, 2);
    // column heads: the icons the artifact tiles use
    STAT_KEYS.forEach((k, i) => spr(ART_ICON[k], colX(i), 25));
    g.fillStyle = K['3']; g.fillRect(ox, 30, cw, 1);
    // scroll: drag, wheel or arrow keys
    hg.sc = clamp(hg.sc - inp.sy + inp.ky * 170 * frameDt, 0, max(0, hg.h - (bot - top)));
    const tp = inp.tap && inp.tap.y >= top && inp.tap.y < bot;       // taps count only inside the list window
    g.save(); g.beginPath(); g.rect(0, top, W, bot - top); g.clip();
    let y = top + 2 - round(hg.sc);
    const seen = h => y + h > top && y < bot;
    // ---- the pilot of this save, and a way to rename them ----
    {
      const nm = store.get('name', '') || T('pilot') + ' ' + (slot + 1), bw = textW(T('rename')) + 10;
      hg.ren = [ox + cw - bw / 2, y + 6];
      if (seen(13)) { text(T('pilot'), ox + 2, y + 3, K['5']); text(nm, ox + 6 + textW(T('pilot')), y + 3, K[sh.c]); panel(ox + cw - bw, y, bw, 13, K.e, K['1']); text(T('rename'), ox + cw - bw / 2, y + 3, K.e, 1); }
      if (tp && tapped(ox + cw - bw, y, bw, 13)) { sfx('click'); g.restore(); setScreen('rename'); return; }
      y += 17;
    }
    text(T('shipsHdr'), ox + 2, y, K['5']); y += 10;
    // ---- ships ----
    const shown = shipsShown();
    for (let i = 0; i < shown; i++) {
      // open ships in full; the first locked one dimmed with a lock; the one after it only as a silhouette
      const s = SHIPS[i], op = shipOpen(i), fog = !op && i > 0 && !shipOpen(i - 1), sel = i == si, h = 20;
      if (seen(h)) {
        const col = K[s.c], sl = shipSlots(i), sx = i || '', hw = round(min(18, 14 * s.wide)), cx = ox + 21, py = y + 2;
        panel(ox, y, cw, h, sel ? K['7'] : op ? K['4'] : K['3'], sel ? K['2'] : K['1']);
        const c = SP['padCap' + sx], m = SP['padM' + sx], pc = SP['padC' + sx];
        g.globalAlpha = op ? 1 : fog ? .12 : .4;
        g.drawImage(ATLAS, m.x, m.y, 1, 7, cx - hw + 6, py, 2 * hw - 12, 7);
        g.drawImage(ATLAS, c.x, c.y, 6, 7, cx - hw, py, 6, 7);
        g.drawImage(ATLAS, c.x + 6, c.y, 6, 7, cx + hw - 6, py, 6, 7);
        g.drawImage(ATLAS, pc.x, pc.y, pc.w, pc.h, cx - 4, py - 2, pc.w, pc.h);
        g.globalAlpha = 1;
        text(fog ? '???' : Lp(s.n), ox + 44, y + 2, op ? col : fog ? K['4'] : K.t);
        if (op) {
          // slots: one square each, filled where an add-on sits
          for (let k = 0; k < s.slots; k++) { const a = sl[k] && artById(sl[k]), qx = ox + cw - 5 - (s.slots - k) * 7; g.fillStyle = a ? rarCol(a.r) : K['4']; g.fillRect(qx, y + 3, 5, 5); if (!a) { g.fillStyle = K['1']; g.fillRect(qx + 1, y + 4, 3, 3); } }
          cols(y + 11, [fmtMul(s.rate), fmtMul(s.dmg), '', s.hull, '', s.barrels], sel ? K.v : K.u);
        } else {
          g.globalAlpha = fog ? .5 : 1; spr('lock', ox + cw - 9, y + 6); g.globalAlpha = 1;
          text(T('locked') + s.need, ox + 44, y + 11, fog ? K['4'] : K.i);
        }
        if (sel) { g.fillStyle = col; g.fillRect(ox + 2, y + 2, 2, h - 4); glow(cx, py + 3, hw, col, .3); }
      }
      if (tp && !fog && tapped(ox, y, cw, h)) { hg.ship = i; hg.sure = 0; sfx('tick'); }
      y += h + 2;
    }
    // ---- math guns: earned by zeroing numbers, four go into a run, magazines bought with coins ----
    y += 3;
    const lo = mgLoadout(), say = k => { hg.gk = k; hg.gm = 1.4; sfx('bad', 1.3, .5); };
    text(T('mguns') + ' ' + lo.length + '/' + MG_SLOTS, ox + 2, y, K['5']);
    text(meta.coins + ' ¤', ox + cw - 2, y, K.o, 2);
    y += 10;
    let mo = 0;
    while (mo < MG.length && mgOpen(MG[mo])) mo++;
    for (let i = 0, n = min(MG.length, mo + SHIP_AHEAD); i < n; i++) {
      // the same reveal as the ships: earned guns, the next one with what it takes, the one after as a shadow
      const q = MG[i], op = mgOpen(q), fog = !op && i > mo, on = lo.includes(q.id), h = 18, c = K[q.c], bx = ox + cw - 40;
      const full = mgMag(q) >= MAG_MAX, price = mgPrice(q), can = !full && meta.coins >= price;
      if (seen(h)) {
        panel(ox, y, cw, h, on ? K.r : op ? K['4'] : K['3'], on ? K['2'] : K['1']);
        g.globalAlpha = op ? 1 : fog ? .25 : .5;
        { const lab = fog ? '?' : mgLabel(q), big = textW(lab) <= 12; text(lab, ox + 5, y + (big ? 2 : 5), c, 0, big ? 2 : 1); }
        g.globalAlpha = 1;
        if (op) {
          text(T('mgRl') + q.rl + T('sec'), ox + 34, y + 2, on ? K.v : K.u);
          for (let k = 0; k < MAG_MAX; k++) { g.fillStyle = k < mgMag(q) ? c : K['3']; g.fillRect(ox + 34 + k * 4, y + 12, 3, 3); }
          if (full) text('MAX', bx + 18, y + 6, K['5'], 1);
          else { panel(bx, y + 3, 37, 12, can ? K.o : K['4'], K['1']); text('+' + price + ' ¤', bx + 19, y + 5, can ? K.o : K['4'], 1); }
        } else {
          g.globalAlpha = fog ? .5 : 1; spr('lock', ox + cw - 9, y + 9); g.globalAlpha = 1;
          text(fog ? '???' : T('mgNeed') + (meta.zeroed | 0) + '/' + q.need, ox + 34, y + 6, fog ? K['4'] : K.i);
        }
      }
      if (tp && op && !full && tapped(bx, y, 40, h)) { if (mgBuyMag(q)) { sfx('wpn'); ringFx(bx + 18, y + 9, 4, 60, .25, K.o); } else say('noCoins'); }
      else if (tp && tapped(ox, y, cw, h)) {
        if (!op) sfx('bad', 1.3, .5);
        else { const r = mgToggle(q.id); if (r == 'on') { sfx('wpn'); ringFx(ox + 16, y + 9, 4, 60, .25, c); } else if (r == 'off') sfx('tick'); else say(r == 'full' ? 'mgFull' : 'mgFixed'); }
      }
      y += h + 2;
    }
    // ---- add-ons ----
    y += 3;
    const used = slots.filter(v => v).length, worn = new Set(slots.filter(v => v));
    text(T('arts') + ' ' + meta.arts.length + '/' + ART_CAP, ox + 2, y, K['5']);
    text(T('slots') + ' ' + used + '/' + sh.slots, ox + cw - 2, y, hg.msg > 0 && floor(hg.msg * 10) % 2 ? K.i : used == sh.slots ? K.n : K.u, 2);
    y += 10;
    const list = meta.arts.slice().sort((a, b) => worn.has(b.id) - worn.has(a.id) || b.r - a.r || a.id - b.id);      // what is fitted comes first, right under the ships
    for (const a of list) {
      const h = 21, on = worn.has(a.id);
      if (seen(h)) {
        const col = rarCol(a.r);
        panel(ox, y, cw, h, on ? K.r : K['3'], on ? K['2'] : K['1']);
        artTile(a, ox + 3, y + 2, false);
        text(artName(a), ox + 24, y + 2, col);
        if (on) {                                          // fitted: a green tick
          g.fillStyle = K.r;
          g.fillRect(ox + cw - 11, y + 6, 2, 2); g.fillRect(ox + cw - 10, y + 7, 2, 2); g.fillRect(ox + cw - 9, y + 6, 2, 2); g.fillRect(ox + cw - 8, y + 5, 2, 2); g.fillRect(ox + cw - 7, y + 4, 2, 2);
        } else text('×', ox + cw - 10, y + 2, hg.sure == a.id ? K.i : K['4']);      // scrap (tap twice)
        cols(y + 12, STAT_KEYS.map(k => a.s[k] ? '+' + a.s[k] : ''), on ? K['7'] : K.v);
      }
      if (tp && !on && tapped(ox + cw - 15, y, 15, 12)) {
        if (hg.sure != a.id) { hg.sure = a.id; sfx('tick'); }
        else if (!meta.eq.flat().includes(a.id)) { meta.arts.splice(meta.arts.indexOf(a), 1); hg.sure = 0; saveMeta(); sfx('brk'); }
      } else if (tp && tapped(ox, y, cw, h)) {
        hg.sure = 0;
        if (on) { slots[slots.indexOf(a.id)] = 0; saveMeta(); sfx('tick'); }
        else if (!open || used >= sh.slots) { hg.msg = 1.2; sfx('bad', 1.3, .5); }
        else { slots[slots.indexOf(0)] = a.id; saveMeta(); sfx('wpn'); ringFx(ox + 11, y + 10, 4, 60, .25, rarCol(a.r)); }
      }
      y += h + 2;
    }
    if (!list.length) { wrapText(T('noArts'), cw - 8).forEach((ln, i) => text(ln, W / 2, y + 4 + i * 9, K['4'], 1)); y += 26; }
    hg.h = y + round(hg.sc) - top + 2;
    fxDraw();
    g.restore();
    if (hg.h > bot - top) {                                // scroll bar
      const bh = max(12, (bot - top) * (bot - top) / hg.h), by = top + (bot - top - bh) * hg.sc / (hg.h - (bot - top));
      g.fillStyle = K['2']; g.fillRect(ox + cw + 1, top, 2, bot - top);
      g.fillStyle = K['5']; g.fillRect(ox + cw + 1, round(by), 2, round(bh));
    }
    // ---- what the run starts with: the chosen ship plus everything fitted, in the same columns ----
    const st = loadoutStats(si), fy = H - 34;
    g.fillStyle = K['3']; g.fillRect(ox, fy - 2, cw, 1);
    if (hg.gm > 0) text(T(hg.gk), W / 2, fy + 1, K.i, 1);
    else if (hg.msg > 0) text(T(open ? 'full' : 'locked') + (open ? '' : sh.need), W / 2, fy + 1, K.i, 1);
    else { text('=', ox + 11, fy + 1, K.o); cols(fy + 1, [fmtMul(st.rate), fmtMul(st.dmg), fmtMul(st.rad), st.hull, fmtMul(st.luck), min(MAX_PERM_BARRELS, st.brl)], K.o); }
    const by2 = H - 19;
    if (button(ox, by2, 56, 15, T('back'), K.e, inp.pause)) { setScreen('title'); return; }
    if (open) { if (button(ox + 60, by2, cw - 60, 15, T('startBtn') + (RTL ? ' ◄' : ' ►'), K.b, inp.enter)) { meta.ship = si; saveMeta(); startRun(); } }
    else text(T('locked') + sh.need, ox + 60 + (cw - 60) / 2, by2 + 4, K.i, 1);
  },
};
