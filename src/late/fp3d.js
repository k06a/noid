// ---------- first-person 3D: fly a ship through the same sector, voxel world on a sparse voxel octree ----------
// The 2D simulation keeps running underneath: formations march, planets orbit, stations float, waves and bosses
// come and go. This mode lifts all of it into 3D (x -> X, y -> Z, plus an altitude per object), lets the player fly
// a ship among it in first person and shoot with five guns of its own. Enemy fire from the 2D sim is re-aimed in 3D.
//
// Rendering (WebGL 2, at the game's own art-pixel resolution, so it upscales with hard pixels like everything else):
//   * every voxel model (planets, stars, black holes, asteroid field, every enemy and station module extruded from
//     its sprite) is a sparse voxel octree in one shared node pool (an R32UI texture);
//   * each model is drawn as an oriented box whose fragment shader walks the octree (skip empty nodes, descend
//     into mixed ones) and writes its own depth, so models intersect correctly;
//   * stars, bullets, flashes and sparks are HDR (half-float target), then bloom, a soft tone curve, ordered
//     dither and a 16-level posterize give it the same pixel-art look as the rest of the game.
const S3 = 2;                                    // world units per 2D art pixel
const FP_STR = {
  btn: ['3D', '3D'], back: ['2D', '2D'], back2: ['BACK TO 2D', 'НАЗАД В 2D'], noGl: ['3D NEEDS WEBGL 2', '3D ТРЕБУЕТ WEBGL 2'],
  zone: ['RETURN TO THE ZONE', 'ВЕРНИСЬ В ЗОНУ'], left: ['TARGETS', 'ЦЕЛИ'], click: ['CLICK TO TAKE THE STICK', 'КЛИКНИ, ЧТОБЫ ВЗЯТЬ ШТУРВАЛ'],
  pulse: ['PULSE', 'ИМПУЛЬС'], scatter: ['SCATTER', 'ДРОБЬ'], plasma: ['PLASMA', 'ПЛАЗМА'], missile: ['MISSILES', 'РАКЕТЫ'], rail: ['RAILGUN', 'РЕЛЬСА'],
  k1: ['MOUSE - AIM   W/S - THRUST', 'МЫШЬ - ПРИЦЕЛ   W/S - ТЯГА'], k2: ['CLICK/SPACE - FIRE   1-5 - GUNS', 'КЛИК/ПРОБЕЛ - ОГОНЬ   1-5 - ПУШКИ'],
  k3: ['SHIFT - BOOST   Q/E - ROLL   V - 2D', 'SHIFT - ФОРСАЖ   Q/E - КРЕН   V - 2D'],
  t1: ['DRAG - STEER', 'ВЕДИ ПАЛЬЦЕМ - РУЛЬ'], t2: ['HOLD FIRE  -  TAP GUN TO SWITCH', 'ДЕРЖИ ОГОНЬ  -  ПУШКА: СМЕНА'],
  warp: ['EVENT HORIZON', 'ГОРИЗОНТ СОБЫТИЙ'], warp2: ['THROWN OUT THE FAR SIDE', 'ВЫБРОШЕН С ДРУГОЙ СТОРОНЫ'],
  en: ['NRG', 'ЭН'], m: ['M', 'М'], boost: ['BOOST', 'ФОРС'], gun: ['GUN', 'ПУШКА'],
};
const T3 = k => FP_STR[k] ? Lp(FP_STR[k]) : k;

// ---- guns: rate (shots/s), speed (units/s), damage, energy per shot ----
const FPW = [
  { id: 'pulse', icon: 'i_pulse', rate: 9, spd: 430, dmg: 1, en: 1.3, col: [.5, 3.2, 3.6], snd: 'shot' },
  { id: 'scatter', icon: 'i_cluster', rate: 1.9, spd: 360, dmg: .7, en: 7, n: 9, col: [4, 1.6, .4], snd: 'spread' },
  { id: 'plasma', icon: 'i_plasma', rate: 2.3, spd: 230, dmg: 4, en: 8, splash: 20, col: [3.4, .9, 5], snd: 'plasma' },
  { id: 'missile', icon: 'i_rocket', rate: 1.5, spd: 150, dmg: 6, en: 10, splash: 24, col: [5, 3.5, 2], snd: 'missile' },
  { id: 'rail', icon: 'i_rail', rate: .85, spd: 0, dmg: 9, en: 20, col: [2.4, 3.4, 6], snd: 'rail' },
];

