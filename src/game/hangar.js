// ---------- hangar: the one screen before a run. Everything here survives between runs. ----------
// A ship is a container: hull, gun and how many artifacts it carries (slots). What the player prefers does not
// depend on the ship: artifacts are ONE list in the player's own order (meta.arts) and the ship takes the first
// `slots` of it; math guns are one ordered list too (meta.mg) and the first few go along. Changing ship only moves
// the cut line, nothing is ever picked again. The slot counts are the price of the other numbers: no ship is at
// least as good as another in hull, rate, damage, barrels and slots all at once (tools/loadout.mjs checks it).
// Artifacts come out of boss capsules; each carries one to five stats that can be compared.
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
  { n: ['TITAN', 'ТИТАН'], d: ['HUGE, TOUGH, TWO BARRELS', 'ОГРОМНЫЙ, КРЕПКИЙ, ДВА СТВОЛА'], hull: 260, wide: 1.45, rate: .9, dmg: 1.2, slots: 1, barrels: 2, need: 22, c: '5', m: '9c a4 b5 f6' },
  { n: ['PHANTOM', 'ФАНТОМ'], d: ['FAST AND DEADLY', 'БЫСТРЫЙ И СМЕРТОНОСНЫЙ'], hull: 90, wide: 1.05, rate: 1.35, dmg: 1.3, slots: 2, barrels: 2, need: 26, c: 'i', m: '93 a5 bi fj' },
  { n: ['ZENITH', 'ЗЕНИТ'], d: ['THE BEST OF EVERYTHING', 'ЛУЧШЕЕ ВО ВСЁМ'], hull: 150, wide: 1.2, rate: 1.25, dmg: 1.25, slots: 2, barrels: 3, need: 30, c: '7', m: '95 a6 b7 fo' },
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

