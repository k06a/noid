// README pictures of every kind of maths task, each solved step by step: one strip of phone frames per kind.
// Staged through the debug hooks of the dev build:
//   node tools/build.mjs --dev && node tools/mathshots.mjs [name] [folder]
// Frames are taken at a phone's width on a short screen and joined three in a row with Pillow (python3 -m pip install pillow).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { open, root } from './harness.mjs';

const only = process.argv[2] && process.argv[2] != '-' ? process.argv[2] : '';
const out = process.argv[3] || path.join(root, 'assets', 'screens', 'math');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mathshots-'));
fs.mkdirSync(out, { recursive: true });

const t = await open('dist/dev.html', { touch: false, w: 393, h: 620, dsf: 2, lang: 'en' });
const ev = (f, ...a) => t.page.evaluate(f, ...a);
await t.sleep(900);

// helpers that live in the page
await ev(() => {
  const S = window.S = {
    // a fresh run with these guns on the cross and nothing on the field
    async run(guns, rnd = 3) {
      clearInterval(S.pin); clearInterval(S.keep); S.e = null;
      Object.assign(meta, { zeroed: 99, hullSeen: 9, ringSeen: 9, coins: 40 });
      NOID.god(); NOID.start(0, 1, rnd);
      await new Promise(r => setTimeout(r, 2600));
      S.clear();
      mguns = mgArm(['s1', 'neg', ...guns]);
      S.keep = setInterval(() => { numQueue = []; packT = 1e9; reinfLeft = 0; for (const b of bodies) b.dead = true; for (const g of mguns) if (!g.ammo) { g.ammo = g.cap; g.cd = 0; } }, 30);
      S.aim(W / 2);
    },
    clear() { numQueue = []; packT = 1e9; reinfLeft = 0; waveState = 5; for (const s of solids) s.dead = true; for (const b of bodies) b.dead = true; eshots.length = 0; },
    // the ship stays under x; the ball is kept in play by the same hand
    aim(x) { clearInterval(S.pin); S.x = x; S.pin = setInterval(() => { inp.mx = S.x; P.inv = 0; }, 16); },
    // an enemy that stands still in the upper part of the field
    still(e, kx = .5, ky = .3) { e.ey = 0; e.cd = 99; e.amp = 0; e.cx = e.x = W * kx; e.cy = fieldY(ky); e.ph = 0; return e; },
    one(e, ky) { S.e = S.still(e, .5, ky); return e; },
    fire(id) { const g = mguns.find(g => g.q.id == id); g.ammo = g.cap; g.cd = 0; P.x = S.x; NOID.press(mguns.indexOf(g)); },
    pop(re) { return pops.some(p => re.test(p.txt)); },
    calm() { return scrName != 'play' || (fxs.ab < .15 && fxs.zm < .005 && fxs.fl < .03 && fxs.fov < .08 && fxs.shake < .3 && !banner); },
  };
});

const strips = [];
// a strip: [name, frames]; a frame: [js to run, js condition to wait for, ms to wait after it]
async function strip(name, frames, cols, skip = []) {
  if (only && !name.includes(only)) return;
  const files = [];
  for (let i = 0; i < frames.length; i++) {
    const [js, cond, ms = 250] = frames[i];
    if (js) await t.page.evaluate(`(async () => { ${js} })()`);
    if (cond) {
      let ok = false;
      for (let k = 0; k < 400 && !ok; k++) { ok = await t.page.evaluate(`!!(${cond})`); if (!ok) await t.sleep(25); }
      if (!ok) { console.error(`${name} frame ${i + 1}: never saw ${cond}`); process.exitCode = 1; }
    }
    await t.sleep(ms);
    for (let k = 0; k < 40 && !(await ev(() => S.calm())); k++) await t.sleep(50);
    if (skip.includes(i)) continue;
    const f = path.join(tmp, `${name}-${i + 1}.png`);
    await t.page.screenshot({ path: f });
    files.push(f);
  }
  strips.push([name, files, cols || 3]);
  console.log(name, files.length, 'frames');
}

const KILL = `S.e.dead`, ONE = `S.one(foes.find(e => e.num && !e.dead))`;