// ---------- vector helpers (plain arrays) ----------
const v3 = (x = 0, y = 0, z = 0) => [x, y, z];
const vadd = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const vsub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const vmul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const vdot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const vcross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const vlen = a => hypot(a[0], a[1], a[2]);
const vnorm = a => { const l = vlen(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const vmad = (a, b, s) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
// rotate v around unit axis k by angle a (Rodrigues)
function vrot(v, k, a) {
  const c = cos(a), s = sin(a), d = vdot(k, v) * (1 - c), x = vcross(k, v);
  return [v[0] * c + x[0] * s + k[0] * d, v[1] * c + x[1] * s + k[1] * d, v[2] * c + x[2] * s + k[2] * d];
}
// quaternion (x,y,z,w) from yaw about Y then pitch about local X
function qYP(yaw, pitch) {
  const cy = cos(yaw / 2), sy = sin(yaw / 2), cp = cos(pitch / 2), sp = sin(pitch / 2);
  return [cy * sp, sy * cp, -sy * sp, cy * cp];
}
function qAxis(ax, a) { const s = sin(a / 2); return [ax[0] * s, ax[1] * s, ax[2] * s, cos(a / 2)]; }
function qMul(a, b) {
  return [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
}
const rgbOf = ch => PRGB[PCH.indexOf(ch)] || PRGB[7];
const hdr = (ch, k) => rgbOf(ch).map(v => pow(v / 255, 2.2) * k);

// ---------- sparse voxel octree pool ----------
// node i = 8 uint32 slots at [i*8 .. i*8+7], child order x + 2y + 4z.
// slot: 0 empty | 0x80000000 | mat << 24 | rgb  (leaf) | index of the child node
// mat: 0 lit, 1 bright emissive, 2 soft glow, 3 pure black (event horizon)
const SVO_W = 2048;
let svo = new Uint32Array(SVO_W * 64), svoN = 1, svoDirty = true;
const leaf = (rgb, mat = 0) => (0x80000000 | mat << 24 | rgb[0] << 16 | rgb[1] << 8 | rgb[2]) >>> 0;
function svoAlloc() {
  if ((svoN + 1) * 8 > svo.length) { const n = new Uint32Array(svo.length * 2); n.set(svo); svo = n; }
  return svoN++;
}
// M.filt(x,y,z,s,ctx): 0 = empty cube, a leaf code = cube is solid, anything else = mixed (passed down as ctx)
// M.vox(x,y,z,ctx): leaf code or 0 for one voxel
function svoBuild(N, M) {
  const rec = (x, y, z, s, ctx) => {
    const f = M.filt ? M.filt(x, y, z, s, ctx) : ctx;
    if (typeof f == 'number') return f;
    if (s == 1) return M.vox(x, y, z, f);
    const h = s >> 1, ch = [];
    let any = false, same = true;
    for (let i = 0; i < 8; i++) {
      const v = rec(x + (i & 1) * h, y + (i >> 1 & 1) * h, z + (i >> 2 & 1) * h, h, f);
      ch.push(v);
      if (v) any = true;
      if (v != ch[0] || v < 0x80000000) same = false;
    }
    if (!any) return 0;
    if (same) return ch[0];
    const n = svoAlloc();
    for (let i = 0; i < 8; i++) svo[n * 8 + i] = ch[i];
    return n;
  };
  const r = rec(0, 0, 0, N, M.ctx === undefined ? true : M.ctx);
  svoDirty = true;
  if (r && r < 0x80000000) return r;
  const n = svoAlloc();
  for (let i = 0; i < 8; i++) svo[n * 8 + i] = r;
  return n;
}
const pow2 = n => { let p = 2; while (p < n) p *= 2; return p; };

// ---------- model builders ----------
const models = new Map();
// a sprite extruded into voxels: silhouette from the art, thickness from the distance to its edge
function spriteModel(name, f = 0) {
  const key = 's' + name + ':' + f;
  let m = models.get(key);
  if (m) return m;
  const s = SP[name];
  if (!s) return null;
  const w = s.w, h = s.h, img = AG.getImageData(s.x + (f % s.n) * w, s.y, w, h).data;
  const thin = /^(pSol|pMir|panel|pTr|i_|chip)/.test(name), tmax = thin ? 1 : name[0] == 'p' ? 3 : 3;
  const dist = new Int8Array(w * h);
  for (let i = 0; i < w * h; i++) dist[i] = img[i * 4 + 3] > 0 ? 99 : 0;
  for (let it = 0; it < tmax; it++) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    if (!dist[i]) continue;
    const n = min(x > 0 ? dist[i - 1] : 0, x < w - 1 ? dist[i + 1] : 0, y > 0 ? dist[i - w] : 0, y < h - 1 ? dist[i + w] : 0);
    dist[i] = min(dist[i], n + 1);
  }
  const ty = tmax * 2 - 1, mid = tmax - 1, N = pow2(max(w, h, ty));
  const glowCh = new Set(['7', 'o', 'n', 'b', 'f']);
  const code = new Uint32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    if (!dist[i]) continue;
    const c = [img[i * 4], img[i * 4 + 1], img[i * 4 + 2]];
    let ch = '0', bd = 1e9;
    for (let k = 0; k < PRGB.length; k++) { const q = PRGB[k], d = abs(q[0] - c[0]) + abs(q[1] - c[1]) + abs(q[2] - c[2]); if (d < bd) { bd = d; ch = PCH[k]; } }
    code[i] = leaf(c, name[0] == 'i' ? 2 : glowCh.has(ch) ? 2 : 0);
  }
  const root = svoBuild(N, {
    vox(x, y, z) {
      if (x >= w || z >= h || y >= ty) return 0;
      const i = z * w + x, d = min(tmax, dist[i]);
      return d && abs(y - mid) < d ? code[i] : 0;
    },
  });
  m = { root, N, d: [w, ty, h] };
  models.set(key, m);
  return m;
}
// a ball of voxels: planets, stars, rocks, boss pods. col(nx,ny,nz,x,y,z) -> leaf code
function ballModel(key, R, col, extra) {
  let m = models.get(key);
  if (m) return m;
  const ext = extra ? extra.R : R, N = pow2(ceil(ext * 2 + 2)), c = N / 2;
  const inner = leaf([20, 16, 30]);
  const root = svoBuild(N, {
    filt(x, y, z, s) {
      const lo = [x - c, y - c, z - c], hi = [x + s - c, y + s - c, z + s - c];
      let dn = 0, df = 0;
      for (let k = 0; k < 3; k++) {
        const a = lo[k], b = hi[k];
        dn += a > 0 ? a * a : b < 0 ? b * b : 0;
        df += max(a * a, b * b);
      }
      const ex = extra && extra.box(x - c, y - c, z - c, s);
      if (dn > R * R && !ex) return 0;
      if (df < (R - 1.8) * (R - 1.8) && !ex) return inner;
      return true;
    },
    vox(x, y, z) {
      const px = x + .5 - c, py = y + .5 - c, pz = z + .5 - c, d = hypot(px, py, pz);
      if (d <= R) return col(px / d, py / d, pz / d, px, py, pz);
      return extra ? extra.vox(px, py, pz, d) : 0;
    },
  });
  m = { root, N, d: [N, N, N] };
  models.set(key, m);
  return m;
}
function ramp(r, v) { return rgbOf(r[clamp(floor(v * r.length), 0, r.length - 1)]); }
function planetModel(b) {
  const R = max(3, round(b.r * S3)), t = PLANET_TYPES[b.sub] || PLANET_TYPES[0], seed = b.seed;
  const ring = b.ring ? {
    R: R * 2.25,
    box(x, y, z, s) { return y <= 1 && y + s >= -1 && max(abs(x), abs(x + s), abs(z), abs(z + s)) >= R * 1.35; },
    vox(x, y, z) {
      const q = hypot(x, z) / R;
      if (y < -.6 || y > .4 || q < 1.45 || q > 2.2) return 0;
      const n = noise3(q * 9, 0, 0, seed);
      return n < .3 ? 0 : leaf(ramp('stuvu', n), 0);
    },
  } : null;
  return ballModel('p' + R + ':' + seed + ':' + b.sub + ':' + b.ring, R, (nx, ny, nz) => {
    if (t.gas) {
      const tu = fbm3(nx * 2 + 3, ny * 2, nz * 2, seed, 2);
      return leaf(ramp(t.gas, (sin(ny * 8 + tu * 6 + seed) * .5 + .5) * .75 + .2));
    }
    const low = fbm3(nx * 1.5 + 9, ny * 1.5, nz * 1.5, seed, 3), det = fbm3(nx * 4.2, ny * 4.2, nz * 4.2, seed + 50, 2);
    const B = (t.ridge ? 1 - abs(2 * low - 1) : low) > t.th;
    return B && t.em ? leaf(ramp(t.b, .45 + det * .6), 1) : leaf(ramp(B ? t.b : t.a, .4 + det * .45));
  }, ring);
}
function starModel(b) {
  const R = max(3, round(b.r * S3)), rp = STAR_TYPES[b.sub] || STAR_TYPES[0], seed = b.seed;
  return ballModel('*' + R + ':' + seed + ':' + b.sub, R, (nx, ny, nz) => leaf(ramp(rp, .35 + fbm3(nx * 2.6, ny * 2.6, nz * 2.6, seed, 3) * .7), 1));
}
function holeModel(b) {
  const R = max(3, round(b.r * S3));
  const disk = {
    R: R * 3.5,
    box(x, y, z, s) { return y <= 1 && y + s >= -1 && max(abs(x), abs(x + s), abs(z), abs(z + s)) >= R * 1.4; },
    vox(x, y, z) {
      const q = hypot(x, z) / R;
      if (abs(y) > .9 - (q - 1.7) * .1 || q < 1.6 || q > 3.45) return 0;
      const a = atan2(z, x), n = noise3(cos(a * 3 + q * 4) * 2 + q, sin(a * 3 + q * 4) * 2, q * 2, 77);
      if (n < .32 + (q - 1.6) * .1) return 0;
      return leaf(rgbOf(q < 1.9 ? '7' : q < 2.3 ? 'o' : q < 2.75 ? 'n' : q < 3.1 ? 'm' : 'h'), 1);
    },
  };
  return ballModel('h' + R, R, () => leaf([0, 0, 0], 3), disk);
}
function rockModel(R, seed, rp = 'utss3') {
  R = max(2, round(R));
  return ballModel('r' + R + ':' + seed + ':' + rp, R, (nx, ny, nz, x, y, z) => {
    const n = fbm3(nx * 2.2 + seed, ny * 2.2, nz * 2.2, seed, 3);
    if (hypot(x, y, z) > R * (.72 + n * .45)) return 0;
    return leaf(ramp(rp, n * .9 + .05));
  });
}
// boss armour and anything else that has no sprite: a greebled block (or a pod when round)
function hullModel(hw, hh, round0) {
  const w = max(2, round(hw * 2)), h = max(2, round(hh * 2)), key = 'b' + w + 'x' + h + ':' + round0;
  let m = models.get(key);
  if (m) return m;
  if (round0) { m = rockModel(w / 2, 7, 'vutsi'); models.set(key, m); return m; }
  const ty = clamp(round(min(w, h) * .6), 2, 9), N = pow2(max(w, h, ty));
  const root = svoBuild(N, {
    vox(x, y, z) {
      if (x >= w || y >= ty || z >= h) return 0;
      const ex = min(x, w - 1 - x, z, h - 1 - z);
      if (y >= ty - 1 - min(ex, 2) + (hash3(x >> 1, 0, z >> 1, 3) < .3 ? 1 : 0)) return 0;
      const seam = (x % 4 == 0 || z % 5 == 0) && y == ty - 2 - min(ex, 2) + 1;
      return seam ? leaf(rgbOf(hash3(x, y, z, 5) < .5 ? 'i' : 'h'), 2) : leaf(ramp('stuv', hash3(x >> 1, y, z >> 1, 9) * .6 + y / ty * .4));
    },
  });
  m = { root, N, d: [w, ty, h] };
  models.set(key, m);
  return m;
}
// the asteroid field that fills the flight zone: one big octree
function fieldModel(seed) {
  const r = mulberry(seed), vs = 2, ax = F3.A[0] * 1.06 / vs, ay = F3.A[1] * 1.06 / vs, az = F3.A[2] * 1.06 / vs;
  const N = pow2(ceil(max(ax, ay, az) * 2)), rocks = [];
  const n = round(40 + F3.A[0] * F3.A[2] / 5200);
  for (let i = 0; i < n * 6 && rocks.length < n; i++) {
    const u = [r() * 2 - 1, r() * 2 - 1, r() * 2 - 1], q = hypot(u[0], u[1], u[2]);
    if (q > .97) continue;
    const inner = q < .6;
    if (inner && abs(u[1]) < .45) continue;                  // keep the plane of the battle open
    const R = (inner ? 3 + r() * 5 : 4 + r() * 10) * (r() < .08 ? 1.8 : 1);
    const p = [N / 2 + u[0] * ax, N / 2 + u[1] * ay, N / 2 + u[2] * az];
    if (rocks.some(o => hypot(o.p[0] - p[0], o.p[1] - p[1], o.p[2] - p[2]) < o.R + R + 3)) continue;
    rocks.push({ p, R, s: r.i(1, 9999), rp: r.pick(['utss3', 'utss3', 'kls3', 'stu43', 'tuv3s']) });
  }
  const root = svoBuild(N, {
    ctx: rocks,
    filt(x, y, z, s, ls) {
      const out = [];
      for (const o of ls) {
        const R = o.R * 1.25, dx = max(x - o.p[0], 0, o.p[0] - x - s), dy = max(y - o.p[1], 0, o.p[1] - y - s), dz = max(z - o.p[2], 0, o.p[2] - z - s);
        if (dx * dx + dy * dy + dz * dz < R * R) out.push(o);
      }
      return out.length ? out : 0;
    },
    vox(x, y, z, ls) {
      for (const o of ls) {
        const px = x + .5 - o.p[0], py = y + .5 - o.p[1], pz = z + .5 - o.p[2], d = hypot(px, py, pz) || 1;
        const nz = fbm3(px / d * 1.8 + o.s, py / d * 1.8, pz / d * 1.8, o.s, 3);
        if (d < o.R * (.7 + nz * .55)) return leaf(ramp(o.rp, nz * .8 + hash3(x, y, z, o.s) * .2));
      }
      return 0;
    },
  });
  // world-space spheres for collisions
  F3.rocks = rocks.map(o => ({ p: [F3.C[0] + (o.p[0] - N / 2) * vs, F3.C[1] + (o.p[1] - N / 2) * vs, F3.C[2] + (o.p[2] - N / 2) * vs], R: o.R * vs * .8 }));
  return { root, N, d: [N, N, N], vs };
}

// ---------- GL ----------
const F3 = {
  gl: null, ok: null, cv: null, C: v3(), A: v3(), rocks: [], field: null, fieldSeed: -1,
  p: v3(), v: v3(), f: v3(0, 0, -1), u: v3(0, 1, 0), r: v3(1, 0, 0), thr: .5, rate: v3(), wpn: 0, cd: 0, en: 100, boost: 0,
  bul: [], eb: [], fx: [], beams: [], tracked: [], paused: false, t: 0, hint: 6, save: null, zoneT: 0, shk: 0, lock: null, lockT: 0,
  VP: new Float32Array(16), fy: 1, focal: 100, locked: false, mdx: 0, mdy: 0, mouse: false, lastW: 0, pend: 0, nearest: null,
};
const VS_VOX = `#version 300 es
layout(location=0) in vec3 aC;
layout(location=1) in vec4 aPos;
layout(location=2) in vec4 aQ;
layout(location=3) in vec4 aDim;
layout(location=4) in uint aRoot;
layout(location=5) in vec4 aFx;
layout(location=6) in vec4 aLt;
uniform mat4 uVP; uniform vec3 uCam;
out vec3 vL; flat out vec3 vCam; flat out vec4 vQ; flat out vec4 vPos; flat out vec4 vDim; flat out uint vRoot; flat out vec4 vFx; flat out vec4 vLt;
vec3 qr(vec4 q, vec3 v){ return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
void main(){
  vec3 l = aC * aDim.xyz;
  vec3 w = aPos.xyz + qr(aQ, (l - aDim.xyz * .5) * aPos.w);
  vL = l; vQ = aQ; vPos = aPos; vDim = aDim; vRoot = aRoot; vFx = aFx;
  vCam = qr(vec4(-aQ.xyz, aQ.w), uCam - aPos.xyz) / aPos.w + aDim.xyz * .5;
  vLt = vec4(qr(vec4(-aQ.xyz, aQ.w), aLt.xyz), aLt.w);
  gl_Position = uVP * vec4(w, 1.);
}`;
const FS_VOX = `#version 300 es
precision highp float; precision highp int; precision highp usampler2D;
uniform usampler2D uSV; uniform mat4 uVP; uniform float uT;
in vec3 vL; flat in vec3 vCam; flat in vec4 vQ; flat in vec4 vPos; flat in vec4 vDim; flat in uint vRoot; flat in vec4 vFx; flat in vec4 vLt;
out vec4 oC;
uint fe(uint i){ return texelFetch(uSV, ivec2(int(i & 2047u), int(i >> 11u)), 0).r; }
vec3 qr(vec4 q, vec3 v){ return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
void main(){
  vec3 ro = vCam, rd = normalize(vL - vCam);
  rd = mix(rd, vec3(1e-5), lessThan(abs(rd), vec3(1e-5)));
  vec3 ird = 1. / rd, dim = vDim.xyz;
  vec3 ta = -ro * ird, tb = (dim - ro) * ird, tn = min(ta, tb), tx = max(ta, tb);
  float t0 = max(max(tn.x, tn.y), tn.z), t1 = min(min(tx.x, tx.y), tx.z);
  if (t1 < max(t0, 0.)) discard;
  float t = max(t0, 0.) + 1e-3;
  uint v = 0u; vec3 o3 = vec3(0.); float s = 1.;
  bool hit = false;
  for (int i = 0; i < 112; i++) {
    if (t > t1) break;
    vec3 p = ro + rd * t;
    uint node = vRoot; s = vDim.w; o3 = vec3(0.);
    for (int l = 0; l < 11; l++) {
      s *= .5;
      vec3 c = step(o3 + s, p);
      o3 += c * s;
      v = fe(node * 8u + uint(c.x) + uint(c.y) * 2u + uint(c.z) * 4u);
      if (v == 0u || (v & 0x80000000u) != 0u) break;
      node = v;
    }
    if ((v & 0x80000000u) != 0u) { hit = true; break; }
    vec3 te = (o3 + step(0., rd) * s - ro) * ird;
    t = min(min(te.x, te.y), te.z) + 1e-3;
  }
  if (!hit) discard;
  vec3 te = (o3 + step(rd, vec3(0.)) * s - ro) * ird;
  vec3 n; float th;
  if (te.x > te.y && te.x > te.z) { n = vec3(-sign(rd.x), 0., 0.); th = te.x; }
  else if (te.y > te.z) { n = vec3(0., -sign(rd.y), 0.); th = te.y; }
  else { n = vec3(0., 0., -sign(rd.z)); th = te.z; }
  vec3 hp = ro + rd * max(th, 0.);
  vec3 c = pow(vec3(float((v >> 16u) & 255u), float((v >> 8u) & 255u), float(v & 255u)) / 255., vec3(2.2));
  uint mat = (v >> 24u) & 127u;
  vec3 col;
  float dif = max(dot(n, normalize(vLt.xyz)), 0.);
  vec3 lit = c * (vec3(.10, .09, .16) + vec3(1., .93, .85) * dif * vLt.w + vec3(.05, .04, .1) * (n.y * .5 + .5));
  if (mat == 1u) col = c * 5.5 * vFx.y;
  else if (mat == 2u) col = lit + c * .55;
  else if (mat == 3u) col = vec3(0.);
  else col = lit;
  col = mix(col, vec3(5.), vFx.x);
  col += vec3(.2, 1.4, 1.2) * vFx.z * (.6 + .4 * sin(uT * 18. + hp.x));
  oC = vec4(col, 1.);
  vec3 wp = vPos.xyz + qr(vQ, (hp - dim * .5) * vPos.w);
  vec4 cp = uVP * vec4(wp, 1.);
  gl_FragDepth = clamp(cp.z / cp.w * .5 + .5, 0., 1.);
}`;
const VS_BB = `#version 300 es
layout(location=0) in vec2 aQ;
layout(location=1) in vec4 aA;
layout(location=2) in vec4 aB;
layout(location=3) in vec4 aCol;
uniform mat4 uVP; uniform vec2 uRes; uniform float uF;
out vec2 vU; flat out vec4 vC;
void main(){
  vec4 ca = uVP * vec4(aA.xyz, 1.), cb = uVP * vec4(aB.xyz, 1.);
  if (ca.w < .3 || cb.w < .3) { gl_Position = vec4(2., 2., 2., 1.); return; }
  vec2 h = uRes * .5, pa = ca.xy / ca.w * h, pb = cb.xy / cb.w * h, d = pb - pa;
  float L = length(d); vec2 dr = L > .01 ? d / L : vec2(1., 0.), nr = vec2(-dr.y, dr.x);
  float w = max(.5, aA.w * uF / ca.w);
  vec2 p = (aQ.x < 0. ? pa - dr * w : pb + dr * w) + nr * aQ.y * w;
  vU = aQ;
  vC = vec4(aCol.rgb, aB.w);
  float z = ca.z / ca.w;
  gl_Position = vec4(p / h, z, 1.);
}`;
const FS_BB = `#version 300 es
precision highp float;
in vec2 vU; flat in vec4 vC;
out vec4 oC;
void main(){
  float r = length(vU);
  if (vC.a < .5) { oC = vec4(vC.rgb, 1.); return; }
  if (vC.a < 1.5) { if (r > 1.) discard; oC = vec4(vC.rgb * (r < .45 ? 1.8 : 1.), 1.); return; }
  if (vC.a > 2.5) { if (r > 1.) discard; float k = 1. - r; oC = vec4(vC.rgb * k * k, 1.); return; }
  if (r > 1. || r < .78) discard;
  oC = vec4(vC.rgb, 1.);
}`;
const VS_ST = `#version 300 es
layout(location=0) in vec3 aD;
layout(location=1) in vec4 aC;
uniform mat4 uVP; uniform vec3 uCam; uniform float uT;
flat out vec3 vC;
void main(){
  vec4 p = uVP * vec4(uCam + aD * 2400., 1.);
  gl_Position = vec4(p.xy, p.w * .99999, p.w);
  float tw = .75 + .25 * sin(uT * (1. + aC.a * 3.) + aC.a * 40.);
  vC = aC.rgb * tw;
  gl_PointSize = max(aC.r, max(aC.g, aC.b)) > 2.5 ? 2. : 1.;
}`;
const FS_ST = `#version 300 es
precision highp float; flat in vec3 vC; out vec4 oC; void main(){ oC = vec4(vC, 1.); }`;
const VS_Q = `#version 300 es
layout(location=0) in vec2 aP; out vec2 vU; void main(){ vU = aP * .5 + .5; gl_Position = vec4(aP, 0., 1.); }`;
// sky: the sector's own nebula wrapped around the zone
const FS_SKY = `#version 300 es
precision highp float; in vec2 vU; uniform sampler2D uN; uniform mat4 uIV; uniform vec2 uTan; out vec4 oC;
void main(){
  vec3 d = normalize((uIV * vec4((vU * 2. - 1.) * uTan, -1., 0.)).xyz);
  float u = atan(d.x, -d.z) / 6.2831853 + .5, v = asin(clamp(d.y, -1., 1.)) / 3.14159265 + .5;
  vec3 c = texture(uN, vec2(v, u)).rgb;
  oC = vec4(pow(c, vec3(2.2)) * .42, 1.);
}`;
const FS_BRIGHT = `#version 300 es
precision highp float; in vec2 vU; uniform sampler2D uS; uniform vec2 uD; out vec4 oC;
vec3 b(vec2 o){ vec3 c = texture(uS, vU + o).rgb; float m = max(c.r, max(c.g, c.b)); return c * smoothstep(.9, 2.2, m); }
void main(){ oC = vec4((b(vec2(0.)) + b(uD) + b(-uD) + b(vec2(uD.x, -uD.y)) + b(vec2(-uD.x, uD.y))) * .2, 1.); }`;
const FS_BLUR = `#version 300 es
precision highp float; in vec2 vU; uniform sampler2D uS; uniform vec2 uD; out vec4 oC;
void main(){ vec3 c = texture(uS, vU).rgb * .227;
  c += (texture(uS, vU + uD * 1.38).rgb + texture(uS, vU - uD * 1.38).rgb) * .316;
  c += (texture(uS, vU + uD * 3.23).rgb + texture(uS, vU - uD * 3.23).rgb) * .07;
  oC = vec4(c, 1.); }`;
const FS_FIN = `#version 300 es
precision highp float; in vec2 vU; uniform sampler2D uS, uB1, uB2; uniform float uK; uniform vec3 uTint, uH; uniform vec4 uL; uniform vec2 uTan; out vec4 oC;
// black hole optics, done on the finished frame. uH: direction to the hole in view space, uL: shadow half-angle,
// blueshift gain, warp flash, on/off. Each pixel's ray is bent back to where its light came from and the frame is
// sampled there: far from the hole it is a point lens (Einstein ring, mirrored inner image), close in the same
// formula folds the whole outside sky into the disc that is left opposite the shadow.
void main(){
  vec2 uv = vU; float dk = 1., sh = 0., ring = 0.;
  if (uL.z > 0.) uv = .5 + (uv - .5) * (1. - uL.z * .85);
  if (uL.w > 0.) {
    vec3 d = normalize(vec3((uv * 2. - 1.) * uTan, -1.));
    float cp = clamp(dot(d, uH), -1., 1.), ps = acos(cp), al = uL.x;
    if (ps < al) sh = 1.;
    else {
      float t = (ps - al) / (3.14159 - al), src = ps - 1.6 * al * al / ps * pow(1. - t, 1. + .3 * al * al);
      vec3 e = d - uH * cp; float el = length(e);
      if (el > 1e-4) {
        vec3 s = uH * cos(src) + e / el * sin(src);
        // light from behind the camera is not in the frame: mirror it to the front (it is sky either way), dimmed
        dk = smoothstep(.04, .3, abs(s.z)) * (s.z > 0. ? .6 : 1.);
        vec2 q = s.xy / max(abs(s.z), .04) / uTan * .5 + .5;
        uv = abs(mod(q + 1., 2.) - 1.);
      }
      ring = exp(-(ps - al) / (al * .03 + .004));
    }
  }
  vec3 c = (texture(uS, uv).rgb + texture(uB1, uv).rgb * .9 * uK + texture(uB2, uv).rgb * 1.2 * uK) * dk;
  float bg = uL.y - 1.;
  c *= mix(vec3(1.), vec3(.62, .95, 1.7), clamp(bg * .7, 0., 1.)) * (1. + bg * .3);
  c = c * (1. - sh) + ring * vec3(3.2, 2.3, 1.2) * min(1., uL.x * 4.);
  c += vec3(6.) * uL.z * uL.z;
  c *= uTint;
  float m = max(c.r, max(c.g, c.b));
  if (m > 1.) c = mix(c / m, vec3(1.), clamp((m - 1.) * .12, 0., .85));
  c = pow(clamp(c, 0., 1.), vec3(1. / 2.2));
  ivec2 q = ivec2(gl_FragCoord.xy) & 3;
  int bi = (q.y * 4 + q.x);
  float bt[16] = float[16](0., 8., 2., 10., 12., 4., 14., 6., 3., 11., 1., 9., 15., 7., 13., 5.);
  float dz = (bt[bi] + .5) / 16. - .5;
  c = floor(c * 15. + .5 + dz * .9) / 15.;
  oC = vec4(c, 1.);
}`;

function fpGL() {
  if (F3.ok !== null) return F3.ok;
  F3.ok = false;
  try {
    const c = F3.cv = mkCanvas(W, H), gl = c.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, premultipliedAlpha: false, powerPreference: 'high-performance' });
    if (!gl) return false;
    F3.gl = gl;
    F3.half = !!gl.getExtension('EXT_color_buffer_float') || !!gl.getExtension('EXT_color_buffer_half_float');
    const mk = (t, s) => { const sh = gl.createShader(t); gl.shaderSource(sh, s); gl.compileShader(sh); if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh)); return sh; };
    const prog = (vs, fs) => {
      const p = gl.createProgram();
      gl.attachShader(p, mk(gl.VERTEX_SHADER, vs)); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
      const u = {};
      return { p, u: n => u[n] === undefined ? (u[n] = gl.getUniformLocation(p, n)) : u[n] };
    };
    F3.pV = prog(VS_VOX, FS_VOX); F3.pB = prog(VS_BB, FS_BB); F3.pS = prog(VS_ST, FS_ST);
    F3.pSky = prog(VS_Q, FS_SKY); F3.pBr = prog(VS_Q, FS_BRIGHT); F3.pBl = prog(VS_Q, FS_BLUR); F3.pFin = prog(VS_Q, FS_FIN);
    // voxel boxes: a unit cube, instanced
    F3.vaoV = gl.createVertexArray(); gl.bindVertexArray(F3.vaoV);
    const cube = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0, 0, 0, 1, 1, 0, 1, 0, 1, 1, 1, 1, 1]);
    const idx = new Uint16Array([0, 2, 1, 1, 2, 3, 4, 5, 6, 5, 7, 6, 0, 1, 4, 1, 5, 4, 2, 6, 3, 3, 6, 7, 0, 4, 2, 2, 4, 6, 1, 3, 5, 3, 7, 5]);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, cube, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
    F3.ibF = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, F3.ibF);
    for (const [loc, off] of [[1, 0], [2, 16], [3, 32], [5, 48], [6, 64]]) {
      gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 4, gl.FLOAT, false, 80, off); gl.vertexAttribDivisor(loc, 1);
    }
    F3.ibU = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, F3.ibU);
    gl.enableVertexAttribArray(4); gl.vertexAttribIPointer(4, 1, gl.UNSIGNED_INT, 4, 0); gl.vertexAttribDivisor(4, 1);
    // billboards
    F3.vaoB = gl.createVertexArray(); gl.bindVertexArray(F3.vaoB);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    F3.bbB = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, F3.bbB);
    for (const [loc, off] of [[1, 0], [2, 16], [3, 32]]) { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 4, gl.FLOAT, false, 48, off); gl.vertexAttribDivisor(loc, 1); }
    // stars
    F3.vaoS = gl.createVertexArray(); gl.bindVertexArray(F3.vaoS);
    const NS = 1800, sd = new Float32Array(NS * 7), r = mulberry(4242);
    for (let i = 0; i < NS; i++) {
      const z = r() * 2 - 1, a = r() * TAU, q = sqrt(1 - z * z), br = r() < .05 ? 2.5 + r() * 6 : .04 + pow(r(), 3) * .9;
      const cc = hdr(r.pick(['7', '7', 'v', 'f', 'e', 'o', 'n', 'j', '6']), br);
      sd.set([cos(a) * q, z, sin(a) * q, cc[0], cc[1], cc[2], r()], i * 7);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, sd, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 28, 12);
    F3.NS = NS;
    // full-screen triangle
    F3.vaoQ = gl.createVertexArray(); gl.bindVertexArray(F3.vaoQ);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    F3.tSV = gl.createTexture();
    F3.tNeb = gl.createTexture();
    F3.fW = F3.fH = 0;
    F3.ok = true;
  } catch (e) { console.log('3D off: ' + e.message); F3.ok = false; }
  return F3.ok;
}
function fpTex(w, h, fmt) {
  const gl = F3.gl, t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  const hf = fmt == 'h' && F3.half;
  gl.texImage2D(gl.TEXTURE_2D, 0, hf ? gl.RGBA16F : gl.RGBA8, w, h, 0, gl.RGBA, hf ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const f = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, f);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
  return { t, f, w, h };
}
function fpTargets() {
  const gl = F3.gl;
  if (F3.fW == W && F3.fH == H) return;
  F3.fW = W; F3.fH = H;
  F3.cv.width = W; F3.cv.height = H;
  F3.main = fpTex(W, H, 'h');
  const db = gl.createRenderbuffer();
  gl.bindRenderbuffer(gl.RENDERBUFFER, db); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, W, H);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, db);
  const w2 = max(1, W >> 1), h2 = max(1, H >> 1), w4 = max(1, W >> 2), h4 = max(1, H >> 2);
  F3.b1 = fpTex(w2, h2, 'h'); F3.b1b = fpTex(w2, h2, 'h'); F3.b2 = fpTex(w4, h4, 'h'); F3.b2b = fpTex(w4, h4, 'h');
}
function fpUploadSvo() {
  if (!svoDirty) return;
  svoDirty = false;
  const gl = F3.gl, h = ceil(svoN * 8 / SVO_W);
  gl.bindTexture(gl.TEXTURE_2D, F3.tSV);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32UI, SVO_W, h, 0, gl.RED_INTEGER, gl.UNSIGNED_INT, svo.subarray(0, SVO_W * h));
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
}
function fpUploadNebula() {
  const gl = F3.gl;
  gl.bindTexture(gl.TEXTURE_2D, F3.tNeb);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  if (nebCv) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, nebCv);
  else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([5, 4, 12, 255]));
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
}

