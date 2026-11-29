// ---------- text: a 5x7 proportional pixel font (latin, cyrillic, digits, icons), accents built on top of it,
// and the system font for every script the pixel font does not have ----------
const FONT_SRC = `
>ABCDEFGHIJKLM
.###. ####. .###. ####. ##### ##### .###. #...# ### ..### #...# #.... #...#
#...# #...# #...# #...# #.... #.... #...# #...# .#. ...#. #..#. #.... ##.##
#...# #...# #.... #...# #.... #.... #.... #...# .#. ...#. #.#.. #.... #.#.#
##### ####. #.... #...# ####. ####. #.### ##### .#. ...#. ##... #.... #.#.#
#...# #...# #.... #...# #.... #.... #...# #...# .#. ...#. #.#.. #.... #...#
#...# #...# #...# #...# #.... #.... #...# #...# .#. #..#. #..#. #.... #...#
#...# ####. .###. ####. ##### #.... .###. #...# ### .##.. #...# ##### #...#
>NOPQRSTUVWXYZ
#...# .###. ####. .###. ####. .#### ##### #...# #...# #...# #...# #...# #####
##..# #...# #...# #...# #...# #.... ..#.. #...# #...# #...# #...# #...# ....#
#.#.# #...# #...# #...# #...# #.... ..#.. #...# #...# #...# .#.#. .#.#. ...#.
#..## #...# ####. #...# ####. .###. ..#.. #...# #...# #.#.# ..#.. ..#.. ..#..
#...# #...# #.... #.#.# #.#.. ....# ..#.. #...# #...# #.#.# .#.#. ..#.. .#...
#...# #...# #.... #..#. #..#. ....# ..#.. #...# .#.#. ##.## #...# ..#.. #....
#...# .###. #.... .##.# #...# ####. ..#.. .###. ..#.. #...# #...# ..#.. #####
>0123456789
.###. ..#.. .###. ####. ...#. ##### .###. ##### .###. .###.
#...# .##.. #...# ....# ..##. #.... #.... ....# #...# #...#
#..## ..#.. ....# ....# .#.#. ####. #.... ...#. #...# #...#
#.#.# ..#.. ...#. .###. #..#. ....# ####. ..#.. .###. .####
##..# ..#.. ..#.. ....# ##### ....# #...# ..#.. #...# ....#
#...# ..#.. .#... ....# ...#. #...# #...# ..#.. #...# ....#
.###. .###. ##### ####. ...#. .###. .###. ..#.. .###. .###.
>БГДЖЗИЙЛПУФЦЧ
##### ##### ..##. #.#.# .###. #...# .#.#. ..### ##### #...# ..#.. #..#. #...#
#.... #.... .#.#. #.#.# #...# #...# ..#.. .#..# #...# #...# .###. #..#. #...#
#.... #.... .#.#. .###. ....# #..## #...# .#..# #...# #...# #.#.# #..#. #...#
####. #.... .#.#. ..#.. ..##. #.#.# #..## .#..# #...# .#### #.#.# #..#. .####
#...# #.... .#.#. .###. ....# ##..# #.#.# .#..# #...# ....# #.#.# #..#. ....#
#...# #.... ##### #.#.# #...# #...# ##..# .#..# #...# #...# .###. ##### ....#
####. #.... #...# #.#.# .###. #...# #...# #...# #...# .###. ..#.. ....# ....#
>ШЩЪЫЬЭЮЯ
#.#.# #.#.#. ##... #...# #.... .###. #..#. .####
#.#.# #.#.#. .#... #...# #.... #...# #.#.# #...#
#.#.# #.#.#. .#... #...# #.... ....# #.#.# #...#
#.#.# #.#.#. .###. ##..# ####. ..### ###.# .####
#.#.# #.#.#. .#..# #.#.# #...# ....# #.#.# ..#.#
#.#.# ###### .#..# #.#.# #...# #...# #.#.# .#..#
##### .....# .###. ##..# ####. .###. #..#. #...#
>.,:!?-+/%()'=
. .. . # .###. .... ..... ....# ##..# .# #. # ....
. .. . # #...# .... ..#.. ....# ##.#. #. .# # ....
. .. # # ....# .... ..#.. ...#. ...#. #. .# . ####
. .. . # ...#. #### ##### ..#.. ..#.. #. .# . ....
. .. . # ..#.. .... ..#.. .#... .#... #. .# . ####
. .# # . ..... .... ..#.. #.... .#.## #. .# . ....
# #. . # ..#.. .... ..... #.... #..## .# #. . ....
>×♥★☠►◄▲▼•<>_*#"»
..... .#.#. ..#.. .###. #.... ....# ..... ..... ... ...# #... ..... ..... .#.#. #.# .....
#...# ##### ..#.. ##### ##... ...## ..#.. ..... ... ..#. .#.. ..... #.#.# ##### #.# #.#..
.#.#. ##### ##### #.#.# ###.. ..### ..#.. ##### .#. .#.. ..#. ..... .###. .#.#. ... .#.#.
..#.. ##### .###. ##### ####. .#### .###. .###. ### #... ...# ..... ##### .#.#. ... ..#.#
.#.#. .###. .###. .###. ###.. ..### .###. .###. .#. .#.. ..#. ..... .###. ##### ... .#.#.
#...# ..#.. #...# .#.#. ##... ...## ##### ..#.. ... ..#. .#.. ..... #.#.# .#.#. ... #.#..
..... ..... ..... ..... #.... ....# ..... ..#.. ... ...# #... ##### ..... ..... ... .....
>÷¤°≤≥
..... ..... .#. ...## ##...
..#.. .###. #.# .##.. ..##.
..... #.### .#. #.... ....#
##### ##### ... .##.. ..##.
..... ##### ... ...## ##...
..#.. .###. ... ..... .....
..... ..... ... ##### #####
>ЄҐ¿¡
.###. ....# ..#.. #
#...# ##### ..... .
#.... #.... ..#.. #
###.. #.... .#... #
#.... #.... #.... #
#...# #.... #...# #
.###. #.... .###. #
`;
// The atlas is 10 rows high: two rows above the 7-row letters for accents, one below for a cedilla.
const FONT = mkCanvas(1024, 10), GLY = {}, FG = FONT.getContext('2d');
let fontX = 0, fontTints = {};
{
  FG.fillStyle = '#fff';
  const L = FONT_SRC.split('\n').filter(s => s);
  for (let i = 0; i < L.length; i += 8) {
    const chars = [...L[i].slice(1)], rows = L.slice(i + 1, i + 8).map(r => r.split(' '));
    chars.forEach((ch, k) => {
      const w = rows[0][k].length;
      for (let y = 0; y < 7; y++) for (let c = 0; c < w; c++) if (rows[y][k][c] == '#') FG.fillRect(fontX + c, y + 2, 1, 1);
      GLY[ch] = { x: fontX, w };
      fontX += w + 1;
    });
  }
  // letters that share a shape with one already drawn
  const same = { 'А': 'A', 'В': 'B', 'Е': 'E', 'Ё': 'E', 'К': 'K', 'М': 'M', 'Н': 'H', 'О': 'O', 'Р': 'P', 'С': 'C', 'Т': 'T', 'Х': 'X', 'І': 'I', 'Ј': 'J', '’': "'", 'ʼ': "'", '‘': "'", '–': '-', '—': '-', '·': '•' };
  for (const k in same) GLY[k] = GLY[same[k]];
}
// accents, by Unicode combining mark: [row -2, row -1] for a 5-wide letter and for a narrow one; cedilla hangs below
const MARKS = {
  '́': ['...#.', '..#..', '..#', '.#.'], '̀': ['.#...', '..#..', '#..', '.#.'], '̂': ['..#..', '.#.#.', '.#.', '#.#'],
  '̃': ['.#..#', '#.##.', '.##', '##.'], '̈': ['.....', '.#.#.', '...', '#.#'], '̆': ['#...#', '.###.', '#.#', '.#.'],
  '̇': ['.....', '..#..', '...', '.#.'], '̧': 1,
};
// the glyph of a character: drawn, shared, or put together from a letter and its accents (Ñ = N + tilde, Ї = І + ¨)
function glyph(ch) {
  let gl = GLY[ch];
  if (gl !== undefined) return gl;
  gl = null;
  const d = ch.normalize('NFD'), base = GLY[d[0]];
  if (d.length > 1 && base && [...d.slice(1)].every(m => MARKS[m])) {
    const x = fontX, w = base.w, nar = w < 5 ? 2 : 0, ox = w == 4 ? 0 : (w - (nar ? 3 : 5)) >> 1;
    FG.drawImage(FONT, base.x, 0, w, 10, x, 0, w, 10);
    for (const m of d.slice(1)) {
      if (m == '̧') { FG.fillRect(x + (w >> 1), 9, 1, 1); continue; }
      for (let r = 0; r < 2; r++) [...MARKS[m][nar + r]].forEach((c, i) => { if (c == '#') FG.fillRect(x + ox + i, r, 1, 1); });
    }
    gl = { x, w }; fontX += w + 1; fontTints = {};
  }
  return GLY[ch] = gl;
}
function tinted(col) {
  let c = fontTints[col];
  if (!c) {
    c = fontTints[col] = mkCanvas(FONT.width, 10);
    const t = c.getContext('2d');
    t.drawImage(FONT, 0, 0);
    t.globalCompositeOperation = 'source-in';
    t.fillStyle = col; t.fillRect(0, 0, c.width, 10);
  }
  return c;
}