// the profile in the active save slot; read again whenever the slot changes.
// A save outlives the build that wrote it, in both directions: every field this build knows is read with a default
// and put right in place (never reset), and whatever it does not know (a field of a newer build, met when a cached
// older page loads) is carried along untouched instead of being dropped at the next write.
let meta;
function loadMeta() {
  const m0 = store.get('meta', null), m = m0 && typeof m0 == 'object' && !Array.isArray(m0) ? m0 : {};
  let arts = Array.isArray(m.arts) ? m.arts : [];
  if (Array.isArray(m.eq)) {      // saves from before v0.33 fitted artifacts ship by ship: what the current ship wore goes first, the rest by rarity
    const worn = (Array.isArray(m.eq[m.ship | 0]) ? m.eq[m.ship | 0] : []).filter(v => v), at = a => { const i = worn.indexOf(a.id); return i < 0 ? 99 : i; };
    arts = arts.slice().sort((a, b) => at(a) - at(b) || b.r - a.r || a.id - b.id);
  }
  meta = { ...m, ship: m.ship | 0, arts, nid: m.nid || 1, cleared: m.cleared | 0,
    mg: Array.isArray(m.mg) ? m.mg : ['d2'], mag: m.mag && typeof m.mag == 'object' ? m.mag : {}, coins: m.coins | 0, zeroed: m.zeroed | 0, ringSeen: m.ringSeen | 0, lk: m.lk | 0, hullSeen: m.hullSeen | 0, sk: skLoad(m.sk, m),
    pz: { s: +(m.pz && m.pz.s) || 0, a: m.pz && m.pz.a && typeof m.pz.a == 'object' ? m.pz.a : {}, h: m.pz && Array.isArray(m.pz.h) ? m.pz.h : [], n: m.pz && m.pz.n | 0, ok: m.pz && m.pz.ok | 0 } };      // rescue puzzles: skill, per-kind correction, recent kinds, asked, solved
  delete meta.eq;
  if (!m.sk && meta.zeroed) skSeen();                 // a pilot from before the skill model has met these kinds already
  if (typeof ddInit == 'function') ddInit(meta);
}
loadMeta();
function saveMeta() { store.set('meta', meta); }
const shipOpen = si => meta.cleared >= SHIPS[si].need;
// most languages put the noun first ('CORE OF HASTE'); a translation may swap the two with the key '@art': '{1} {0}'
const artName = a => (DICT && DICT.get('@art') || '{0} {1}').replace('{0}', Lp(ART_NOUN[a.t])).replace('{1}', Lp(ART_OF[a.k]));
const statText = (k, v) => Lp(STAT[k]) + ' +' + v + STAT[k][2];
const listMove = (arr, from, to) => { arr.splice(to, 0, arr.splice(from, 1)[0]); };
// what a ship takes along: the first `slots` artifacts of the player's list
const artsTaken = (si = meta.ship) => meta.arts.slice(0, SHIPS[si].slots);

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
// A find lands right under the cut line of the current ship: on board while there is room, otherwise first in
// line at home. Returns false when the hold is full of better things.
function addArtifact(a) {
  const n = SHIPS[meta.ship].slots;
  if (meta.arts.length >= ART_CAP) {
    let wi = -1;
    meta.arts.forEach((q, i) => { if (i >= n && (wi < 0 || q.r < meta.arts[wi].r)) wi = i; });
    if (wi < 0 || meta.arts[wi].r >= a.r) return false;
    meta.arts.splice(wi, 1);
  }
  meta.arts.splice(min(n, meta.arts.length), 0, a);
  saveMeta();
  return true;
}
// ship + the artifacts it takes -> the numbers a run starts with
function loadoutStats(si = meta.ship) {
  const sh = SHIPS[si], t = { rate: 0, dmg: 0, rad: 0, hull: 0, luck: 0, brl: 0 };
  for (const a of artsTaken(si)) for (const k in a.s) t[k] += a.s[k];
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
// a ship drawn hw wide to each side of cx
function shipPic(i, cx, py, hw, a = 1) {
  const sx = i || '', c = SP['padCap' + sx], m = SP['padM' + sx], pc = SP['padC' + sx];
  g.globalAlpha = a;
  g.drawImage(ATLAS, m.x, m.y, 1, 7, cx - hw + 6, py, 2 * hw - 12, 7);
  g.drawImage(ATLAS, c.x, c.y, 6, 7, cx - hw, py, 6, 7);
  g.drawImage(ATLAS, c.x + 6, c.y, 6, 7, cx + hw - 6, py, 6, 7);
  g.drawImage(ATLAS, pc.x, pc.y, pc.w, pc.h, cx - 4, py - 2, pc.w, pc.h);
  g.globalAlpha = 1;
}

// ---- the hangar screen ----
// Top: the ships in a strip that slides sideways; tap one to take it. Under it the chosen ship in numbers.
// Below, one scrolling list: math guns, then artifacts, each in the player's order with a cut line after what
// goes along. Grab a row by its left end (the grip, the label or the tile) and drag it to reorder; a tap on a row
// sends it across the line. All rows share the same six stat columns, so anything can be compared down a column.
let hg = null;
const fmtMul = v => (v < 1 ? ('' + +v.toFixed(2)).slice(1) : '' + +v.toFixed(2));      // 1.3, 1.15, .85
const HG_GRAB = 30;             // width of the handle at the left end of a row
SCR.hangar = {
  // With { offer } it is the stop before a round: only the guns, the ones the round's tasks call for pinned on top.
  enter(arg) {
    const rd = arg && arg.offer || null;
    if (!rd && !shipOpen(meta.ship)) meta.ship = 0;
    mgReq = rd ? rd.req || [] : [];
    hg = { ship: meta.ship, sc: 0, h: 0, sx: -1, sure: 0, gm: 0, gk: '', drag: null, rd };
    bgWarpT = .1; fxs.tint = [1, 1, 1];
    if (typeof musicMode == 'function') musicMode('menu');
  },
  frame(dt) { fxStep(dt); if (hg.gm > 0) hg.gm -= dt; },
  mir: 1,
  draw() {
    bgDraw();
    dim(.4);
    const rd = hg.rd, cw = UI.W, ox = uiX(), top = rd ? 38 : 87, by2 = uiFoot(), bot = by2 - UI.G - 13, si = hg.ship, sh = SHIPS[si], open = shipOpen(si);
    const colX = k => ox + 28 + k * 24 + 12;              // centre of stat column k
    const cols = (y, vals, col) => vals.forEach((v, k) => { if (v !== '') text(v, colX(k), y, col, 1); else { g.fillStyle = K['3']; g.fillRect(colX(k) - 1, y + 3, 2, 1); } });
    const say = k => { hg.gk = k; hg.gm = 1.4; sfx('bad', 1.3, .5); };
    textS(rd ? T('round') + ' ' + roundN : T('hangar'), W / 2, 4, K.o, 1, 2);
    if (rd) text(T(TYPE_KEY[rd.type]) + ' ' + rd.id, W / 2, 23, K[TYPE_COL[rd.type]], 1);
    // a drag that has lost its finger is over; if it went anywhere, the release is not a tap
    if (hg.drag && !ptrs.has(hg.drag.pid)) { if (hg.drag.mv) inp.tap = null; saveMeta(); hg.drag = null; }
    const d = hg.drag, down = [...ptrs.values()];
    const px = x => MIR ? W - x : x;                      // a pointer's x in the layout as drawn (mirrored for right-to-left)

    if (!rd) {
    // ---- ships: a strip that slides sideways ----
    const shown = shipsShown(), tw = 34, th = 27, sy0 = 22, pitch = tw + 2, sw = shown * pitch - 2, smax = max(0, sw - cw);
    if (hg.sx < 0) hg.sx = si * pitch - (cw - tw) / 2;          // first frame: the chosen ship in the middle
    hg.sx = clamp(hg.sx - (!d && down.some(r => r.y0 >= sy0 && r.y0 < sy0 + th) ? (MIR ? -inp.sx : inp.sx) : 0), 0, smax);
    const x0 = ox + max(0, round((cw - sw) / 2)) - round(hg.sx);
    g.save(); g.beginPath(); g.rect(ox, sy0 - 1, cw, th + 2); g.clip();
    for (let i = 0; i < shown; i++) {
      // open ships in full; the first locked one dimmed with a lock; the one after it only as a silhouette
      const s = SHIPS[i], op = shipOpen(i), fog = !op && i > 0 && !shipOpen(i - 1), sel = i == si, x = x0 + i * pitch, cx = x + tw / 2;
      if (x + tw > ox && x < ox + cw) {
        panel(x, sy0, tw, th, sel ? K['7'] : op ? K['4'] : K['3'], sel ? K['2'] : K['1']);
        shipPic(i, cx, sy0 + 5, round(min(14, 10 * s.wide)), op ? 1 : fog ? .12 : .4);
        if (op) { g.fillStyle = K[s.c]; for (let k = 0; k < s.slots; k++) g.fillRect(cx - s.slots * 2 + k * 4, sy0 + 18, 3, 3); }      // one pip per slot
        else { g.globalAlpha = fog ? .5 : 1; spr('lock', cx, sy0 + 19); g.globalAlpha = 1; }
        if (sel) { g.fillStyle = K[s.c]; g.fillRect(x + 3, sy0 + th - 3, tw - 6, 1); glow(cx, sy0 + 8, 12, K[s.c], .3); }
        if (!d && !fog && inp.tap && px(inp.tap.x) >= ox && px(inp.tap.x) < ox + cw && tapped(x, sy0, tw, th)) { hg.ship = i; hg.sure = 0; sfx('tick'); }
      }
    }
    g.restore();
    // ---- the chosen ship in numbers, under the column heads the artifact rows use ----
    STAT_KEYS.forEach((k, i) => spr(ART_ICON[k], colX(i), 56));
    {
      const y = 63, h = 20, col = K[sh.c], taken = artsTaken(si);
      panel(ox, y, cw, h, open ? K['5'] : K['3'], K['1']);
      shipPic(si, ox + 21, y + 2, round(min(18, 14 * sh.wide)), open ? 1 : .4);
      text(Lp(sh.n), ox + 44, y + 2, open ? col : K.t);
      if (open) {
        // slots: one square each, filled where an artifact rides
        for (let k = 0; k < sh.slots; k++) { const a = taken[k], qx = ox + cw - 5 - (sh.slots - k) * 7; g.fillStyle = a ? rarCol(a.r) : K['4']; g.fillRect(qx, y + 3, 5, 5); if (!a) { g.fillStyle = K['1']; g.fillRect(qx + 1, y + 4, 3, 3); } }
        cols(y + 11, [fmtMul(sh.rate), fmtMul(sh.dmg), '', sh.hull, '', sh.barrels], K.v);
      } else { spr('lock', ox + cw - 9, y + 6); text(T('locked') + sh.need, ox + 44, y + 11, K.i); }
    }
    }
    g.fillStyle = K['3']; g.fillRect(ox, top - 2, cw, 1);

    // ---- the list: scroll by drag, wheel or arrow keys; a drag that began on a handle moves that row instead ----
    const offList = down.some(r => r.y0 < top || r.y0 >= bot);
    hg.sc = clamp(hg.sc - (d || offList ? 0 : inp.sy) + inp.ky * 170 * frameDt, 0, max(0, hg.h - (bot - top)));
    const tp = !d && inp.tap && inp.tap.y >= top && inp.tap.y < bot;       // taps count only inside the list window
    const dn = !d && inp.down && inp.down.y >= top && inp.down.y < bot ? inp.down : null;
    g.save(); g.beginPath(); g.rect(0, top, W, bot - top); g.clip();
    let y = top + 2 - round(hg.sc);
    const seen = h => y + h > top && y < bot;
    if (d) d.slots = [];
    // a row that can be moved: remember where its place is while one of its kind is dragged, start a drag on its handle
    const place = (sec, id, h) => {
      if (d && d.sec == sec) d.slots.push(y);
      if (dn && !hg.drag && px(dn.x) >= ox - 4 && px(dn.x) < ox + HG_GRAB && dn.y >= y && dn.y < y + h) hg.drag = { sec, id, pid: dn.id, oy: dn.y - y, h, mv: 0, slots: [] };
    };
    const grip = (x, y0, h, col) => { g.fillStyle = col; for (let k = 0; k < 3; k++) g.fillRect(x, y0 + (h >> 1) - 5 + k * 4, 2, 2); };
    const hole = (y0, h) => panel(ox, y0, cw, h, K['3'], null);      // where the dragged row will land
    // the cut line: what is above goes along
    const cut = (n, col) => {
      if (seen(9)) {
        const lab = '▲ ' + T('slots') + ' ' + n + ' ▲', lw = textW(lab) + 8, lx = round(ox + (cw - lw) / 2);
        g.fillStyle = col; for (let x = ox + 1; x < ox + cw - 3; x += 5) if (x + 3 < lx || x > lx + lw) g.fillRect(x, y + 3, 3, 1);
        text(lab, ox + cw / 2, y, col, 1);
      }
      y += 10;
    };

    // ---- the pilot of this save, and a way to rename them ----
    if (!rd) {
      const nm = store.get('name', '') || T('pilot') + ' ' + (slot + 1), bw = textW(T('rename')) + 10;
      hg.ren = [ox + cw - bw / 2, y + 6];
      if (seen(13)) { text(T('pilot'), ox + 2, y + 3, K['5']); text(nm, ox + 6 + textW(T('pilot')), y + 3, K[sh.c]); text(T('rename'), ox + cw - bw / 2, y + 3, btnFrame(ox + cw - bw, y, bw, UI.HS, B_PLAIN), 1); }
      if (tp && tapped(ox + cw - bw, y, bw, 13)) { sfx('click'); g.restore(); setScreen('rename'); return; }
      y += 17;
    }
    // ---- math guns: earned by zeroing numbers. Pinned on top: the fixed two and, before a round, the ones its
    // tasks call for (★). Under them the player's own order, of which the first few fill the places that remain.
    const ord = mgOrder(), rq = mgReq.filter(id => !MG_FIXED.includes(id)), pins = [...MG_FIXED, ...rq], mvl = ord.filter(id => !rq.includes(id));
    const cap = MG_SLOTS - pins.length, gMove = mvl.length > 1;
    // the movable part back into meta.mg: a pinned gun the player owns keeps its place in the order
    const gSet = () => { const out = mvl.slice(); ord.forEach((id, i) => { if (rq.includes(id)) out.splice(min(i, out.length), 0, id); }); meta.mg = out; saveMeta(); };
    text(T('mguns') + ' ' + min(pins.length + mvl.length, MG_SLOTS) + '/' + MG_SLOTS, ox + 2, y, K['5']);
    text(meta.coins + ' ¤', ox + cw - 2, y, K.o, 2);
    y += 10;
    const gunRow = (q, y0, on, op, fog, mv, pin) => {
      const h = 18, c = K[q.c], bx = ox + cw - 40, full = mgMag(q) >= MAG_MAX, price = mgPrice(q), can = !full && meta.coins >= price, own = mgOpen(q);
      panel(ox, y0, cw, h, pin ? K.o : on ? K.r : op ? K['4'] : K['3'], on ? K['2'] : K['1']);
      if (mv) grip(ox + 2, y0, h, on ? K.r : K['5']);
      g.globalAlpha = op ? 1 : fog ? .25 : .5;
      { const lab = fog ? '?' : mgLabel(q), big = textW(lab) <= 12; text(lab, ox + 7, y0 + (big ? 2 : 5), c, 0, big ? 2 : 1); }
      g.globalAlpha = 1;
      if (op) {
        text(T('mgRl') + q.rl + T('sec'), ox + 34, y0 + 2, on ? K.v : K.u);
        for (let k = 0; k < MAG_MAX; k++) { g.fillStyle = k < mgMag(q) ? c : K['3']; g.fillRect(ox + 34 + k * 4, y0 + 12, 3, 3); }
        if (pin) text('★', own ? bx - 6 : bx + 18, y0 + 6, K.o, 1);      // the round's task calls for it; not earned yet: lent
        if (own && full) text('MAX', bx + 18, y0 + 6, K['5'], 1);
        else if (own) { panel(bx, y0 + 3, 37, 12, can ? K.o : K['4'], K['1']); text('+' + price + ' ¤', bx + 19, y0 + 5, can ? K.o : K['4'], 1); }
      } else {
        g.globalAlpha = fog ? .5 : 1; spr('lock', ox + cw - 9, y0 + 9); g.globalAlpha = 1;
        text(fog ? '???' : T('mgNeed') + (meta.zeroed | 0) + '/' + q.need, ox + 34, y0 + 6, fog ? K['4'] : K.i);
      }
    };
    [...pins, ...mvl].forEach((id, k) => {
      if (k == MG_SLOTS) cut(MG_SLOTS, K.r);
      const q = mgDef(id), j = k - pins.length, h = 18, bx = ox + cw - 40, full = mgMag(q) >= MAG_MAX;
      if (j >= 0 && gMove) place('g', id, h);
      if (seen(h)) { if (d && d.sec == 'g' && d.id == id) hole(y, h); else gunRow(q, y, k < MG_SLOTS, true, false, j >= 0 && gMove, j < 0 && k >= MG_FIXED.length); }
      if (tp && !full && mgOpen(q) && tapped(bx, y, 40, h)) { if (mgBuyMag(q)) { sfx('wpn'); ringFx(bx + 18, y + 9, 4, 60, .25, K.o); } else say('noCoins'); }
      else if (tp && tapped(ox, y, cw, h)) {
        if (j < 0) say('mgFixed');
        else if (mvl.length <= cap) sfx('tick');           // everything fits: nothing to choose
        else { listMove(mvl, j, j < cap ? cap : cap - 1); gSet(); if (j < cap) sfx('tick'); else { sfx('wpn'); ringFx(ox + 16, y + 9, 4, 60, .25, K[q.c]); } }
      }
      y += h + 2;
    });
    // the same reveal as the ships: the next gun with what it takes, the one after as a shadow
    if (!rd) MG.filter(q => q.need < 500 && !mgOpen(q)).slice(0, SHIP_AHEAD).forEach((q, k) => {
      if (seen(18)) gunRow(q, y, false, false, k > 0, false);
      if (tp && tapped(ox, y, cw, 18)) sfx('bad', 1.3, .5);
      y += 20;
    });

    // ---- artifacts: the player's own order; the ship takes the first `slots` ----
    y += 3;
    const arts = rd ? [] : meta.arts, N = sh.slots, aMove = arts.length > 1;      // what rides is settled for the whole run
    if (!rd) {
      text(T('arts') + ' ' + arts.length + '/' + ART_CAP, ox + 2, y, K['5']);
      text(T('slots') + ' ' + min(N, arts.length) + '/' + N, ox + cw - 2, y, arts.length >= N ? K.n : K.u, 2);
      y += 10;
    }
    const artRow = (a, y0, on, mv) => {
      const col = rarCol(a.r);
      panel(ox, y0, cw, 21, on ? K.r : K['3'], on ? K['2'] : K['1']);
      if (mv) grip(ox + 2, y0, 21, on ? K.r : K['5']);
      artTile(a, ox + 6, y0 + 2, false);
      text(artName(a), ox + 27, y0 + 2, col);
      if (!on) text('×', ox + cw - 10, y0 + 2, hg.sure == a.id ? K.i : K['4']);      // scrap (tap twice)
      cols(y0 + 12, STAT_KEYS.map(k => a.s[k] ? '+' + a.s[k] : ''), on ? K['7'] : K.v);
    };
    arts.slice().forEach((a, i) => {
      if (i == N) cut(N, K[sh.c]);
      const h = 21, on = i < N;
      if (aMove) place('a', a.id, h);
      if (seen(h)) { if (d && d.sec == 'a' && d.id == a.id) hole(y, h); else artRow(a, y, on, aMove); }
      if (tp && !on && tapped(ox + cw - UI.T, y, UI.T, h)) {
        if (hg.sure != a.id) { hg.sure = a.id; sfx('tick'); }
        else { arts.splice(arts.indexOf(a), 1); hg.sure = 0; saveMeta(); sfx('brk'); }
      } else if (tp && tapped(ox, y, cw, h)) {
        hg.sure = 0;
        if (arts.length <= N) sfx('tick');                 // everything fits: nothing to choose
        else { listMove(arts, arts.indexOf(a), on ? N : N - 1); saveMeta(); if (on) sfx('tick'); else { sfx('wpn'); ringFx(ox + 14, y + 10, 4, 60, .25, rarCol(a.r)); } }
      }
      y += h + 2;
    });
    if (!rd && !arts.length) { wrapText(T('noArts'), cw - 8).forEach((ln, i) => text(ln, W / 2, y + 4 + i * 9, K['4'], 1)); y += 26; }
    hg.h = y + round(hg.sc) - top + 2;
    // ---- the row under the finger: it floats, the others make room at once ----
    if (d) {
      const r = ptrs.get(d.pid), arr = d.sec == 'a' ? arts : mvl, from = arr.findIndex(v => (d.sec == 'a' ? v.id : v) == d.id);
      if (!r || from < 0) hg.drag = null;
      else {
        const fy = clamp(r.y - d.oy, top - 6, bot - d.h + 6);
        let to = from, best = 1e9;
        d.slots.forEach((sy, i) => { const q = abs(sy - fy); if (q < best) { best = q; to = i; } });
        if (r.mv > 6) d.mv = 1;
        if (to != from) { listMove(arr, from, to); if (d.sec == 'g') gSet(); d.mv = 1; sfx('tick'); }
        g.globalAlpha = .92;
        if (d.sec == 'a') artRow(arr[to], fy, to < N, true); else gunRow(mgDef(d.id), fy, to < cap, true, false, true);
        g.globalAlpha = 1;
        panel(ox - 1, fy - 1, cw + 2, d.h + 2, K['7'], null);
        if (r.y < top + 16) hg.sc = max(0, hg.sc - 110 * frameDt); else if (r.y > bot - 16) hg.sc = min(max(0, hg.h - (bot - top)), hg.sc + 110 * frameDt);      // near an edge the list rolls on
      }
    }
    fxDraw();
    g.restore();
    if (hg.h > bot - top) {                                // scroll bar
      const bh = max(12, (bot - top) * (bot - top) / hg.h), by = top + (bot - top - bh) * hg.sc / (hg.h - (bot - top));
      g.fillStyle = K['2']; g.fillRect(ox + cw + 1, top, 2, bot - top);
      g.fillStyle = K['5']; g.fillRect(ox + cw + 1, round(by), 2, round(bh));
    }
    // ---- what the run starts with: the chosen ship plus everything it takes, in the same columns ----
    const st = loadoutStats(si), fy = bot + 3;
    g.fillStyle = K['3']; g.fillRect(ox, fy - 2, cw, 1);
    if (hg.gm > 0) text(T(hg.gk), W / 2, fy + 1, K.i, 1);
    else if (!rd) { text('=', ox + 11, fy + 1, K.o); cols(fy + 1, [fmtMul(st.rate), fmtMul(st.dmg), fmtMul(st.rad), st.hull, fmtMul(st.luck), min(MAX_PERM_BARRELS, st.brl)], K.o); }
    if (rd) { if (footBar(null, [T('startBtn') + (RTL ? ' ◄' : ' ►'), inp.enter]) == 'go') startRound(rd); return; }
    const r = footBar([T('back'), inp.pause], [open ? T('startBtn') + (RTL ? ' ◄' : ' ►') : T('locked') + sh.need, open && inp.enter, B_MAIN, !open]);
    if (r == 'back') { setScreen('title'); return; }
    if (r == 'go' && open) { meta.ship = si; saveMeta(); startRun(); }
  },
};