// ---------- lifting the 2D world ----------
const lift = (x, y, a) => [x * S3, a, y * S3];
const isFoe = s => !!s.K && !!s.T && (s.T === FOE_T || s.T === NUM_T);
const HOMING = new Set(['seeker', 'mini']);
// altitude of a 2D thing, eased so nobody teleports up or down
function altOf(s, dt) {
  if (s._a === undefined) {
    const host = s.ob || (s.orb && s.orb.c) || null;
    s._a0 = s.st && s.st.parts ? (s.st._a === undefined ? (s.st._a = rnd(-34, 34)) : s.st._a) : s.body ? rnd(-28, 28) : rnd(-46, 46);
    s._a = host && host._a !== undefined ? host._a : s._a0;
  }
  let tgt = s._a0;
  const host = s.ob || (s.orb && s.orb.c) || null;
  if (host) {
    if (host._a === undefined) host._a = rnd(-28, 28);
    if (host._tl === undefined) host._tl = rnd(-.7, .7);
    const ang = s.ob ? s.oa : s.orb.a + s.ia, R = (s.ob ? s.oR : s.orb.R) * S3;
    if (s.orb && s.orb._tl === undefined) s.orb._tl = rnd(-.8, .8);
    tgt = host._a + sin(ang) * R * (s.orb ? s.orb._tl : host._tl);
  } else if (isFoe(s) && (HOMING.has(s.k) || s.st == 1 || s.st == 6)) tgt = F3.p[1];
  if (s.loose) tgt = s._a + (s._av || (s._av = rnd(-14, 14)));
  if (s.T === BOSSPART_T) tgt = 6 + sin(timeNow * .9) * 8;
  const k = host && !s.loose ? 1 : min(1, dt * (isFoe(s) && s.st ? 1.6 : .9));
  s._a += (tgt - s._a) * k;
  return s._a;
}
const extOf = s => (s.r || max(s.hw || 3, s.hh || 3)) * S3;
// everything that can be shot, with its 3D position up to date
function fpTargetsList(dt) {
  const out = [];
  for (const s of solids) {
    if (s.dead || s.body) continue;
    s._p = lift(s.x, s.y, altOf(s, dt));
    out.push(s);
  }
  for (const s of looseParts) if (!s.dead && !s._p) s._p = lift(s.x, s.y, altOf(s, dt));
  return out;
}
const bodyPos = b => { if (b._a === undefined) b._a = rnd(-28, 28); return lift(b.x, b.y, b._a); };