// ---- numbers: only arithmetic touches them, and each has to reach exactly 0 ----
await strip('numbers', [
  [`await S.run(['d2', 'd3', 's2', 'a1']); NOID.num(12); ${ONE};`, `!mshots.length`, 700],
  [`S.fire('d2')`, `S.e.v == 6`, 260],
  [`S.fire('d3')`, `S.e.v == 2`, 260],
  [`S.fire('d3')`, `S.pop(/2 ÷ 3/)`, 200],
  [`S.fire('s1')`, `S.e.v == 1`, 260],
  [`S.fire('s1')`, KILL, 180],
]);

// ---- linked numbers: one shot lands on the whole group, so only a common divisor gets through ----
await strip('linked', [
  [`await S.run(['d2', 'd3', 's2', 'a1']); NOID.link(12, 18); S.g = foes.filter(e => e.num && !e.dead); S.g.forEach((e, i) => S.still(e, .3 + .4 * i, .3)); S.e = S.g[0]; S.aim(S.e.x);`, `!mshots.length`, 700],
  [`S.fire('d2')`, `S.g[0].v == 6 && S.g[1].v == 9`, 260],
  [`S.fire('d2')`, `S.pop(/9 ÷ 2/)`, 200],
  [`S.fire('d3')`, `S.g[0].v == 2 && S.g[1].v == 3`, 260],
  [`S.fire('s2')`, `S.g[0].dead && S.g[1].v == 1`, 200],
  [`S.aim(S.g[1].x); await new Promise(r => setTimeout(r, 500)); S.fire('s1')`, `S.g[1].dead`, 180],
]);

// ---- clocks: a number on a circle of twelve, results are carried round the face ----
await strip('clock', [
  [`await S.run(['d2', 's4', 'a1', 's2']); NOID.clock(3); ${ONE};`, `!mshots.length`, 700],
  [`S.fire('s4')`, `S.e.v == 11`, 260],
  [`S.fire('a1')`, KILL, 180],
]);

// ---- fractions: a shot acts on the numerator, the reduction is a visible step ----
const beat = u => `S.e.midT = FRAC_BEAT - ${u}; for (const p of pops) p.l = p.m;`;
await strip('fraction', [
  [`await S.run(['d2', 'm2', 'm3', 'd3']); NOID.frac(3, 4); ${ONE};`, `!mshots.length`, 700],
  [`S.fire('m2')`, `S.e.v == 3 && S.e.dn == 2`, 500],
  [beat(.2), ``, 60],
  [beat(.6), ``, 60],
  [beat(.95), ``, 60],
  [``, `!(S.e.midT > 0)`, 700],
  [`S.fire('m2')`, `S.e.v == 3 && !(S.e.dn > 1) && !(S.e.midT > 0)`, 900],
  [`for (const p of pops) p.l = p.m;`, ``, 80],
], 0, [1, 6]);

// ---- rings: a round gets in only when every ring's window faces the ship, once in lcm beats ----
await strip('rings', [
  [`await S.run(['d2', 's2', 'a1', 'd3']); S.one(NOID.ring([3, 4], 1), .42); S.e.B = 7; S.e.bt = 0; S.e.hold = 3;`, ``, 500],
  [`S.fire('s1')`, `S.pop(/×$/)`, 150],
  [`S.e.B = 11; S.e.bt = 0;`, `ringOpen(S.e)`, 250],
  [`S.fire('s1')`, KILL, 180],
], 0, [0]);

// ---- armoured ships: ordinary fire opens the hull, arithmetic works on the core ----
await strip('armoured', [
  [`await S.run(['d2', 'd3', 's2', 'a1']); S.one(NOID.hull(12, 20, 77), .4); for (const p of S.e.hull.parts) p.cd = 1e9; S.aim(-40);`, ``, 900],
  [`S.aim(W / 2);`, ``, 900],
  [``, `S.e.hull.open`, 250],
  [`S.fire('d2')`, `S.e.v == 6`, 260],
  [`S.fire('d3')`, `S.e.v == 2`, 260],
  [`S.fire('s2')`, KILL, 220],
]);

// ---- inequalities: move the number into the band, and the shield opens for ordinary fire ----
await strip('inequality', [
  [`await S.run(['d2', 'd3', 's2', 'a1']); S.one(NOID.ineq(24, 5, 9)); S.e.pT = S.e.pt = 99; S.e.hp = S.e.max = 40;`, ``, 900],
  [`S.fire('d2')`, `S.e.v == 12`, 260],
  [`S.fire('d2'); setTimeout(() => S.aim(W * .2), 120);`, `S.e.v == 6 && S.e.open && !shots.some(b => b.y < S.e.y + 40)`, 350],
  [`for (const p of pops) p.l = p.m;`, ``, 80],
], 0, [2]);