// ---- the system font ----
// A string with a character the pixel font cannot draw is split into runs: pixel runs (digits, formulas, icons,
// latin words) keep the pixel font and always read left to right; the rest is drawn with the system font, shaped
// by the browser (joined Arabic letters, Indic conjuncts, bidi). Runs are laid out right to left when the language
// is. So "12 ÷ 2 = 6" looks the same in every language, wherever it stands in a sentence.
// Those strings need more pixels than the 180-wide scene has: resize() makes the scene HR times finer while such a
// language is on (see gfx.js), and everything else is drawn as before, each art pixel HR x HR real ones.
const SYS_CACHE = new Map(), MEAS = mkCanvas(1, 1).getContext('2d');
let sysFont = '', sysEm = 8;
function textReset() {
  SYS_CACHE.clear();
  const fam = { zh: '"PingFang SC","Hiragino Sans GB","Noto Sans CJK SC","Noto Sans SC","Microsoft YaHei",', ja: '"Hiragino Sans","Hiragino Kaku Gothic ProN","Noto Sans CJK JP","Noto Sans JP","Yu Gothic",Meiryo,',
    ko: '"Apple SD Gothic Neo","Noto Sans CJK KR","Noto Sans KR","Malgun Gothic",', ar: '"Geeza Pro","Noto Naskh Arabic","Noto Sans Arabic","Segoe UI",Tahoma,' }[RTL ? 'ar' : LID] || '';
  sysFont = fam + 'system-ui,-apple-system,"Segoe UI","Noto Sans",Roboto,Arial,sans-serif';
  sysEm = RTL ? 9.5 : LID == 'zh' || LID == 'ja' || LID == 'ko' ? 9 : LID == 'vi' ? 8 : 8.5;
  MEAS.font = 'bold 100px ' + sysFont;
}
// neutral characters lean on a neighbour: 1 the run before, 2 the run after, 0 either (the sentence wins a tie)
const LEAN = { ' ': 0, '-': 0, '/': 0, "'": 0, '"': 0, '.': 1, ',': 1, ':': 1, '!': 1, '?': 1, ')': 1, '%': 1, '(': 2 };
function sysLayout(s) {
  let lay = SYS_CACHE.get(s);
  if (lay) return lay;
  if (SYS_CACHE.size > 600) SYS_CACHE.clear();
  const ch = [...s], n = ch.length, kind = ch.map(c => c in LEAN ? 0 : pixCh(c) ? 1 : 2);      // 0 neutral, 1 pixel, 2 system
  for (let i = 0; i < n; i++) if (!kind[i]) {
    let j = i; while (j < n && !kind[j]) j++;
    const a = i ? kind[i - 1] : 0, b = j < n ? kind[j] : 0;
    for (let q = i; q < j; q++) { const ln = LEAN[ch[q]]; kind[q] = !a ? b || 1 : !b ? a : a == b ? a : ln == 1 && q == i ? a : ln == 2 && q == j - 1 ? b : 2; }
    i = j - 1;
  }
  const runs = [];
  let w = 0;
  for (let i = 0; i < n;) {
    let j = i; while (j < n && kind[j] == kind[i]) j++;
    const t = ch.slice(i, j).join(''), px = kind[i] == 1, rw = px ? pixW(t) + 1 : MEAS.measureText(t).width * sysEm / 100;
    runs.push({ t, px, w: rw }); w += rw;
    i = j;
  }
  if (RTL) runs.reverse();
  SYS_CACHE.set(s, lay = { w: ceil(w), runs });
  return lay;
}
function pixW(s) {
  let w = 0;
  for (const ch of s) w += ch == ' ' ? 3 : (glyph(ch) || GLY['?']).w + 1;
  return w ? w - 1 : 0;
}
// does the pixel font have all of it?
// Vietnamese stacks two marks on a letter, which the pixel font cannot draw: there every letter goes to the system font
const pixCh = c => LID == 'vi' && /\p{L}/u.test(c) ? null : glyph(c);
function isPix(s) { for (const ch of s) if (ch != ' ' && !pixCh(ch)) return false; return true; }
function textW(s) {
  s = ('' + s).toUpperCase();
  return isPix(s) ? pixW(s) : sysLayout(s).w;
}
// the next text() may be no wider than this: a longer string is squeezed to fit (buttons, narrow cells)
let fitNext = 0;
function fit(w) { fitNext = w; }
function pixRun(G, f, s, x, y, sc) {
  for (const ch of s) {
    if (ch == ' ') { x += 3 * sc; continue; }
    const gl = glyph(ch) || GLY['?'];
    G.drawImage(f, gl.x, 0, gl.w, 10, x, y - 2 * sc, gl.w * sc, 10 * sc);
    x += (gl.w + 1) * sc;
  }
}
// al: 0 left, 1 centre, 2 right. Under a mirrored layout (mirOn) the anchor is mirrored with everything else,
// left and right swap, and the letters themselves stay the right way round.
function text(s, x, y, col = K.v, al = 0, sc = 1, G = g) {
  s = ('' + s).toUpperCase();
  const pix = isPix(s), lay = pix ? null : sysLayout(s), w = (pix ? pixW(s) : lay.w) * sc, mir = MIR && G == g;
  let fw = fitNext, k = 1;
  fitNext = 0;
  if (!fw && al == 1 && G == g && w > W - 4) fw = W - 4;       // a centred line never runs off the screen
  if (fw && w > fw) k = fw / w;
  if (mir) al = 2 - al;
  x = round(x); y = round(y);
  const xf = mir || k < 1;
  if (xf) { G.save(); G.translate(x, 0); G.scale(mir ? -k : k, 1); x = 0; }
  x = al == 1 ? x - w / 2 : al == 2 ? x - w : x;
  if (pix) pixRun(G, tinted(col), s, round(x), y, sc);
  else {
    G.font = 'bold ' + sysEm * sc + 'px ' + sysFont; G.textBaseline = 'middle'; G.textAlign = 'left'; G.direction = RTL ? 'rtl' : 'ltr'; G.fillStyle = col;
    for (const r of lay.runs) {
      if (r.px) pixRun(G, tinted(col), r.t, round(x), y, sc); else G.fillText(r.t, x, y + 3.7 * sc);
      x += r.w * sc;
    }
  }
  if (xf) G.restore();
}
// text with a 1px drop shadow
function textS(s, x, y, col = K.v, al = 0, sc = 1, sh = K['0']) {
  const f = fitNext;
  text(s, x + (MIR ? -sc : sc), y + sc, sh, al, sc);
  fitNext = f;
  text(s, x, y, col, al, sc);
}
// word-wrap helper: returns lines no wider than maxW. Chinese, Japanese and Thai have no spaces between words:
// they break between words where the browser can tell them apart, else between characters.
const NO_BREAK_BEFORE = /^[\s，。、！？：；）」』》,.!?:;)%]/;
function wrapText(s, maxW) {
  s = '' + s;
  const out = [], tight = LID == 'zh' || LID == 'ja' || LID == 'th';
  let toks = s.split(' '), cur = '';
  if (tight) {
    try { toks = [...new Intl.Segmenter(LID, { granularity: 'word' }).segment(s)].map(t => t.segment); }
    catch (e) { toks = s.match(/\P{M}\p{M}*/gu) || []; }
  }
  for (const w of toks) {
    const t = cur && !tight ? cur + ' ' + w : cur + w;
    if (textW(t) > maxW && cur && !NO_BREAK_BEFORE.test(w)) { out.push(cur.trim()); cur = w; } else cur = t;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}