// ---------- enter / leave ----------
function fpCan() { return fpGL(); }
function fpEnter() {
  if (!fpCan()) { popup(W / 2, H / 2, T3('noGl'), K.i, 1); sfx('bad'); return; }
  F3.save = { x: P.x, y: P.y };
  F3.C = [W * S3 / 2, 0, (H - 20) * S3 / 2];
  F3.A = [W * S3 / 2 + 120, 130, (H - 20) * S3 / 2 + 120];
  const seed = (sector ? sector.lvl * 131 + sector.type * 17 : 1) + roundN * 7919 + W * 3 + H;
  if (F3.fieldSeed != seed) {
    if (svoN > 2.5e6) { svoN = 1; models.clear(); }
    F3.field = fieldModel(seed); F3.fieldSeed = seed;
  }
  F3.p = lift(P.x, P.y + 14, 10);
  F3.f = v3(0, -.08, -1); F3.f = vnorm(F3.f); F3.u = vnorm(vcross(vcross(F3.f, v3(0, 1, 0)), F3.f)); F3.r = vcross(F3.f, F3.u);
  F3.v = vmul(F3.f, 30); F3.thr = .45; F3.rate = v3(); F3.cd = 0; F3.en = 100; F3.boost = 0;
  F3.bul = []; F3.eb = []; F3.fx = []; F3.beams = []; F3.paused = false; F3.t = 0; F3.hint = 7; F3.zoneT = 0; F3.lock = null;
  hullStripAll(); prune(solids);                      // in the cockpit numbers fly without their ships (game/hullfoes.js)
  F3.tracked = solids.slice(); F3.nearest = null; F3.list = null; F3.bh = null; F3.hold = 0; F3.warp = 0; F3.tdA = 0; F3.td = 1;
  F3.lastW = W;
  for (const e of eshots) fpConvertShot(e);
  eshots.length = 0;
  for (const s of solids) if (s.ghost && isFoe(s)) s.ghost = false;
  P.beam = null;
  setScreen('fp');
  sfx('select'); flash(.35, [.6, .9, 1]);
}
function fpLeave() {
  if (document.pointerLockElement && document.exitPointerLock) document.exitPointerLock();
  if (F3.save) { P.x = clamp(F3.save.x, 16, W - 16); P.y = clamp(F3.save.y, padHigh(), padLow()); F3.save = null; }
  P.inv = max(P.inv, 1.2);
  for (const s of solids) { delete s._p; }
  fxs.tint = [1, 1, 1];
}

// ---------- the 2D world, minus the paddle and the ball ----------
function fpWorldStep(dt) {
  const gm = godMode;
  godMode = true;               // the 2D ship is only a projection now: hits on it are decided in 3D
  const alive = [];
  for (const e of foes) if (!e.dead) alive.push(e);
  runTimers(dt);
  directorStep(dt);
  bodiesPhysics(dt);
  for (const b of bodies) bodyStep(b, dt);
  for (const st of stations) stationStep(st, dt);
  for (const ob of orbits) orbitStep(ob, dt);
  for (const f of formations) formStep(f, dt);
  for (let i = 0; i < foes.length; i++) if (!foes[i].dead) foeStep(foes[i], dt);
  if (boss && !boss.dead) boss.update(dt);
  paddleStep(dt);
  loosePartsStep(dt);
  godMode = gm;
  // a rammer that blew itself up on the ship's shadow only hurts if it really was close in 3D
  for (const e of alive) if (e.dead && !e._k && e._p && vlen(vsub(e._p, F3.p)) < extOf(e) + 10) { hurtPlayer(e.K.noreq ? 8 : 12); }
  for (const e of eshots) fpConvertShot(e);
  eshots.length = 0;
  prune(foes); prune(solids); prune(bodies); prune(drops); prune(stations); prune(orbits); prune(formations);
}
// an enemy bullet fired in 2D, re-aimed at the 3D ship
function fpConvertShot(e) {
  let best = null, bd = 18 * 18;
  for (const s of solids) {
    if (s.dead || s.body || s._a === undefined) continue;
    const dx = s.x - e.x, dy = s.y - e.y, d = dx * dx + dy * dy;
    if (d < bd) { bd = d; best = s; }
  }
  const o = lift(e.x, e.y, best ? best._a : 0), sp = (e.v0 || hypot(e.vx, e.vy)) * S3 * 1.05;
  const d2 = hypot(e.vx, e.vy) || 1, ax = P.x - e.x, ay = P.y - e.y, ad = hypot(ax, ay) || 1;
  const aimed = (e.vx * ax + e.vy * ay) / d2 / ad > .93;
  let dir;
  if (aimed) {
    const tt = vlen(vsub(F3.p, o)) / max(60, sp);
    dir = vnorm(vadd(vsub(vmad(F3.p, F3.v, tt * .55), o), [rnd(-4, 4), rnd(-4, 4), rnd(-4, 4)]));
  } else dir = vnorm([e.vx / d2, rnd(-.14, .14) + clamp((F3.p[1] - o[1]) / 400, -.2, .2), e.vy / d2]);
  const k = e.k || 0;
  F3.eb.push({ p: o, v: vmul(dir, sp), r: k == 3 ? 3.2 : k == 2 ? 2.4 : 1.8, dmg: e.dmg || 8, life: 5, col: hdr(['i', 'n', 'r', 'm'][k] || 'i', k == 3 ? 5 : 4) });
}