// ---- equations: loot sealed in brackets, every shot is applied to both sides ----
const EQ = `eqStr(boss.core.eq)`, eqFire = id => `boss.grow = 0; S.aim(boss.core.x); S.fire('${id}')`;
await strip('equation', [
  [`await S.run([], 3); NOID.start(0, 1, 3, 5); S.keep2 = setInterval(() => { for (const g of mguns) if (!g.ammo) { g.ammo = g.cap; g.cd = 0; } }, 30);
    await new Promise(r => setTimeout(r, 700)); NOID.eq([['+', 4], ['*', 3], ['+', -2], ['*', 2]], { id: 'bp3', fam: 'bp', x: 3 }); mguns = mgArm(['s1', 'neg', 'd2', 'd3', 'a2', 's4']);`, `boss && !boss.intro`, 500],
  [eqFire('d2'), `${EQ} == '3(X+4)-2=19'`, 500],
  [eqFire('a2'), `${EQ} == '3(X+4)=21'`, 500],
  [eqFire('d3'), `${EQ} == 'X+4=7'`, 500],
  [eqFire('s4'), `!boss || !boss.core.eq.L.length`, 350],
  [``, ``, 1500],
]);

// ---- the smart round: the same linked numbers with a budget of shots ----
const smFire = id => `mguns.forEach(g => { g.ammo = 1; g.cd = 0; }); NOID.press(mguns.findIndex(g => g.q.id == '${id}'))`, SM = `NOID.smInfo().nums.join()`;
await strip('smart', [
  [`clearInterval(S.keep); clearInterval(S.keep2); clearInterval(S.pin); meta.mg = ['d2', 'd3', 's2', 'a1']; mgReq = []; NOID.smart([12, 18]);`, ``, 1200],
  [smFire('d2'), `${SM} == '6,9'`, 300],
  [`${smFire('d3')}; await new Promise(r => setTimeout(r, 1500)); ${smFire('s2')}; await new Promise(r => setTimeout(r, 1500)); ${smFire('s1')};`, `NOID.smInfo().st == 1`, 1300],
]);

// ---- rescue puzzles: the last life is lost, the world freezes on a picture puzzle ----
const pzShow = (k, L) => `pz = null; NOID.pz('${k}', ${L});`;
await strip('puzzles', [
  [`await S.run([]); ${pzShow('pie', 4)}`, ``, 900],
  [pzShow('scale', 6), ``, 900],
  [pzShow('clock', 6), ``, 900],
  [pzShow('cubes', 8), ``, 900],
  [pzShow('graph', 12), ``, 900],
  [`pzAnswer(pz.q.a)`, ``, 500],
]);

await t.browser.close();
if (t.errors.length) { console.error([...new Set(t.errors)].join('\n')); process.exitCode = 1; }

// join each strip: frames side by side, cut to the part of the screen where things happen, a small palette
const py = `
import sys, json
from PIL import Image
out, strips = sys.argv[1], json.loads(sys.argv[2])
for name, files, cols in strips:
    ims = [Image.open(f).convert('RGB') for f in files]
    w, h = ims[0].size
    gap, rows = 16, -(-len(ims) // cols)
    sheet = Image.new('RGB', (cols * w + (cols - 1) * gap, rows * h + (rows - 1) * gap), (11, 8, 24))
    for i, im in enumerate(ims):
        sheet.paste(im, (i % cols * (w + gap), i // cols * (h + gap)))
    sheet = sheet.resize((sheet.width // 2, sheet.height // 2), Image.LANCZOS)
    sheet.quantize(64, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).save(f'{out}/{name}.png', optimize=True)
    print(name, sheet.size)
`;
execFileSync('python3', ['-c', py, out, JSON.stringify(strips)], { stdio: 'inherit' });
for (const [name] of strips) {
  const p = path.join(out, name + '.png');
  try { execFileSync('zopflipng', ['-y', p, p], { stdio: 'ignore' }); } catch { /* not installed: keep as is */ }
  console.log((name + '.png').padEnd(22), String(fs.statSync(p).size).padStart(8));
}
fs.rmSync(tmp, { recursive: true, force: true });
