// ---------- math / random / noise ----------
const { sin, cos, abs, min, max, floor, ceil, round, sqrt, atan2, hypot, PI, sign, random, pow, exp } = Math;
const TAU = PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = t => t * t * (3 - 2 * t);
const rnd = (a = 1, b) => b === undefined ? random() * a : a + random() * (b - a);
const rndi = (a, b) => a + floor(random() * (b - a + 1));
const rsign = () => random() < .5 ? -1 : 1;
const pick = a => a[floor(random() * a.length)];
const chance = p => random() < p;

// small seeded generator (catalogues, planets, nebulae must be reproducible)
function mulberry(seed) {
  let a = seed >>> 0;
  const f = () => {
    a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
  f.i = (lo, hi) => lo + floor(f() * (hi - lo + 1));
  f.pick = arr => arr[floor(f() * arr.length)];
  return f;
}
function shuffle(a, r = random) {
  for (let i = a.length - 1; i > 0; i--) { const j = floor(r() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; }
  return a;
}
// drop every element flagged .dead, keeping order
function prune(arr) {
  let j = 0;
  for (let i = 0; i < arr.length; i++) { const o = arr[i]; if (!o.dead) arr[j++] = o; }
  arr.length = j;
}

function hash3(x, y, z, s) {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1440662683) + Math.imul(s, 1274126177) | 0;
  h = Math.imul(h ^ h >>> 13, 1274126177);
  return ((h ^ h >>> 16) >>> 0) / 4294967296;
}
function noise3(x, y, z, s) {
  const xi = floor(x), yi = floor(y), zi = floor(z);
  const xf = smooth(x - xi), yf = smooth(y - yi), zf = smooth(z - zi);
  const a = lerp(hash3(xi, yi, zi, s), hash3(xi + 1, yi, zi, s), xf);
  const b = lerp(hash3(xi, yi + 1, zi, s), hash3(xi + 1, yi + 1, zi, s), xf);
  const c = lerp(hash3(xi, yi, zi + 1, s), hash3(xi + 1, yi, zi + 1, s), xf);
  const d = lerp(hash3(xi, yi + 1, zi + 1, s), hash3(xi + 1, yi + 1, zi + 1, s), xf);
  return lerp(lerp(a, b, yf), lerp(c, d, yf), zf);
}
function fbm3(x, y, z, s, o = 3) {
  let v = 0, a = .5, f = 1, n = 0;
  for (let i = 0; i < o; i++) { v += a * noise3(x * f, y * f, z * f, s + i * 17); n += a; a *= .5; f *= 2; }
  return v / n;
}
// 4x4 ordered dither threshold, 0..1
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + .5) / 16);
const bayer = (x, y) => BAYER[(y & 3) * 4 + (x & 3)];

// ---- storage ----
// Three keys make up a player's profile (what the hangar holds, the best score, the pilot's name) and exist once per
// save slot. A slot exists only while it holds a profile: NEW GAME makes one, deleting it leaves no trace. Everything else (sound, language, where the cross sits, the top ten) belongs to the device.
// Slot 0 keeps the plain key names the game has always used, so a profile saved before slots existed IS slot 0:
// nothing is ever moved or copied, and there is no migration that could be interrupted half way.
const SLOTS = 5, SLOT_KEYS = ['meta', 'best', 'name', 'run'];      // run: the checkpoint of a run in flight (game/run.js)
let slot = 0;
const store = {
  key(k, s = slot) { return 'noid_' + (s && SLOT_KEYS.includes(k) ? 's' + s + '_' : '') + k; },
  get(k, d, s) { try { const v = localStorage.getItem(store.key(k, s)); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v, s) { try { localStorage.setItem(store.key(k, s), JSON.stringify(v)); } catch (e) { /* private mode */ } },
  del(k, s) { try { localStorage.removeItem(store.key(k, s)); } catch (e) { /* private mode */ } },
};
slot = clamp(store.get('slot', 0) | 0, 0, SLOTS - 1);