// ---------- the player's ship ----------
function fpControls(dt) {
  const k = inp.keys, mob = inp.touch;
  let yaw = 0, pitch = 0, roll = 0;
  yaw += ((k.ArrowLeft || k.KeyA) ? 1 : 0) - ((k.ArrowRight || k.KeyD) ? 1 : 0);
  pitch += (k.ArrowUp ? 1 : 0) - (k.ArrowDown ? 1 : 0);
  roll += (k.KeyE ? 1 : 0) - (k.KeyQ ? 1 : 0);
  if (k.KeyW) F3.thr = min(1, F3.thr + dt * .8);
  if (k.KeyS) F3.thr = max(0, F3.thr - dt * .8);
  const st = fpStick();
  if (st) { yaw -= st[0]; pitch -= st[1]; }
  if (!F3.locked && F3.mouse && !mob && inp.mx != null) {      // no pointer lock: steer by how far the cursor is from the centre
    const ox = (inp.mx - W / 2) / (min(W, H) * .45), oy = (inp.my - H / 2) / (min(W, H) * .45);
    const dz = q => abs(q) < .12 ? 0 : clamp((abs(q) - .12) / .88, 0, 1) * sign(q);
    yaw -= dz(ox); pitch -= dz(oy);
  }
  F3.boostOn = !!(k.ShiftLeft || k.ShiftRight || fpHeld('boost'));
  const want = [clamp(pitch, -1, 1) * 1.7, clamp(yaw, -1, 1) * 1.7, clamp(roll, -1, 1) * 2.4];
  for (let i = 0; i < 3; i++) F3.rate[i] += (want[i] - F3.rate[i]) * min(1, dt * 7);
  // mouse look under pointer lock turns directly
  if (F3.locked && (F3.mdx || F3.mdy)) {
    const s = .0032;
    fpTurn(-F3.mdy * s, -F3.mdx * s, 0);
    F3.mdx = F3.mdy = 0;
  }
}
function fpTurn(p, y, r) {
  if (p) { F3.f = vrot(F3.f, F3.r, p); F3.u = vrot(F3.u, F3.r, p); }
  if (y) { F3.f = vrot(F3.f, F3.u, y); F3.r = vrot(F3.r, F3.u, y); }
  if (r) { F3.u = vrot(F3.u, F3.f, r); F3.r = vrot(F3.r, F3.f, r); }
  F3.f = vnorm(F3.f); F3.r = vnorm(vcross(F3.f, F3.u)); F3.u = vnorm(vcross(F3.r, F3.f));
}
// the nearest black hole as a hovering observer sees it. rs is the horizon; the shadow half-angle is the
// textbook one for a static Schwarzschild observer: sin a = (sqrt(27)/2)(rs/r)sqrt(1 - rs/r), and past the
// photon sphere (r < 1.5 rs) it is the outside sky that is the disc
function fpHole() {
  let best = null;
  for (const b of bodies) {
    if (b.kind != 'hole' || b.dead) continue;
    const c = bodyPos(b), r = vlen(vsub(c, F3.p));
    if (!best || r < best.r) best = { b, c, r, rs: max(3, b.r * S3) };
  }
  F3.bh = best; F3.td = 1;
  if (!best) return;
  const k = clamp(best.rs / best.r, 0, .97), x = min(1, 2.598 * k * sqrt(1 - k));
  best.al = clamp(k > 1 / 1.5 ? PI - asin(x) : asin(x), 0, 3.05);
  best.g = 1 / sqrt(1 - k);                     // blueshift of the sky = how much faster the outside clock runs
  F3.td = min(3, best.g);
}
// through the horizon: nothing gets back out the way it came, so the game takes the old "white hole" idea and
// throws the ship out on the far side of the zone, battered
function fpWarp(bh) {
  let n = vsub(F3.C, bh.c); n[1] *= .3;
  n = vlen(n) > 20 ? vnorm(n) : vnorm([-F3.f[0], 0, -F3.f[2] || 1]);
  F3.p = [F3.C[0] + n[0] * F3.A[0] * .8, F3.C[1] + n[1] * F3.A[1] * .8, F3.C[2] + n[2] * F3.A[2] * .8];
  F3.f = vnorm(vsub(F3.C, F3.p)); F3.u = vnorm(vcross(vcross(F3.f, v3(0, 1, 0)), F3.f)); F3.r = vcross(F3.f, F3.u);
  F3.v = vmul(F3.f, 110); F3.warp = 1; F3.shk = .8; F3.warps = (F3.warps || 0) + 1;
  hurtPlayer(22); P.inv = max(P.inv, 2.5);
  flash(1, [1, 1, 1]); aberr(6); sfx('collapse'); sfx('nova');
  if (!P.dead) showBanner(T3('warp'), T3('warp2'), K.n, 2.2);
}
function fpFly(dt) {
  fpHole();
  if (F3.hold) return;
  if (P.dead) {
    F3.p = vmad(F3.p, F3.v, dt); F3.v = vmul(F3.v, 1 - dt * .6); fpTurn(dt * .4, dt * .7, dt * 1.9);
    return;
  }
  fpTurn(F3.rate[0] * dt, F3.rate[1] * dt, F3.rate[2] * dt);
  // gentle auto-level: the compass reads headings around the zone's up, so keep the wings roughly level
  if (abs(F3.rate[2]) < .1) { const side = F3.r[1]; fpTurn(0, 0, side * dt * .9); }
  // the same gravity that bends bullets in 2D pulls the ship here
  let gv = [0, 0, 0];
  for (const b of bodies) {
    if (!b.gm || b.kind == 'well' && !b.own) continue;
    const bp = bodyPos(b), d = vsub(bp, F3.p), dl = vlen(d) / S3 || 1;
    if (dl > b.range) continue;
    const f = b.gm * (1 - dl / b.range) / (dl * dl + b.soft) * b.gk * S3 * .45;
    gv = vmad(gv, d, f / (dl * S3));
  }
  const gl = vlen(gv);
  F3.grav = gl;
  let spd = lerp(14, 72, F3.thr);
  // boost: the engines outmuscle any well. The pull is capped well under the boost thrust (360 u/s2), and deep
  // in a well the burn works even on an empty tank, so there is always a way out
  const burn = F3.boostOn && (F3.en > 4 || gl > 40);
  if (burn) { spd = 150; F3.en = max(0, F3.en - dt * 26); F3.boost = min(1, F3.boost + dt * 4); } else F3.boost = max(0, F3.boost - dt * 3);
  const tv = vmul(F3.f, spd);
  F3.v = vadd(F3.v, vmul(vsub(tv, F3.v), min(1, dt * 2.4)));
  const cap = burn ? 150 : 320;
  if (gl > 0) F3.v = vmad(F3.v, gv, min(1, cap / gl) * dt);
  // the zone: a soft wall that turns you round
  const q = [(F3.p[0] - F3.C[0]) / F3.A[0], (F3.p[1] - F3.C[1]) / F3.A[1], (F3.p[2] - F3.C[2]) / F3.A[2]], qd = vlen(q);
  F3.zone = qd;
  if (qd > .84) {
    const n = vnorm([q[0] / F3.A[0], q[1] / F3.A[1], q[2] / F3.A[2]]), out = vdot(F3.v, n), k = (qd - .84) / .16;
    F3.v = vmad(F3.v, n, -k * k * 260 * dt - (out > 0 ? out * min(1, dt * 3 * k) : 0));
    if (qd > 1) {                                  // past the edge: the autopilot steers the nose back in
      const home = vnorm(vsub(F3.C, F3.p)), ax = vcross(F3.f, home), s = vlen(ax);
      if (s > .01) { const a = min(asin(min(1, s)), dt * 1.4 * (qd - .95) * 6); const axn = vmul(ax, 1 / s); F3.f = vrot(F3.f, axn, a); F3.u = vrot(F3.u, axn, a); fpTurn(0, 0, 0); }
    }
    if (qd > 1.18) F3.p = vadd(F3.C, [q[0] / qd * 1.18 * F3.A[0], q[1] / qd * 1.18 * F3.A[1], q[2] / qd * 1.18 * F3.A[2]]);
  }
  F3.p = vmad(F3.p, F3.v, dt);
  { const bh = F3.bh; if (bh && vlen(vsub(bh.c, F3.p)) < bh.rs * 1.04) { fpWarp(bh); return; } }
  // bump into things
  const bump = (c, R, dmg) => {
    const d = vsub(F3.p, c), l = vlen(d);
    if (l >= R + 3 || l < .001) return false;
    const n = vmul(d, 1 / l);
    F3.p = vmad(c, n, R + 3);
    const vn = vdot(F3.v, n);
    if (vn < 0) F3.v = vmad(F3.v, n, -vn * 1.6);
    if (dmg && P.inv <= 0) { hurtPlayer(dmg); F3.shk = .4; }
    return true;
  };
  for (const b of bodies) {
    if (b.kind != 'planet' && b.kind != 'star') continue;
    bump(bodyPos(b), b.r * S3, b.kind == 'star' ? 22 : 10);
  }
  for (const o of F3.rocks) bump(o.p, o.R, 5);
}
// ---------- guns ----------
function fpMuzzle(side) { return vadd(vadd(F3.p, vmul(F3.r, side * 3.2)), vadd(vmul(F3.u, -2.2), vmul(F3.f, 3))); }
function fpAimTarget(cone) {
  let best = null, bs = cone;
  for (const s of F3.list) {
    if (s.inv || s.shd) continue;
    const d = vsub(s._p, F3.p), l = vlen(d);
    if (l > 900 || l < 1) continue;
    const c = vdot(d, F3.f) / l;
    if (c < .5) continue;
    const ang = acos(min(1, c)) - atan(extOf(s) / l) * .7;
    if (ang < bs) { bs = ang; best = s; }
  }
  return best;
}
const acos = Math.acos, asin = Math.asin, atan = Math.atan;
function fpFire(dt) {
  F3.cd -= dt;
  F3.en = min(100, F3.en + dt * (F3.boostOn ? 4 : 24));
  if (P.dead) return;
  const w = FPW[F3.wpn], tgt = fpAimTarget(.06);
  F3.aim = tgt;
  const want = F3.testFire || fpHeld('fire') || inp.fire || (autoFire && inp.touch && tgt && !F3.locked);
  if (!want || F3.cd > 0) return;
  if (F3.en < w.en) { if (F3.cd < -.3) { sfx('tick'); F3.cd = .25; } return; }
  const rk = min(4, P.st.rate * P.perk.rate * (P.rmulT > 0 ? P.rmul : 1));
  F3.cd = 1 / (w.rate * rk);
  F3.en -= w.en;
  const dk = dmgK() * (P.bmulT > 0 ? 1 + (P.bmul - 1) * .25 : 1);
  // aim point: the target's lead position if one is under the cross, else far along the nose
  let aimP = vmad(F3.p, F3.f, 600);
  if (tgt && w.spd) { const l = vlen(vsub(tgt._p, F3.p)); aimP = vmad(tgt._p, tgt._v || [0, 0, 0], l / w.spd); }
  F3.side = -(F3.side || 1);
  const mz = fpMuzzle(F3.side);
  sfx(w.snd, rnd(.9, 1.1));
  fpAdd(vmad(mz, F3.f, 2), F3.v, .5, w.col.map(c => c * 1.5), 1, .05, 1);
  if (w.id == 'rail') {
    const end = vmad(F3.p, F3.f, 1100), hits = [];
    let stop = 1100;
    for (const b of bodies) { if (b.kind != 'planet' && b.kind != 'star' && b.kind != 'hole') continue; const t = raySphere(F3.p, F3.f, bodyPos(b), b.r * S3); if (t > 0 && t < stop) stop = t; }
    for (const o of F3.rocks) { const t = raySphere(F3.p, F3.f, o.p, o.R); if (t > 0 && t < stop) stop = t; }
    for (const s of F3.list) { const t = raySphere(F3.p, F3.f, s._p, extOf(s) * .9 + 2); if (t > 0 && t < stop) hits.push(s); }
    for (const s of hits) { fpHit(s, w.dmg * dk); fpSpark(s._p, w.col, 10); }
    F3.beams.push({ a: mz, b: stop < 1100 ? vmad(F3.p, F3.f, stop) : end, t: .32, m: .32, col: w.col });
    shake(1.2); F3.shk = .15;
    return;
  }
  const nb = w.id == 'pulse' ? min(5, gunBarrels()) : 1;
  for (let i = 0; i < (w.n || nb); i++) {
    let dir = vnorm(vsub(aimP, mz));
    if (w.n) dir = vnorm(vadd(dir, vadd(vmul(F3.r, rnd(-.07, .07)), vmul(F3.u, rnd(-.07, .07)))));
    else if (nb > 1) dir = vnorm(vadd(dir, vmul(F3.r, (i - (nb - 1) / 2) * .025)));
    F3.bul.push({ p: mz.slice(), v: vadd(vmul(dir, w.spd), F3.v), w, dmg: w.dmg * dk, life: w.id == 'missile' ? 4 : 2.4, tgt: w.id == 'missile' ? F3.lock || fpAimTarget(.45) : null, sp: w.spd });
  }
}
function raySphere(o, d, c, R) {
  const oc = vsub(o, c), b = vdot(oc, d), q = vdot(oc, oc) - R * R, h = b * b - q;
  if (h < 0) return -1;
  const t = -b - sqrt(h);
  return t > 0 ? t : -b + sqrt(h) > 0 ? .001 : -1;
}
// number enemies only yield to arithmetic: a hit spends a round of the best math gun that applies
function fpNumHit(e) {
  if ((e._nc || 0) > timeNow) return;
  e._nc = timeNow + .22;
  let best = null, br = e.iq ? iqPar(e.v, e.iq, mguns.map(g0 => g0.q.id)) : 1e9;      // an inequality only takes a round that brings it nearer its band
  if (br < 0) br = 1e9;
  // (a fraction takes the gun that leaves the fewest rounds as well: the least numerator is not the shortest way)
  // a plain number takes the gun that leaves the least; on a clock the least is a trap (-3 from 1 goes round for ever),
  // so there the gun is the one whose result is the fewest rounds from twelve
  const ids = mguns.map(g0 => g0.q.id);
  for (const g0 of mguns) {
    if (g0.ammo <= 0 || g0.cd > 0) continue;
    const fr = e.dn ? mgFrac(e.v, e.dn, g0.q) : null, r = e.eq ? eqRank(e.eq.L, g0.q, mguns) : e.dn ? fr && fr[0] : e.iq ? iqApply(e.v, g0.q) : numLinked(e).every(o => mgApply(o.v, g0.q, o.mod) !== null) ? mgApply(e.v, g0.q, e.mod) : null;      // a linked group takes a round only together
    if (r === null) continue;
    const cost = e.iq ? iqPar(r, e.iq, ids) : e.mod ? mgPar(r, ids, e.mod) : e.dn ? mgPar(r, ids, 0, fr[1]) : abs(r);      // a fraction, like a clock, by the rounds still to go
    if (cost >= 0 && cost < br) { br = cost; best = g0; }
  }
  if (!best) { e.nope = .3; sfx('tick', .6, .6); return; }
  const q = mgTake(best);
  e._op = { txt: mgLabel(q), c: numBtnCol(q), t: timeNow + .6 };
  numStruck(e, { q, x: e.x, y: e.y });
}
function fpHit(s, dmg) {
  if (s.dead) return;
  if (s.num && !s.open) { fpNumHit(s); if (s.dead) fpBoom(s); return; }      // an open inequality takes ordinary damage below
  const nd = drops.length;
  s._k = 1;
  const r = damage(s, dmg, P);
  if (!r) s._k = 0;
  if (s.dead) fpBoom(s);
  for (let i = nd; i < drops.length; i++) drops[i]._a = s._a;      // loot appears where the thing blew up in 3D
}
function fpSplash(c, R, dmg) {
  for (const s of F3.list) {
    if (s.dead || !s._p) continue;
    if (vlen(vsub(s._p, c)) < R + extOf(s) * .6) fpHit(s, dmg);
  }
}
function fpBullets(dt) {
  for (const b of F3.bul) {
    b.life -= dt;
    if (b.life <= 0) { if (b.w.splash) fpExplode(b); b.dead = true; continue; }
    if (b.w.id == 'missile') {                       // homing: turn towards the lock, speed up
      if (b.tgt && (b.tgt.dead || !b.tgt._p)) b.tgt = null;
      b.sp = min(330, b.sp + dt * 220);
      let dir = vnorm(b.v);
      if (b.tgt) {
        const want = vnorm(vsub(b.tgt._p, b.p)), ax = vcross(dir, want), s = vlen(ax);
        if (s > .001) dir = vrot(dir, vmul(ax, 1 / s), min(asin(min(1, s)), dt * 3.4));
      }
      b.v = vmul(dir, b.sp);
      if (chance(dt * 60)) fpAdd(b.p, vmul(dir, -6), 1.2, [.9, .45, .2], 0, .5, 0, vmul(b.v, -.05));
    }
    const np = vmad(b.p, b.v, dt);
    let hit = null;
    for (const s of F3.list) {
      if (s.dead || !s._p) continue;
      const R = extOf(s) * .9 + (b.w.id == 'plasma' ? 3 : 1.5);
      if (abs(s._p[0] - np[0]) > R + 12 || abs(s._p[2] - np[2]) > R + 12) continue;
      if (segDist(b.p, np, s._p) < R) { hit = s; break; }
    }
    let wall = false;
    if (!hit) {
      for (const bd of bodies) { if (bd.kind != 'planet' && bd.kind != 'star' && bd.kind != 'hole') continue; if (vlen(vsub(np, bodyPos(bd))) < bd.r * S3) { wall = true; break; } }
      if (!wall) for (const o of F3.rocks) if (vlen(vsub(np, o.p)) < o.R) { wall = true; break; }
    }
    b.p = np;
    if (hit || wall) {
      b.dead = true;
      if (b.w.splash) fpExplode(b);
      else { if (hit) fpHit(hit, b.dmg); fpSpark(b.p, b.w.col, 5); }
    }
  }
  F3.bul = F3.bul.filter(b => !b.dead);
}
function segDist(a, b, c) {
  const ab = vsub(b, a), t = clamp(vdot(vsub(c, a), ab) / (vdot(ab, ab) || 1), 0, 1);
  return vlen(vsub(vmad(a, ab, t), c));
}
function fpExplode(b) {
  fpSplash(b.p, b.w.splash, b.dmg * .75);
  for (const s of F3.list) if (!s.dead && s._p && vlen(vsub(s._p, b.p)) < extOf(s) + 4) { fpHit(s, b.dmg * .4); break; }
  fpAdd(b.p, [0, 0, 0], b.w.splash * .55, b.w.col.map(c => c * 1.4), 1, .22, 1);
  fpSpark(b.p, b.w.col, 18);
  sfx('boom', rnd(1.1, 1.3));
}
// enemy fire
function fpEnemyBullets(dt) {
  for (const e of F3.eb) {
    e.life -= dt;
    const np = vmad(e.p, e.v, dt);
    if (!P.dead && segDist(e.p, np, F3.p) < e.r + 3.2) {
      e.dead = true;
      if (P.perk.horizon && chance(.5)) { fpSpark(np, [1, 1, 3], 6); continue; }
      hurtPlayer(e.dmg); F3.shk = .3;
      fpSpark(np, e.col, 8);
      continue;
    }
    e.p = np;
    if (e.life <= 0) e.dead = true;
  }
  F3.eb = F3.eb.filter(e => !e.dead);
}
// ---------- particles ----------
function fpAdd(p, v, size, col, shape, life, hot, dv) {
  if (F3.fx.length > 1600) F3.fx.splice(0, 200);
  F3.fx.push({ p: p.slice(), v: dv ? vadd(v, dv) : v, s: size, c: col, sh: shape, l: life, m: life, hot });
}
function fpSpark(p, col, n) {
  for (let i = 0; i < n; i++) {
    const d = vnorm([rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)]);
    fpAdd(p, vmul(d, rnd(20, 70)), rnd(.5, 1.1), col.map(c => c * rnd(.6, 1.2)), 0, rnd(.15, .45), 1);
  }
}
function fpBoom(s) {
  if (s._x || !s._p) return;
  s._x = 1;
  const R = extOf(s), rp = (s.K && s.K.ramp) || 'vonmlk';
  const n = clamp(round(R * 2.2), 10, 60);
  for (let i = 0; i < n; i++) {
    const d = vnorm([rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)]), ch = rp[floor(rnd(rp.length))];
    fpAdd(s._p, vmul(d, rnd(10, 30 + R * 3)), rnd(.6, 1.6) * (R > 14 ? 1.6 : 1), hdr(ch, rnd(1.5, 4)), 0, rnd(.3, .9), 1);
  }
  fpAdd(s._p, [0, 0, 0], R * 1.3, hdr(rp[1] || 'n', 3.5), 1, .18, 1);
  fpAdd(s._p, [0, 0, 0], R * .7, [6, 5, 4], 1, .09, 1);
  if (R > 16) shake(1.5);
}
function fpFxStep(dt) {
  for (const f of F3.fx) { f.l -= dt; f.p = vmad(f.p, f.v, dt); f.v = vmul(f.v, 1 - min(1, dt * 1.8)); }
  F3.fx = F3.fx.filter(f => f.l > 0);
  for (const b of F3.beams) b.t -= dt;
  F3.beams = F3.beams.filter(b => b.t > 0);
}
// ---------- loot ----------
function fpDrops(dt) {
  for (const d of drops) {
    if (d.dead) continue;
    if (d._a === undefined) d._a = 0;
    const p = lift(d.x, d.y, d._a), dv = vsub(F3.p, p), l = vlen(dv);
    if (l < 60 && !P.dead) {                           // a short-range magnet: loot drifts in
      const k = min(1, dt * (2 + 60 / (l + 4)));
      d.x += dv[0] / S3 * k * .5; d.y += dv[2] / S3 * k * .5; d._a += dv[1] * k * .5;
    }
    if (l < 9 && !P.dead) { d.dead = true; collect(d); fpSpark(F3.p, [1, 3, 2], 10); }
  }
  prune(drops);
}

// ---------- screen ----------
let fpTouch = new Map();
const FPB = () => {      // touch buttons, logical px
  const r = 15;
  return {
    fire: { x: W - 22, y: H - 48, r: r + 2 },
    wpn: { x: W - 58, y: H - 40, r: 11 },
    boost: { x: W - 22, y: H - 88, r: 11 },
  };
};
function fpHeld(role) { for (const t of fpTouch.values()) if (t.role == role) return true; return false; }
function fpStick() {
  for (const t of fpTouch.values()) if (t.role == 'stick') {
    const dx = (t.x - t.sx) / 24, dy = (t.y - t.sy) / 24, l = hypot(dx, dy);
    return l > 1 ? [dx / l, dy / l] : [dx, dy];
  }
  return null;
}
addEventListener('pointerdown', e => {
  if (scrName != 'fp' || pzOn()) return;
  const p = toLogical(e), q = toLogical(e, 1);      // p picks the button drawn under the finger, q is the finger itself (the stick)
  if (e.pointerType == 'mouse') {
    F3.mouse = true;
    if (e.button == 2) { fpNextWeapon(1); return; }
    if (!F3.paused && !F3.locked && p.y > 14 && cv.requestPointerLock) { try { const r = cv.requestPointerLock(); if (r && r.catch) r.catch(() => { }); } catch (er) { /* no lock: steer by cursor */ } }
    return;
  }
  if (F3.paused || p.y < 14) return;
  const B = FPB();
  let role = 'stick';
  for (const k in B) if (hypot(p.x - B[k].x, p.y - B[k].y) < B[k].r + 4) role = k;
  if (role == 'wpn') { fpNextWeapon(1); role = 'ui'; }
  fpTouch.set(e.pointerId, { role, sx: q.x, sy: q.y, x: q.x, y: q.y });
});
addEventListener('pointermove', e => {
  if (scrName != 'fp') return;
  if (e.pointerType == 'mouse') { F3.mouse = true; if (F3.locked) { F3.mdx += e.movementX || 0; F3.mdy += e.movementY || 0; } return; }
  const t = fpTouch.get(e.pointerId);
  if (!t) return;
  const p = toLogical(e, 1);
  t.x = p.x; t.y = p.y;
});
const fpUp = e => fpTouch.delete(e.pointerId);
addEventListener('pointerup', fpUp);
addEventListener('pointercancel', fpUp);
addEventListener('contextmenu', e => { if (scrName == 'fp') e.preventDefault(); });
addEventListener('wheel', e => { if (scrName == 'fp' && abs(e.deltaY) > 2 && timeNow - (F3.wheelT || 0) > .15) { F3.wheelT = timeNow; fpNextWeapon(e.deltaY > 0 ? 1 : -1); } }, { passive: true });
document.addEventListener('pointerlockchange', () => {
  const was = F3.locked;
  F3.locked = document.pointerLockElement == cv;
  if (was && !F3.locked && scrName == 'fp' && !P.dead && !pzOn()) { F3.paused = true; F3.unlockT = timeNow; }      // Esc released the mouse: pause
});
addEventListener('keydown', e => {
  if (scrName != 'fp' || inp.typing || pzOn()) return;
  const c = e.code;
  if (/^Digit[1-5]$/.test(c)) { F3.wpn = +c.slice(-1) - 1; sfx('wpn'); }
  if (c == 'Tab' || c == 'KeyR') fpNextWeapon(1);
  if (c == 'KeyV' && !e.repeat) F3.leave = true;
});
addEventListener('keydown', e => { if (scrName == 'play' && e.code == 'KeyV' && !e.repeat && !inp.typing) F3.want = true; });
// the 2D screen asks: did the player press V since the last frame?
function fpWant() { const w = F3.want; F3.want = false; return w; }
function fpNextWeapon(d) { F3.wpn = (F3.wpn + d + FPW.length) % FPW.length; sfx('wpn'); }

SCR.fp = {
  enter() { fpTouch.clear(); F3.leave = false; if (typeof musicMode == 'function') musicMode(waveN > WAVES_PER_ROUND ? 'boss' : 'game'); fpUploadNebula(); },
  leave: fpLeave,
  frame(dt) {
    fireBtns = []; mathBtns = [];
    if (pzOn()) { gameSpeed = 1; pzFrame(dt); return; }
    if (inp.pause && timeNow - (F3.unlockT || -9) < .4) inp.pause = false;      // the Esc that released the mouse already paused
    if (!P.dead && (inp.pause || (inp.blur && !F3.paused))) { F3.paused = inp.blur ? true : !F3.paused; sfx('click'); if (F3.paused && document.exitPointerLock) document.exitPointerLock(); }
    if (F3.leave) { F3.leave = false; setScreen('play'); return; }
    gameSpeed = F3.paused ? 0 : slowMo;
    if (F3.paused) return;
    F3.t += dt; F3.hint -= dt; F3.warp = max(0, (F3.warp || 0) - dt * 1.3);
    fpControls(dt);
    fxStep(dt);
    fxs.fovT = 0; fxs.turnT = 0;
    const tt = P.slow > 0 ? [.75, .9, 1.2] : [1, 1, 1];
    for (let i = 0; i < 3; i++) fxs.tint[i] += (tt[i] - fxs.tint[i]) * min(1, dt * 6);
    if (W != F3.lastW) { F3.p[0] += (W - F3.lastW) / 2 * S3; F3.C[0] = W * S3 / 2; F3.A[0] = W * S3 / 2 + 120; F3.lastW = W; }
  },
  update(dt) {
    if (F3.paused || pzOn()) return;
    P.x = clamp(F3.p[0] / S3, 4, W - 4); P.y = clamp(F3.p[2] / S3, TOPY, H - 30);
    const prev = F3.list || [];
    for (const s of prev) if (s._p) s._v = s._q ? vmul(vsub(s._p, s._q), 1 / dt) : [0, 0, 0], s._q = s._p;
    fpWorldStep(dt);
    // deep in a hole's well the outside clock runs fast: the world gets extra steps (up to 3x)
    for (F3.tdA += (F3.td || 1) - 1; F3.tdA >= 1 && scrName == 'fp'; F3.tdA--) fpWorldStep(dt);
    if (scrName != 'fp') return;
    mgTick(mguns, dt);
    F3.list = fpTargetsList(dt);
    for (const s of F3.tracked) if (s.dead && !s._x) fpBoom(s);
    F3.tracked = F3.list;
    fpFly(dt);
    fpFire(dt);
    fpBullets(dt);
    fpEnemyBullets(dt);
    fpDrops(dt);
    fpFxStep(dt);
    // ram: flying into something hurts both
    if (!P.dead) for (const s of F3.list) {
      if (s.dead) continue;
      const d = vsub(F3.p, s._p), l = vlen(d), R = extOf(s) * .8 + 3;
      if (l < R && l > .01) {
        F3.p = vmad(s._p, d, R / l);
        F3.v = vmad(F3.v, vmul(d, 1 / l), 40);
        if (P.inv <= 0) { hurtPlayer(isFoe(s) && HOMING.has(s.k) ? 8 : 10); F3.shk = .4; }
        fpHit(s, isFoe(s) && HOMING.has(s.k) ? 99 : 3);
      }
    }
    if (F3.shk > 0) F3.shk -= dt;
    // missile lock: the target nearest the cross inside a wide cone
    if (FPW[F3.wpn].id == 'missile') {
      const t = fpAimTarget(.32);
      if (t != F3.lock) { F3.lock = t; F3.lockT = 0; if (t) sfx('tick'); } else F3.lockT += dt;
    } else F3.lock = null;
    F3.zoneT = F3.zone > .9 ? F3.zoneT + dt : 0;
  },
  draw(dt) {
    if (!F3.list) F3.list = fpTargetsList(0);
    fpRender();
    fpHud(dt);
    drawBanner(F3.paused ? 0 : dt);
    if (F3.paused) fpPauseMenu();
    if (pzOn()) pzDraw();
  },
};

// ---------- rendering ----------
const IB = { f: new Float32Array(20 * 512), u: new Uint32Array(512), n: 0 };
const BB = { f: new Float32Array(12 * 4096), n: 0 };
function fpInst(m, p, vs, q, fx = [0, 1, 0, 0], lt) {
  if (!m || IB.n >= 512) return;
  const o = IB.n * 20, f = IB.f;
  f[o] = p[0]; f[o + 1] = p[1]; f[o + 2] = p[2]; f[o + 3] = vs;
  f[o + 4] = q[0]; f[o + 5] = q[1]; f[o + 6] = q[2]; f[o + 7] = q[3];
  f[o + 8] = m.d[0]; f[o + 9] = m.d[1]; f[o + 10] = m.d[2]; f[o + 11] = m.N;
  f[o + 12] = fx[0]; f[o + 13] = fx[1]; f[o + 14] = fx[2]; f[o + 15] = fx[3];
  const l = lt || fpLight(p);
  f[o + 16] = l[0]; f[o + 17] = l[1]; f[o + 18] = l[2]; f[o + 19] = l[3];
  IB.u[IB.n++] = m.root;
}
// a billboard or a streak from a to b; shape 0 square, 1 round, 2 ring
function fpBB(a, b, size, col, shape = 0) {
  if (BB.n >= 4096) return;
  const o = BB.n++ * 12, f = BB.f;
  f[o] = a[0]; f[o + 1] = a[1]; f[o + 2] = a[2]; f[o + 3] = size;
  f[o + 4] = b[0]; f[o + 5] = b[1]; f[o + 6] = b[2]; f[o + 7] = shape;
  f[o + 8] = col[0]; f[o + 9] = col[1]; f[o + 10] = col[2]; f[o + 11] = 1;
}
let fpStars = [];
function fpLight(p) {
  let best = null, bd = 1e12;
  for (const s of fpStars) { const d = vsub(s, p), l = vdot(d, d); if (l < bd) { bd = l; best = d; } }
  if (!best) return [.45, .8, .35, 1];
  const n = vnorm(best);
  return [n[0], n[1], n[2], 1.35];
}
const Q0 = [0, 0, 0, 1];
function fpView() {
  const e = F3.p, f = F3.f;
  let r = F3.r, u = F3.u;
  const sh = (fxs.shake * .004 + max(0, F3.shk) * .02) * (P.dead ? 0 : 1);
  if (sh) { const a = rnd(-sh, sh); r = vrot(r, f, a); u = vrot(u, f, a); }
  const fovB = 1.25 + F3.boost * .16;
  const hf = tan(fovB / 2);                    // horizontal half-fov
  let tY = hf * H / W;
  tY = clamp(tY, .55, 1.3);
  if (F3.bh) { const k = clamp((F3.bh.al - .25) / 1.35, 0, 1); tY *= 1 + 1.6 * k * k * (3 - 2 * k); }   // wide angle near a hole: there is a whole sky to fit
  const tX = tY * W / H;
  F3.tan = [tX, tY]; F3.focal = H / 2 / tY;
  const n = .5, fr = 3000, A = (fr + n) / (n - fr), B = 2 * fr * n / (n - fr);
  const Pm = [1 / tX, 0, 0, 0, 0, 1 / tY, 0, 0, 0, 0, A, -1, 0, 0, B, 0];
  const Vm = [r[0], u[0], -f[0], 0, r[1], u[1], -f[1], 0, r[2], u[2], -f[2], 0, -vdot(r, e), -vdot(u, e), vdot(f, e), 1];
  const M = F3.VP;
  for (let c = 0; c < 4; c++) for (let rr = 0; rr < 4; rr++) {
    let s = 0;
    for (let k = 0; k < 4; k++) s += Pm[k * 4 + rr] * Vm[c * 4 + k];
    M[c * 4 + rr] = s;
  }
  F3.IV = new Float32Array([r[0], r[1], r[2], 0, u[0], u[1], u[2], 0, -f[0], -f[1], -f[2], 0, 0, 0, 0, 1]);
}
const tan = Math.tan;
// world -> logical screen px; null when behind
function fpProj(p) {
  const M = F3.VP, x = p[0], y = p[1], z = p[2];
  const w = M[3] * x + M[7] * y + M[11] * z + M[15];
  if (w < .5) return null;
  const cx = (M[0] * x + M[4] * y + M[8] * z + M[12]) / w, cy = (M[1] * x + M[5] * y + M[9] * z + M[13]) / w;
  return [(cx * .5 + .5) * W, (.5 - cy * .5) * H, w];
}
function fpScene() {
  IB.n = 0; BB.n = 0;
  fpStars = [];
  for (const b of bodies) if (b.kind == 'star' && !b.dead) fpStars.push(bodyPos(b));
  // the asteroid field
  const fm = F3.field;
  fpInst(fm, F3.C, fm.vs, Q0, [0, 1, 0, 0], [.4, .8, .3, 1.1]);
  // celestial bodies
  for (const b of bodies) {
    if (b.dead) continue;
    const p = bodyPos(b);
    if (b.kind == 'planet') {
      const q = qMul(qAxis([1, 0, 0], b.rt * .8), qAxis([0, 1, 0], timeNow * .12 * sign(b.spin)));
      fpInst(planetModel(b), p, 1, q);
    } else if (b.kind == 'star') {
      fpInst(starModel(b), p, 1, qAxis([0, 1, 0], timeNow * .1), [b.flash > 0 ? .5 : 0, 1 + (b.pul ? .6 * sin(timeNow * 9) : 0), 0, 0]);
      { const R = b.r * S3, k = clamp((vlen(vsub(p, F3.p)) - R * 1.5) / (R * 5), 0, 1); if (k > 0) fpBB(p, p, R * 2.6, hdr(STAR_GLOW[b.sub] || 'm', .9 * k), 3); }
    } else if (b.kind == 'hole') {
      fpInst(holeModel(b), p, 1, qMul(qAxis([1, 0, 0], .35 + b.rt * .3), qAxis([0, 1, 0], timeNow * .9 * sign(b.spin))), [0, .38, 0, 0]);
      const s = fpProj(p);
      if (s && fxs.lens.length < 4 && !(F3.bh && F3.bh.b == b)) fxs.lens.push({ x: s[0], y: s[1], r: b.r * S3 * F3.focal / s[2], s: 2.2 });
    }
  }
  // everything that can be shot
  const seen = new Set();
  const draw = s => {
    if (seen.has(s) || s.dead || !s._p) return;
    seen.add(s);
    let m = null, vs = S3, q = Q0;
    if (s.orb && s.orb.rock) m = rockModel(s.r * S3, (s.ia * 1000) | 0), vs = 1, q = qAxis(vnorm([1, .4, .2]), timeNow * (s.dr || .5) * .3);
    else if (s.spr) m = spriteModel(s.spr, s.T === FOE_T || s.T === PANEL_T ? floor((s.t || timeNow) * 3) % 2 : (s.K && (s.K.core || s.K.gen) ? floor(timeNow * 4) % 2 : 0));
    else if (s.T === BOSSPART_T) m = hullModel(s.r || s.hw || 6, s.r || s.hh || 6, !!s.r);
    if (!m) m = hullModel(s.hw || s.r || 3, s.hh || s.r || 3, !!s.r);
    if (isFoe(s)) {
      const d = vsub(F3.p, s._p);
      q = qYP(atan2(d[0], d[2]), -atan2(d[1], hypot(d[0], d[2])) * .6);
      if (s.sh > 0) fpBB(s._p, s._p, extOf(s) + 5, [.2, 1.6, 1.4], 2);
    } else if (s.loose) q = qAxis(vnorm([.3, 1, .5]), timeNow * 2 + s.cx);
    else if (s.orb && !s.orb.rock) q = qAxis([0, 1, 0], -(s.orb.a + s.ia) + PI / 2);
    fpInst(m, s._p, vs, q, [s.flash > 0 ? .8 : 0, 1, s.shd ? .5 : 0, 0]);
    if (s.K && s.K.core) fpBB(s._p, s._p, 7, [3, .6, 1.4], 1);
  };
  for (const s of F3.list) draw(s);
  for (const s of looseParts) draw(s);
  // loot
  for (const d of drops) {
    if (d.dead) continue;
    const cat = DROPS[d.id].c, p = lift(d.x, d.y, d._a || 0);
    const m = spriteModel(cat == 'c' ? 'i_skull' : cat == 'g' ? 'chipW' : 'i_' + d.id) || spriteModel('chipW');
    fpInst(m, p, 1.6, qAxis([0, 1, 0], timeNow * 2.5), [0, 1, 0, 0], [0, 1, 0, 1]);
    fpBB(p, p, 7, hdr(cat == 'w' || cat == 'g' ? 'n' : cat == 'u' ? 'b' : '6', 1.6), 1);
  }
  // shots, sparks, beams
  for (const b of F3.bul) {
    const w = b.w, tail = vmad(b.p, vnorm(b.v), w.id == 'pulse' ? -9 : w.id == 'scatter' ? -4 : -2);
    fpBB(tail, b.p, w.id == 'plasma' ? 2.6 : w.id == 'missile' ? 1.1 : .55, w.col, w.id == 'plasma' ? 1 : 0);
    if (w.id == 'missile') fpBB(b.p, b.p, 2.2, [4, 2.4, 1], 1);
  }
  for (const e of F3.eb) fpBB(vmad(e.p, vnorm(e.v), -e.r * 2), e.p, e.r * .8, e.col, 1);
  for (const f of F3.fx) {
    const k = f.l / f.m, c = f.c.map(v => v * (f.hot ? k : 1));
    fpBB(f.p, f.p, f.s * (f.sh == 1 ? (1.2 - k * .4) : 1), c, f.sh);
  }
  for (const b of F3.beams) { const k = b.t / b.m; fpBB(b.a, b.b, .9 * k + .3, b.col.map(c => c * (.5 + k * 1.5)), 0); fpBB(b.a, b.b, .25, [6 * k, 6 * k, 6 * k], 0); }
  // the edge of the zone: a lattice of points that lights up as you come near
  if (F3.zone > .62) {
    const a = clamp((F3.zone - .62) / .3, 0, 1);
    if (!F3.lat) {
      F3.lat = [];
      const n = 1400, ga = PI * (3 - sqrt(5));
      for (let i = 0; i < n; i++) { const y = 1 - 2 * (i + .5) / n, q = sqrt(1 - y * y), t = i * ga; F3.lat.push([cos(t) * q, y, sin(t) * q]); }
    }
    for (const u of F3.lat) {
      const p = [F3.C[0] + u[0] * F3.A[0], F3.C[1] + u[1] * F3.A[1], F3.C[2] + u[2] * F3.A[2]], d = vlen(vsub(p, F3.p));
      if (d > 220) continue;
      const k = a * (1 - d / 220);
      fpBB(p, p, 1.1, [3 * k, .5 * k, 1.6 * k], 0);
    }
  }
}
function fpRender() {
  const gl = F3.gl;
  fpTargets();
  fpView();
  fpScene();
  fpUploadSvo();
  gl.bindFramebuffer(gl.FRAMEBUFFER, F3.main.f);
  gl.viewport(0, 0, W, H);
  gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.depthMask(true);
  gl.clearColor(0, 0, 0, 1); gl.clearDepth(1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  // sky
  gl.useProgram(F3.pSky.p); gl.bindVertexArray(F3.vaoQ);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, F3.tNeb);
  gl.uniform1i(F3.pSky.u('uN'), 0); gl.uniformMatrix4fv(F3.pSky.u('uIV'), false, F3.IV); gl.uniform2f(F3.pSky.u('uTan'), F3.tan[0], F3.tan[1]);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  // stars
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
  gl.useProgram(F3.pS.p); gl.bindVertexArray(F3.vaoS);
  gl.uniformMatrix4fv(F3.pS.u('uVP'), false, F3.VP); gl.uniform3fv(F3.pS.u('uCam'), F3.p); gl.uniform1f(F3.pS.u('uT'), timeNow);
  gl.drawArrays(gl.POINTS, 0, F3.NS);
  gl.disable(gl.BLEND);
  // voxel models
  gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS);
  gl.enable(gl.CULL_FACE); gl.cullFace(gl.FRONT);
  gl.useProgram(F3.pV.p); gl.bindVertexArray(F3.vaoV);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, F3.tSV);
  gl.uniform1i(F3.pV.u('uSV'), 0); gl.uniformMatrix4fv(F3.pV.u('uVP'), false, F3.VP); gl.uniform3fv(F3.pV.u('uCam'), F3.p); gl.uniform1f(F3.pV.u('uT'), timeNow);
  gl.bindBuffer(gl.ARRAY_BUFFER, F3.ibF); gl.bufferData(gl.ARRAY_BUFFER, IB.f.subarray(0, IB.n * 20), gl.DYNAMIC_DRAW);
  gl.bindBuffer(gl.ARRAY_BUFFER, F3.ibU); gl.bufferData(gl.ARRAY_BUFFER, IB.u.subarray(0, IB.n), gl.DYNAMIC_DRAW);
  gl.drawElementsInstanced(gl.TRIANGLES, 36, gl.UNSIGNED_SHORT, 0, IB.n);
  gl.disable(gl.CULL_FACE);
  // HDR sprites
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false);
  gl.useProgram(F3.pB.p); gl.bindVertexArray(F3.vaoB);
  gl.uniformMatrix4fv(F3.pB.u('uVP'), false, F3.VP); gl.uniform2f(F3.pB.u('uRes'), W, H); gl.uniform1f(F3.pB.u('uF'), F3.focal);
  gl.bindBuffer(gl.ARRAY_BUFFER, F3.bbB); gl.bufferData(gl.ARRAY_BUFFER, BB.f.subarray(0, BB.n * 12), gl.DYNAMIC_DRAW);
  gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, BB.n);
  gl.depthMask(true); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
  // bloom
  const pass = (prog, dst, src, dx, dy) => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, dst.f); gl.viewport(0, 0, dst.w, dst.h);
    gl.useProgram(prog.p); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, src.t);
    gl.uniform1i(prog.u('uS'), 0); gl.uniform2f(prog.u('uD'), dx, dy);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  gl.bindVertexArray(F3.vaoQ);
  pass(F3.pBr, F3.b1, F3.main, .5 / W, .5 / H);
  pass(F3.pBl, F3.b1b, F3.b1, 1 / F3.b1.w, 0); pass(F3.pBl, F3.b1, F3.b1b, 0, 1 / F3.b1.h);
  pass(F3.pBl, F3.b2, F3.b1, 1 / F3.b2.w, 0); pass(F3.pBl, F3.b2b, F3.b2, 0, 1 / F3.b2.h);
  pass(F3.pBl, F3.b2, F3.b2b, 1.6 / F3.b2.w, 0); pass(F3.pBl, F3.b2b, F3.b2, 0, 1.6 / F3.b2.h);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H);
  gl.useProgram(F3.pFin.p);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, F3.main.t);
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, F3.b1.t);
  gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, F3.b2b.t);
  gl.uniform1i(F3.pFin.u('uS'), 0); gl.uniform1i(F3.pFin.u('uB1'), 1); gl.uniform1i(F3.pFin.u('uB2'), 2);
  gl.uniform1f(F3.pFin.u('uK'), F3.half ? 1 : .6);
  gl.uniform3f(F3.pFin.u('uTint'), 1, 1, 1);
  {
    const bh = F3.bh, m = F3.IV; let h = [0, 0, -1];
    if (bh) { const d = vnorm(vsub(bh.c, F3.p)); h = [m[0] * d[0] + m[1] * d[1] + m[2] * d[2], m[4] * d[0] + m[5] * d[1] + m[6] * d[2], m[8] * d[0] + m[9] * d[1] + m[10] * d[2]]; }
    gl.uniform3f(F3.pFin.u('uH'), h[0], h[1], h[2]);
    gl.uniform4f(F3.pFin.u('uL'), bh ? bh.al : 0, bh ? min(3, bh.g) : 1, F3.warp || 0, bh && bh.al > .012 ? 1 : 0);
    gl.uniform2f(F3.pFin.u('uTan'), F3.tan[0], F3.tan[1]);
  }
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  // into the 2D scene: the HUD goes on top and the usual post pass (CRT, flashes, lensing) runs over all of it
  g.globalCompositeOperation = 'source-over';
  g.drawImage(F3.cv, 0, 0);
  fxs.sh.length = 0; fxs.zm = 0;
}

// ---------- HUD ----------
function fpHud(dt) {
  const cx = round(W / 2), cy = round(H / 2);
  // top strip
  g.fillStyle = K['0']; g.fillRect(0, 0, W, 11);
  g.fillStyle = K['3']; g.fillRect(0, 11, W, 1);
  text(score, 3, 2, K.v);
  if (sector) text(roundN + '-' + (waveN > WAVES_PER_ROUND ? T('boss') : waveN), W / 2, 2, K[TYPE_COL[sector.type]], 1);
  g.fillStyle = K.u; g.fillRect(W - 10, 2, 2, 7); g.fillRect(W - 6, 2, 2, 7);
  panel(W - 34, 1, 18, 10, K.b, K['1']); text(T3('back'), W - 25, 2, K.b, 1);
  if (tapped(W - 36, 0, 21, 13)) { sfx('click'); F3.leave = true; }
  if (tapped(W - 15, 0, 15, 13)) { sfx('click'); F3.paused = !F3.paused; if (F3.paused && document.exitPointerLock) document.exitPointerLock(); }
  if (combo > 1) { text('×' + combo, 3, 14, K.i); bar(3, 22, 18, 1, comboT / 2.8, K.i, K['2']); }
  if (boss && boss.max) {
    const fr = max(0, boss.hp) / boss.max;
    bar(30, 41, W - 60, 2, fr, K[fr > .5 ? 'i' : fr > .25 ? 'm' : 'n'], K.g);
    text(boss.name, W / 2, 45, K.i, 1);
  }
  fpCompass();
  // targets: brackets on screen, an arrow to the nearest one off screen
  let near = null, nd = 1e9, n = 0;
  for (const s of F3.list) {
    if (s.dead || !s._p || !(isFoe(s) && !s.K.noreq || s.req || s.T === BOSSPART_T)) continue;
    n++;
    const d = vlen(vsub(s._p, F3.p));
    if (d < nd) { nd = d; near = s; }
    const p = fpProj(s._p);
    if (!p || p[0] < -4 || p[0] > W + 4 || p[1] < 12 || p[1] > H) continue;
    const r = clamp(round(extOf(s) * F3.focal / p[2]) + 2, 3, 30), col = K[s.T === BOSSPART_T ? 'n' : isFoe(s) ? 'i' : 'b'];
    if (d < 700) fpBrackets(p[0], p[1], r, s == F3.lock && F3.lockT > .35 ? K['7'] : col, s == F3.lock);
    if (s.num && d < 900) {                          // the number itself, and the operation that just landed
      textS(s.eq ? eqStr(s.eq) : s.dn ? mgFrS(s.v, s.dn) : s.iq ? s.v + '  ' + iqStr(s.iq) : s.v, p[0] + 1, p[1] - r - 9, K[s.nope > 0 ? 'i' : s.open ? 'r' : s.v > 99 ? 'n' : s.v > 9 ? 'o' : 'b'], 1);
      if (s._op && s._op.t > timeNow) text(s._op.txt, p[0] + r + 3, p[1] - 3, s._op.c);
      if (s.mod) {                                   // a clock: a dial beside the number, the hand on its hour
        const dx = p[0] - 12, dy = p[1] - r - 6, a = (s.va % s.mod + s.mod) % s.mod * TAU / s.mod;
        disc(dx, dy, 5, K['1']); circ(dx, dy, 5, K[s.bell > 0 ? 'n' : 'u']); px(dx, dy - 5, K.n);
        line(dx, dy, dx + sin(a) * 4, dy - cos(a) * 4, K['7']);
      }
    }
  }
  F3.nearest = near;
  if (near) {
    const p = fpProj(near._p);
    if (!p || p[0] < 0 || p[0] > W || p[1] < 12 || p[1] > H) {
      const d = vsub(near._p, F3.p), x = vdot(d, F3.r), y = vdot(d, F3.u), a = atan2(-y, x), R = 30;
      const ax = cx + cos(a) * R, ay = cy + sin(a) * R;
      for (let i = 0; i < 5; i++) for (let j = -i; j <= i; j++) {
        const bx = ax + cos(a) * (2 - i) - sin(a) * j * .7, by = ay + sin(a) * (2 - i) + cos(a) * j * .7;
        px(bx, by, K[floor(timeNow * 6) % 2 ? 'i' : 'j']);
      }
    }
  }
  // crosshair
  const ch = F3.aim ? K.n : K.b;
  g.fillStyle = ch;
  g.fillRect(cx - 6, cy, 3, 1); g.fillRect(cx + 4, cy, 3, 1); g.fillRect(cx, cy - 6, 1, 3); g.fillRect(cx, cy + 4, 1, 3);
  px(cx, cy, K['7']);
  if (F3.aim) { const p = fpProj(F3.aim._p); if (p) circ(p[0], p[1], 2, K.n); }
  // bottom console
  const by = H - 26;
  g.fillStyle = K['0']; g.fillRect(0, by, W, 26);
  g.fillStyle = K['3']; g.fillRect(0, by, W, 1);
  const touch = inp.touch, bw = W - 4, fr = P.hp / P.max, low = fr < .3 && floor(timeNow * 6) % 2;
  spr('i_repair', 7, by + 6);
  bar(13, by + 4, bw - 13, 4, fr, K[low ? '7' : fr > .5 ? 'b' : fr > .25 ? 'n' : 'i']);
  text(T3('en'), 3, by + 10, K.e);
  bar(17, by + 12, bw - 17, 2, F3.en / 100, K[F3.en < 25 ? 'i' : 'e']);
  // gun rack
  const gw = 15, gx0 = touch ? 4 : round((W - FPW.length * gw) / 2);
  for (let i = 0; i < FPW.length; i++) {
    const x = gx0 + i * gw, on = i == F3.wpn;
    panel(x, by + 15, gw - 1, 10, on ? K.n : K['3'], on ? K['2'] : K['1']);
    spr(FPW[i].icon, x + 7, by + 20);
    if (!touch && on) text(i + 1, x + gw - 3, by + 16, K.n, 2);
  }
  text(T3(FPW[F3.wpn].id), (touch ? gx0 + FPW.length * gw + 3 : gx0 + FPW.length * gw + 4), by + 17, K.n);
  // speed tape on the left of the cross
  const sp = round(vlen(F3.v));
  text(sp, cx - 14, cy + 9, K['6'], 2);
  if (F3.boost > .1) text(T3('boost'), cx + 14, cy + 9, K.m);
  text(T3('left') + ' ' + n, W - 4, W < 300 ? 31 : 14, K.u, 2);
  // zone warning
  if (F3.zone > .9 && floor(timeNow * 4) % 2) textS(T3('zone'), W / 2, cy - 26, K.i, 1);
  if (F3.zone > .84) { const a = clamp((F3.zone - .84) * 3, 0, .6); glowRect(0, 12, 2, by - 12, K.i, a); glowRect(W - 2, 12, 2, by - 12, K.i, a); }
  // hints
  if (F3.hint > 0 && !P.dead) {
    const ks = touch ? ['t1', 't2'] : ['k1', 'k2', 'k3'];
    let hy = cy + 22;
    for (const k of ks) for (const ln of wrapText(T3(k), W - 8)) { textS(ln, W / 2, hy, K.u, 1); hy += 10; }
  }
  if (!touch && F3.mouse && !F3.locked && !F3.paused && floor(timeNow * 2) % 2) textS(T3('click'), W / 2, cy - 40, K.o, 1);
  if (!F3.locked && F3.mouse && !touch && inp.mx != null) { circ(inp.mx, inp.my, 2, K['6']); }
  if (touch) fpTouchUi();
}
function fpBrackets(x, y, r, col, big) {
  g.fillStyle = col;
  const l = big ? 4 : 2;
  for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const ex = round(x + sx * r), ey = round(y + sy * r);
    g.fillRect(sx < 0 ? ex : ex - l + 1, ey, l, 1);
    g.fillRect(ex, sy < 0 ? ey : ey - l + 1, 1, l);
  }
}
// heading tape: N is where the top of the 2D field lies; enemies show as blips, up/down marks say climb or dive
function fpCompass() {
  const w = min(W - 70, 220), x0 = round((W - w) / 2), y0 = 14, cx = x0 + w / 2;
  g.fillStyle = K['0']; g.fillRect(x0, y0, w, 13);
  g.fillStyle = K['3']; g.fillRect(x0, y0 + 13, w, 1);
  const fh = [F3.f[0], F3.f[2]], fl = hypot(fh[0], fh[1]);
  const hd = fl > .05 ? atan2(fh[0], -fh[1]) : atan2(F3.u[0] * -sign(F3.f[1]), F3.u[2] * sign(F3.f[1]));
  const span = PI / 2, k = w / 2 / span;
  for (let deg = 0; deg < 360; deg += 15) {
    let a = deg / 180 * PI - hd;
    a = atan2(sin(a), cos(a));
    if (abs(a) > span) continue;
    const x = round(cx + a * k);
    const card = deg % 90 == 0;
    g.fillStyle = K[card ? 'u' : '4']; g.fillRect(x, y0 + (card ? 9 : 11), 1, card ? 4 : 2);
    if (card) text(LANG ? 'СВЮЗ'[deg / 90] : 'NESW'[deg / 90], x, y0 + 1, deg == 0 ? K.n : K.t, 1);
  }
  // the battle's centre
  const blip = (p, col, big) => {
    const d = vsub(p, F3.p), a0 = atan2(vdot(d, F3.r), vdot(d, F3.f)), el = atan2(vdot(d, F3.u), hypot(vdot(d, F3.r), vdot(d, F3.f)));
    const edge = abs(a0) > span, x = round(cx + clamp(a0, -span, span) * k);
    g.fillStyle = col;
    if (edge) { g.fillRect(x - (a0 < 0 ? 0 : 1), y0 + 5, 2, 3); return; }
    g.fillRect(x - (big ? 1 : 0), y0 + 6, big ? 3 : 1, big ? 3 : 2);
    if (el > .25) { g.fillRect(x, y0 + 3, 1, 1); g.fillRect(x - 1, y0 + 4, 3, 1); }
    else if (el < -.25) { g.fillRect(x - 1, y0 + 10, 3, 1); g.fillRect(x, y0 + 11, 1, 1); }
  };
  blip([F3.C[0], 0, F3.C[2]], K.e, false);
  for (const s of F3.list) {
    if (s.dead || !s._p) continue;
    const foe = isFoe(s) && !s.K.noreq, bp = s.T === BOSSPART_T;
    if (!(foe || s.req || bp)) continue;
    blip(s._p, K[bp ? 'n' : foe ? 'i' : '9'], s == F3.nearest || bp);
  }
  g.fillStyle = K['7']; g.fillRect(cx, y0 + 13, 1, 2);
  if (F3.nearest && F3.nearest._p) text(round(vlen(vsub(F3.nearest._p, F3.p)) / S3) + T3('m'), cx, y0 + 16, K.i, 1);
}
function fpTouchUi() {
  const B = FPB(), on = fpHeld('fire');
  disc(B.fire.x, B.fire.y, B.fire.r - 2, K[on ? 'h' : 'g']); circ(B.fire.x, B.fire.y, B.fire.r - 2, K[on ? 'j' : 'i']);
  text(T(autoFire ? 'auto' : 'fire'), B.fire.x, B.fire.y - 3, K[on ? '7' : 'j'], 1);
  disc(B.wpn.x, B.wpn.y, B.wpn.r - 1, K['2']); circ(B.wpn.x, B.wpn.y, B.wpn.r - 1, K.n); spr(FPW[F3.wpn].icon, B.wpn.x, B.wpn.y);
  const bo = fpHeld('boost');
  disc(B.boost.x, B.boost.y, B.boost.r - 1, K[bo ? 'k' : '2']); circ(B.boost.x, B.boost.y, B.boost.r - 1, K.m); text('»', B.boost.x, B.boost.y - 3, K.m, 1);
  for (const t of fpTouch.values()) if (t.role == 'stick') {
    circ(t.sx, t.sy, 24, K['4']);
    const st = fpStick();
    disc(t.sx + st[0] * 24, t.sy + st[1] * 24, 5, K.b);
  }
}
function fpPauseMenu() {
  dim();
  textS(T('pause'), W / 2, H * .3, K.o, 1, 2);
  const bw = 96, x = (W - bw) / 2, y = round(H * .3) + 30;
  if (button(x, y, bw, 15, T('resume'), K.b, inp.enter)) F3.paused = false;
  if (button(x, y + 20, bw, 15, T3('back2'), K.e)) { F3.paused = false; F3.leave = true; }
  if (button(x, y + 40, bw, 15, T('sound') + ' ' + T(muted ? 'off' : 'on'), K.e)) setMute(!muted);
  if (button(x, y + 60, bw, 15, T('quit'), K.i)) { fxs.tint = [1, 1, 1]; setScreen('title'); }
}

// test hooks
Object.assign(window.NOID, {
  fp() { fpEnter(); return scrName; },
  fpInfo() { return { scr: scrName, ok: F3.ok, models: models.size, nodes: svoN, list: F3.list ? F3.list.length : 0, eb: F3.eb.length, bul: F3.bul.length, p: F3.p.map(round), zone: +(F3.zone || 0).toFixed(2), hp: round(P.hp), wpn: F3.wpn }; },
  fpFire(on = true) { F3.testFire = on; },
  fpAimNum() { const t = (F3.list || []).find(s => s.num && !s.dead); if (!t) return false; F3.p = vadd(t._p, [0, 10, 70]); F3.v = v3(); F3.f = vnorm(vsub(t._p, F3.p)); F3.u = vnorm(vcross(vcross(F3.f, v3(0, 1, 0)), F3.f)); F3.r = vcross(F3.f, F3.u); return true; },
  // test: park the ship next to a body, nose pointing away, boost held or not; returns the distance after t seconds of flight
  fpGravTest(kind, boost) {
    const b = bodies.find(q => q.kind == kind && !q.dead); if (!b) return null;
    const c = bodyPos(b), R = b.r * S3;
    F3.p = vadd(c, [R * 1.5 + 4, 0, 0]); F3.v = v3(); F3.f = v3(1, 0, 0); F3.u = v3(0, 1, 0); F3.r = vcross(F3.f, F3.u); F3.thr = 1; F3.en = 0;
    inp.keys.ShiftLeft = boost ? 1 : 0;
    return { R, d: () => 0 };
  },
  // test: hover k horizon radii from the nearest hole, looking at it (away = true: looking back at the sky)
  fpHoleAt(k, away, hold = 1) {
    F3.hold = hold; fpHole(); const bh = F3.bh; if (!bh) return null;
    F3.p = vadd(bh.c, [bh.rs * k, bh.rs * k * .25, 0]); F3.v = v3(); F3.thr = 0;
    F3.f = vnorm(vmul(vsub(bh.c, F3.p), away ? -1 : 1)); F3.u = vnorm(vcross(vcross(F3.f, v3(0, 1, 0)), F3.f)); F3.r = vcross(F3.f, F3.u);
    return { al: +bh.al.toFixed(2), g: +bh.g.toFixed(2) };
  },
  // test: one hole, pinned in place (a lone hole drifts, several chase each other; the dive check wants a fixed target)
  fpHoleStill() { let n = 0; for (const b of bodies) if (b.kind == 'hole' && !b.dead) { if (n++) b.dead = true; else { b.free = false; b.vx = b.vy = 0; } } return n; },
  // test: full throttle with the nose on the nearest hole, the way a pilot dives into a moving one
  fpChase() { fpHole(); const bh = F3.bh; if (!bh) return null; F3.hold = 0; F3.thr = 1; F3.f = vnorm(vsub(bh.c, F3.p)); F3.u = vnorm(vcross(vcross(F3.f, v3(0, 1, 0)), F3.f)); F3.r = vcross(F3.f, F3.u); return +(bh.r / bh.rs).toFixed(2); },
  fpHoles() { return bodies.filter(b => b.kind == 'hole' && !b.dead).map(b => +hypot(b.vx, b.vy).toFixed(1)); },
  fpHoleInfo() { const b = F3.bh; return b ? { r: +(b.r / b.rs).toFixed(2), al: +b.al.toFixed(2), td: +F3.td.toFixed(2), warps: F3.warps || 0 } : null; },
  fpDist(kind) { const b = bodies.find(q => q.kind == kind && !q.dead); return b ? round(vlen(vsub(F3.p, bodyPos(b)))) : null; },
  fpNums() { return foes.filter(e => e.num).map(e => [e.v, e.dead]); },
  // turn the nose to the nearest target (lets a test bot actually hit things)
  fpAim() {
    const t = F3.nearest || F3.list && F3.list[0];
    if (!t || !t._p) return false;
    F3.f = vnorm(vsub(t._p, F3.p)); F3.u = vnorm(vcross(vcross(F3.f, v3(0, 1, 0)), F3.f)); F3.r = vcross(F3.f, F3.u);
    return true;
  },
  // put the camera d units in front of target i (or of the nearest star / planet / hole when i is a kind)
  fpLook(i = 0, d = 60) {
    const s = typeof i == 'string' ? bodies.find(b => b.kind == i) : F3.list[i];
    if (!s) return false;
    const c = s._p || bodyPos(s);
    F3.p = vadd(c, [0, d * .3, d]); F3.v = v3(); F3.thr = 0;
    F3.f = vnorm(vsub(c, F3.p)); F3.u = vnorm(vcross(vcross(F3.f, v3(0, 1, 0)), F3.f)); F3.r = vcross(F3.f, F3.u);
    return s.spr || s.kind || 'box';
  },
});
