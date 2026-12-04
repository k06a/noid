// ---------- Provable BFS task/caliber graph, shared 1.8s cannon barrel & 0.4s structural impulses ----------
// Implements the core mathematical economy law:
//   "Structure cheapens action."
//   - All arithmetic calibers (+, -, ×, ÷) share ONE physical barrel cooldown (1.8s in Cadet mode, eliminating
//     the alternating-button spam exploit).
//   - Structural moves in the Cross hub (⇄ bridge-10 transfer, ⟳ rectangle factor repack, ✂ ten-bar unpack)
//     fire on a fast 0.4s capacitor, cost 0 par coins, and physically wake up dormant big guns (-10, row-divisors).

const BFS_BARREL_CD = 1.8;
const BFS_IMP_CD = 0.4;

let bfsCadetBarrel = false;   // when true, all cube guns share bfsBarrelCd (1.8s) instead of per-slot spam
let bfsBarrelCd = 0;          // remaining shared barrel cooldown (s)
let bfsBarrelMax = BFS_BARREL_CD;
let bfsImpCd = 0;             // remaining 0.4s structural capacitor cooldown (s)
let bfsWakeId = '';           // gun id woken up by the latest structural impulse (pulses gold)
let bfsWakeT = 0;             // remaining wake highlight time (s)
let bfsBridgeSeq = 0;         // id counter for sum-conserving Bridge-10 pairs

// Deterministic Mulberry32 PRNG for shareable task seeds (#NOID-S3-42)
function bfsRng(seed = 42) {
  let a = (seed >>> 0) || 1;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function bfsFormatSeed(stage, seed) {
  return `#NOID-S${stage}-${(seed >>> 0) % 10000}`;
}

function bfsParseSeed(code) {
  const m = /^#?NOID-S([1-6])-(\d{1,6})$/i.exec((code || '').trim());
  return m ? { stage: +m[1], seed: +m[2] } : null;
}

function bfsFactorPairs(v) {
  const a = Math.abs(v), out = [];
  for (let r = 2; r <= 9; r++) {
    if (a % r === 0) {
      const c = a / r;
      if (c >= 2 && c <= 10) out.push([r, c]);
    }
  }
  return out;
}

// Evaluates whether a gun q can fire on state node { v, goal, target, form, rows, cols } in structured mode.
// Note: in Grade 3 Rectangle stages (rectLock = true), row-slicing calibers (-n or ÷n where n >= 4) require
// matching the rectangle's current column width or row count so repacking (3×4 -> 2×6) physically unlocks them!
function bfsStepGun(node, q, rectLock = false) {
  const v = node.v, target = node.target ?? 0, goal = node.goal || 'drain0';
  if (q.arm === 4) return null;
  if (rectLock && node.form === 'rect' && v > 0 && q.n >= 4) {
    if (q.op === '-' && node.cols !== q.n) return null;
    if (q.op === '÷' && node.rows !== q.n && node.cols !== q.n) return null;
  }
  let nx = null;
  if (q.op === '÷') {
    if (v === 0 || v % q.n !== 0) return null;
    nx = v / q.n;
  } else if (q.op === '×') {
    nx = v * q.n;
  } else {
    nx = q.op === '+' ? v + q.n : v - q.n;
  }
  if (Math.abs(nx) > 999) return null;
  if (goal === 'fill10') {
    if (nx < 0 || nx > target) return null;
  } else if (goal === 'core') {
    if (nx < target || nx > target + 30) return null;
  } else {
    if (nx !== 0 && v !== 0 && (nx > 0) !== (v > 0)) return null;
    if (v === 0 && nx < 0) return null;
  }
  let rows = node.rows || 0, cols = node.cols || 0, form = node.form || 'tenframe';
  if (form === 'rect') {
    if (nx === 0) { rows = 0; cols = 0; }
    else if (cols > 0 && nx % cols === 0) { rows = Math.abs(nx) / cols; }
    else {
      const pf = bfsFactorPairs(nx);
      if (pf.length) { rows = pf[0][0]; cols = pf[0][1]; }
      else { form = 'tenframe'; rows = 0; cols = 0; }
    }
  }
  return { ...node, v: nx, form, rows, cols };
}

// Dijkstra shortest-time solver over (nodes[], bridgeMode, rectLock) comparing:
//   - structTime: using both 0.4s structural impulses AND 1.8s cube guns
//   - bruteTime : using ONLY 1.8s cube guns (no structural impulses)
function bfsShortestTime(spec, allowImpulse = true) {
  const guns = spec.guns; // [{ id, op, n }]
  const startNodes = spec.nodes.map(n => ({
    v: n.v,
    goal: n.goal || 'drain0',
    target: n.target ?? (n.goal === 'fill10' ? 10 : 0),
    form: n.form || 'tenframe',
    rows: n.rows || 0,
    cols: n.cols || 0,
  }));
  const isDone = ns => ns.every(n => n.v === n.target);
  const enc = ns => ns.map(n => `${n.v}:${n.form === 'rect' ? n.rows + 'x' + n.cols : 't'}`).join('|');

  const dist = new Map();
  const bestShots = new Map();
  const prev = new Map();
  const pq = [{ t: 0, shots: 0, imp: 0, ns: startNodes }];
  dist.set(enc(startNodes), 0);
  bestShots.set(enc(startNodes), 0);

  let visits = 0;
  while (pq.length && visits++ < 12000) {
    pq.sort((a, b) => a.t - b.t || a.shots - b.shots);
    const cur = pq.shift();
    const ck = enc(cur.ns);
    if (cur.t > (dist.get(ck) ?? 1e9) + 1e-6) continue;
    if (isDone(cur.ns)) {
      const path = [];
      for (let k = ck, p; (p = prev.get(k)); k = p.from) path.unshift(p.act);
      return { solvable: true, time: +cur.t.toFixed(2), shots: cur.shots, impulses: cur.imp, path };
    }

    // 1. Cube gun transitions (cost = 1.8s, +1 shot) on any unresolved node
    for (let idx = 0; idx < cur.ns.length; idx++) {
      const nd = cur.ns[idx];
      if (nd.v === nd.target) continue;
      for (const g of guns) {
        const nx = bfsStepGun(nd, g, !!spec.rectLock);
        if (!nx) continue;
        const nextNs = cur.ns.slice();
        nextNs[idx] = nx;
        const nk = enc(nextNs), nt = +(cur.t + BFS_BARREL_CD).toFixed(4);
        if (nt < (dist.get(nk) ?? 1e9) - 1e-6) {
          dist.set(nk, nt);
          bestShots.set(nk, cur.shots + 1);
          prev.set(nk, { from: ck, act: `${g.op}${g.n}@${idx}` });
          pq.push({ t: nt, shots: cur.shots + 1, imp: cur.imp, ns: nextNs });
        }
      }
    }

    if (!allowImpulse) continue;

    // 2. Structural Impulse transitions (cost = 0.4s, +0 shots!)
    // 2a. Bridge-10 transfer between node 0 and node 1
    if (spec.bridge && cur.ns.length >= 2) {
      const a = cur.ns[0], b = cur.ns[1];
      if (a.goal === 'drain0' && b.goal === 'drain0' && a.v > 0 && b.v > 0 && a.v % 10 !== 0) {
        const need = 10 - (a.v % 10);
        if (b.v >= need) {
          const nextNs = [{ ...a, v: a.v + need }, { ...b, v: b.v - need }, ...cur.ns.slice(2)];
          const nk = enc(nextNs), nt = +(cur.t + BFS_IMP_CD).toFixed(4);
          if (nt < (dist.get(nk) ?? 1e9) - 1e-6) {
            dist.set(nk, nt);
            bestShots.set(nk, cur.shots);
            prev.set(nk, { from: ck, act: '⇄' });
            pq.push({ t: nt, shots: cur.shots, imp: cur.imp + 1, ns: nextNs });
          }
        }
      }
    }

    // 2b. Rectangle factor repack (rows×cols -> next distinct factor pair)
    for (let idx = 0; idx < cur.ns.length; idx++) {
      const nd = cur.ns[idx];
      if (nd.form !== 'rect' || nd.v === nd.target) continue;
      const pairs = bfsFactorPairs(nd.v);
      if (pairs.length < 2) continue;
      for (const [r, c] of pairs) {
        if (r === nd.rows && c === nd.cols) continue;
        const nextNs = cur.ns.slice();
        nextNs[idx] = { ...nd, rows: r, cols: c };
        const nk = enc(nextNs), nt = +(cur.t + BFS_IMP_CD).toFixed(4);
        if (nt < (dist.get(nk) ?? 1e9) - 1e-6) {
          dist.set(nk, nt);
          bestShots.set(nk, cur.shots);
          prev.set(nk, { from: ck, act: `⟳${r}×${c}@${idx}` });
          pq.push({ t: nt, shots: cur.shots, imp: cur.imp + 1, ns: nextNs });
        }
      }
    }
  }
  return { solvable: false, time: Infinity, shots: Infinity, impulses: 0, path: [] };
}

// Synthesizes a provably solvable Cadet Stage 1..6 encounter from a deterministic seed.
function bfsSynth(stage = 1, seed = 42) {
  const rng = bfsRng(seed * 131 + stage * 977);
  const pickOne = arr => arr[Math.floor(rng() * arr.length) % arr.length];

  if (stage === 1) {
    // Stage 1-1: Fill-10 Beacons (friendly teal sockets, pure addition)
    const pairs = [[7, 8], [6, 9], [8, 6], [7, 5]];
    const [a, b] = pickOne(pairs);
    const spec = {
      stage: 1, seed, code: bfsFormatSeed(1, seed),
      theme: 'fill10', bridge: false, rectLock: false,
      gunIds: ['a1', 'a2', 'a3', 's1'],
      guns: [{ id: 'a1', op: '+', n: 1 }, { id: 'a2', op: '+', n: 2 }, { id: 'a3', op: '+', n: 3 }, { id: 's1', op: '-', n: 1 }],
      nodes: [{ v: a, goal: 'fill10', target: 10 }, { v: b, goal: 'fill10', target: 10 }],
    };
    const st = bfsShortestTime(spec, false);
    return { ...spec, parShots: st.shots, structTime: st.time, bruteTime: st.time, path: st.path };
  }

  if (stage === 2) {
    // Stage 1-2: Drain-0 Subitizing & Ten-Frames
    const pairs = [[6, 9], [8, 5], [7, 4], [9, 8]];
    const [a, b] = pickOne(pairs);
    const spec = {
      stage: 2, seed, code: bfsFormatSeed(2, seed),
      theme: 'drain0', bridge: false, rectLock: false,
      gunIds: ['s1', 's2', 's4', 'a1'],
      guns: [{ id: 's1', op: '-', n: 1 }, { id: 's2', op: '-', n: 2 }, { id: 's4', op: '-', n: 4 }, { id: 'a1', op: '+', n: 1 }],
      nodes: [{ v: a, goal: 'drain0', target: 0 }, { v: b, goal: 'drain0', target: 0 }],
    };
    const st = bfsShortestTime(spec, false);
    return { ...spec, parShots: st.shots, structTime: st.time, bruteTime: st.time, path: st.path };
  }

  if (stage === 3) {
    // Stage 1-3: Bridge through 10 (e.g. 8 + 5 -> ⇄ -> 10 + 3, waking up -10!)
    const bridges = [[8, 5], [7, 6], [9, 4], [8, 6], [7, 5]];
    const [a, b] = pickOne(bridges);
    const rem = a + b - 10; // 2..4
    const remGunId = rem === 4 ? 's4' : rem === 3 ? 's3' : 's2';
    // Brute guns only have -1 and -2 (or -3 != rem) so without ⇄ bridging to 10, -10 stays locked!
    const bruteSub = rem === 3 ? 's3' : 's2';
    const gunIds = Array.from(new Set(['s10', remGunId, 's2', 's1', 'imp']));
    const guns = gunIds.filter(id => id !== 'imp').map(id => ({
      id, op: '-', n: +id.slice(1),
    }));
    const spec = {
      stage: 3, seed, code: bfsFormatSeed(3, seed),
      theme: 'bridge10', bridge: true, rectLock: false,
      gunIds,
      guns,
      nodes: [{ v: a, goal: 'drain0', target: 0 }, { v: b, goal: 'drain0', target: 0 }],
    };
    const st = bfsShortestTime(spec, true);
    const br = bfsShortestTime({ ...spec, guns: guns.filter(g => g.id !== 's10' || a >= 10), bridge: false }, false);
    const realBrute = bfsShortestTime(spec, false);
    return { ...spec, parShots: st.shots, structTime: st.time, bruteTime: realBrute.time, savedSec: +(realBrute.time - st.time).toFixed(2), path: st.path, wakeGun: 's10', subChoice: bruteSub };
  }

  if (stage === 4) {
    // Stage 1-4: Protected Inner Core (13 -> 7, 15 -> 9, 14 -> 8)
    const cores = [[13, 7], [14, 8], [15, 9], [12, 7]];
    const [v, target] = pickOne(cores);
    const diff = v - target; // 5 or 6
    const gunIds = diff === 5 ? ['s5', 's2', 's1', 'a1'] : ['s4', 's2', 's1', 'a1'];
    const guns = gunIds.map(id => ({ id, op: id[0] === 'a' ? '+' : '-', n: +id.slice(1) }));
    const spec = {
      stage: 4, seed, code: bfsFormatSeed(4, seed),
      theme: 'core', bridge: false, rectLock: false,
      gunIds, guns,
      nodes: [{ v, goal: 'core', target }],
    };
    const st = bfsShortestTime(spec, false);
    return { ...spec, parShots: st.shots, structTime: st.time, bruteTime: st.time, path: st.path };
  }

  if (stage === 5) {
    // Stage 2-1: Golden Ten-Ingots + Place-Value Bridge (e.g. 18 + 5 -> 20 + 3 with -10!)
    const pairs = [[18, 5], [17, 6], [19, 4], [16, 7]];
    const [a, b] = pickOne(pairs);
    const rem = (a + b) - 20; // 3
    const gunIds = ['s10', 's3', 's2', 's1', 'imp'];
    const guns = [{ id: 's10', op: '-', n: 10 }, { id: 's3', op: '-', n: 3 }, { id: 's2', op: '-', n: 2 }, { id: 's1', op: '-', n: 1 }];
    const spec = {
      stage: 5, seed, code: bfsFormatSeed(5, seed),
      theme: 'tens', bridge: true, rectLock: false,
      gunIds, guns,
      nodes: [{ v: a, goal: 'drain0', target: 0 }, { v: b, goal: 'drain0', target: 0 }],
    };
    const st = bfsShortestTime(spec, true);
    const br = bfsShortestTime(spec, false);
    return { ...spec, parShots: st.shots, structTime: st.time, bruteTime: br.time, savedSec: +(br.time - st.time).toFixed(2), path: st.path, wakeGun: 's10' };
  }

  // Stage 6 (Grade 3-1): Composite Rectangles & Factor Repack (12: 3×4 -> 2×6 waking ÷6 / -6, or 18: 3×6 -> 2×9)
  const rects = [
    { v: 12, rows: 3, cols: 4, bigGun: { id: 'd6', op: '÷', n: 6 }, finishGun: { id: 's2', op: '-', n: 2 } },
    { v: 18, rows: 3, cols: 6, bigGun: { id: 'd9', op: '÷', n: 9 }, finishGun: { id: 's2', op: '-', n: 2 } },
    { v: 24, rows: 3, cols: 8, bigGun: { id: 'd6', op: '÷', n: 6 }, finishGun: { id: 's4', op: '-', n: 4 } },
  ];
  const rc = pickOne(rects);
  const gunIds = [rc.bigGun.id, rc.finishGun.id, 's2', 's1', 'imp'].filter((v, i, a) => a.indexOf(v) === i);
  const guns = [
    rc.bigGun,
    rc.finishGun,
    ...(rc.finishGun.id !== 's2' ? [{ id: 's2', op: '-', n: 2 }] : []),
    { id: 's1', op: '-', n: 1 },
  ];
  const spec = {
    stage: 6, seed, code: bfsFormatSeed(6, seed),
    theme: 'rect', bridge: false, rectLock: true,
    gunIds, guns,
    nodes: [{ v: rc.v, goal: 'drain0', target: 0, form: 'rect', rows: rc.rows, cols: rc.cols }],
  };
  const st = bfsShortestTime(spec, true);
  const br = bfsShortestTime(spec, false);
  return { ...spec, parShots: st.shots, structTime: st.time, bruteTime: br.time, savedSec: +(br.time - st.time).toFixed(2), path: st.path, wakeGun: rc.bigGun.id };
}

// ---- Runtime field hooks for Bridge-10 pairs, Repack impulses & Shared Barrel ----
function bfsInspectField(lockFoe) {
  if (typeof foes === 'undefined') return { active: false, glyph: '⇄', kind: 'none' };
  // 1. Check active Bridge-10 pair on the field
  const bridgeFoes = foes.filter(e => e.num && !e.dead && e.bridgeId);
  if (bridgeFoes.length >= 2) {
    bridgeFoes.sort((a, b) => a.x - b.x);
    const [a, b] = bridgeFoes;
    const donor = a.v % 10 !== 0 && b.v >= 10 - (a.v % 10) ? [a, b] : b.v % 10 !== 0 && a.v >= 10 - (b.v % 10) ? [b, a] : null;
    if (donor) {
      const [toFoe, fromFoe] = donor;
      const need = 10 - (toFoe.v % 10);
      return {
        active: true,
        glyph: '⇄',
        kind: 'bridge10',
        toFoe,
        fromFoe,
        need,
        wakeId: 's10',
        preview: `${toFoe.v}+${need}=${toFoe.v + need}`,
      };
    }
  }
  // 2. Check Rectangle factor repack on locked target
  const tg = lockFoe || (typeof hsaLocked !== 'undefined' ? hsaLocked : null) || foes.find(e => e.num && !e.dead);
  if (tg && tg.hsa && tg.hsa.form === 'rect') {
    const pairs = bfsFactorPairs(tg.v);
    if (pairs.length >= 2) {
      const idx = pairs.findIndex(([r, c]) => r === tg.hsa.rows && c === tg.hsa.cols);
      const [nr, nc] = pairs[(idx + 1) % pairs.length];
      return {
        active: true,
        glyph: '⟳',
        kind: 'repack',
        tg,
        rows: nr,
        cols: nc,
        wakeId: 'd' + nc,
        preview: `${nr}×${nc}`,
      };
    }
  }
  // 3. Check Ten-Ingot unpack on locked target > 10
  if (tg && tg.hsa && tg.v > 10 && tg.hsa.goal === 'drain0') {
    return {
      active: true,
      glyph: '✂',
      kind: 'tenpack',
      tg,
      wakeId: '',
      preview: tg.hsa.unpacked ? '10▪' : '10→▪',
    };
  }
  return { active: false, glyph: '⇄', kind: 'none' };
}

function bfsTriggerImpulse(lockFoe) {
  if (bfsImpCd > 0) { if (typeof sfx === 'function') sfx('tick', .6, .5); return false; }
  const info = bfsInspectField(lockFoe);
  if (!info.active) { if (typeof sfx === 'function') sfx('tick', .5, .4); return false; }
  bfsImpCd = BFS_IMP_CD;

  if (info.kind === 'bridge10') {
    const { toFoe, fromFoe, need } = info;
    const oldTo = toFoe.v, oldFrom = fromFoe.v;
    toFoe.v += need;
    fromFoe.v -= need;
    if (toFoe.hsa) {
      toFoe.hsa.v = toFoe.v;
      toFoe.hsa.ghost = { from: oldTo, to: toFoe.v, op: '+', n: need, own: true, t: 1.1, dur: 1.1 };
      toFoe.hsa.steps.push({ op: '+', n: need, from: oldTo, to: toFoe.v, own: true });
    }
    if (fromFoe.hsa) {
      fromFoe.hsa.v = fromFoe.v;
      fromFoe.hsa.ghost = { from: oldFrom, to: fromFoe.v, op: '-', n: need, own: true, t: 1.1, dur: 1.1 };
      fromFoe.hsa.steps.push({ op: '-', n: need, from: oldFrom, to: fromFoe.v, own: true });
    }
    if (typeof numSize === 'function') { numSize(toFoe); numSize(fromFoe); }
    if (fromFoe.v === 0) {
      fromFoe.hp = 0; fromFoe.dead = true;
      if (typeof NUM_T !== 'undefined') NUM_T.kill(fromFoe);
    }
    if (typeof zap === 'function') zap(fromFoe.x, fromFoe.y, toFoe.x, toFoe.y, K.n);
    if (typeof popup === 'function') popup((toFoe.x + fromFoe.x) / 2, Math.max(14, Math.min(toFoe.y, fromFoe.y) - 34), `${oldTo} + ${oldFrom} → ${toFoe.v} + ${fromFoe.v}`, K.n, 1);
    if (typeof ringFx === 'function') ringFx(toFoe.x, toFoe.y, 4, 65, .28, K.n, 1);
    if (typeof sfx === 'function') sfx('select', 1.45, .65);
    bfsWakeId = 's10';
    bfsWakeT = 2.4;
    if (typeof ddOnImpulse === 'function') ddOnImpulse('bridge10');
    return true;
  }

  if (info.kind === 'repack') {
    const { tg, rows, cols } = info;
    tg.hsa.rows = rows;
    tg.hsa.cols = cols;
    tg.hsa.ghost = { from: tg.v, to: tg.v, op: '⟳', n: cols, own: true, t: 0.9, dur: 0.9 };
    if (typeof popup === 'function') popup(tg.x, tg.y - 22, `${rows} × ${cols}`, K.e, 1);
    if (typeof ringFx === 'function') ringFx(tg.x, tg.y, 4, 55, .25, K.e, 1);
    if (typeof sfx === 'function') sfx('select', 1.3, .6);
    bfsWakeId = mguns && mguns.find(s => s.q.n === cols || s.q.n === rows)?.q.id || '';
    bfsWakeT = 2.4;
    if (typeof ddOnImpulse === 'function') ddOnImpulse('repack');
    return true;
  }

  if (info.kind === 'tenpack') {
    const { tg } = info;
    tg.hsa.unpacked = !tg.hsa.unpacked;
    if (typeof ringFx === 'function') ringFx(tg.x, tg.y, 3, 45, .22, K.o, 1);
    if (typeof sfx === 'function') sfx('click', 1.2, .55);
    if (typeof ddOnImpulse === 'function') ddOnImpulse('tenpack');
    return true;
  }
  return false;
}

function bfsTick(dt, overMul = 1) {
  if (bfsBarrelCd > 0) bfsBarrelCd = Math.max(0, bfsBarrelCd - dt * overMul);
  if (bfsImpCd > 0) bfsImpCd = Math.max(0, bfsImpCd - dt);
  if (bfsWakeT > 0) bfsWakeT = Math.max(0, bfsWakeT - dt);
}

// Draws the glowing amber/gold transfer bridge between Bridge-10 paired enemies
function drawBfsBridges() {
  if (typeof foes === 'undefined') return;
  const groups = new Map();
  for (const e of foes) {
    if (!e.num || e.dead || !e.bridgeId) continue;
    if (!groups.has(e.bridgeId)) groups.set(e.bridgeId, []);
    groups.get(e.bridgeId).push(e);
  }
  for (const [, list] of groups) {
    if (list.length < 2) continue;
    list.sort((a, b) => a.x - b.x);
    const [a, b] = list;
    const x0 = Math.round(a.x + a.hw + 2), y0 = Math.round(a.y);
    const x1 = Math.round(b.x - b.hw - 2), y1 = Math.round(b.y);
    const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy) || 1;
    if (len < 3) continue;
    const canBridge = (a.v % 10 !== 0 && b.v >= 10 - (a.v % 10)) || (b.v % 10 !== 0 && a.v >= 10 - (b.v % 10));
    const flow = ((typeof timeNow !== 'undefined' ? timeNow : 0) * 18) % 6;
    for (let p = 0; p < len; p += 3) {
      const u = p / len;
      const px0 = Math.round(x0 + dx * u), py0 = Math.round(y0 + dy * u - Math.sin(u * Math.PI) * 5);
      const lit = canBridge && (((p - flow) % 6 + 6) % 6 < 2);
      g.fillStyle = lit ? K.o : canBridge ? K.n : K['4'];
      g.fillRect(px0, py0, 2, 1);
      if (lit) glow(px0, py0, 3, K.n, 0.5);
    }
    if (canBridge) {
      const mx0 = Math.round((x0 + x1) / 2), my0 = Math.round((y0 + y1) / 2 - 9);
      text('⇄', mx0, my0, K.o, 1);
    }
  }
}

// Spawns a synthesized BFS stage (1..6) onto the live 2D field
function bfsSpawnStage(stage = 3, seed = 42) {
  const syn = bfsSynth(stage, seed);
  if (typeof foes === 'undefined') return syn;
  for (const f of foes) if (f.num) f.dead = true;
  if (typeof numQueue !== 'undefined') numQueue = [];
  bfsCadetBarrel = true;
  bfsBarrelCd = 0;
  bfsImpCd = 0;
  if (typeof bannerT !== 'undefined') bannerT = 0;

  // Arm exact synthesized guns on the Cross
  mguns = syn.gunIds.map(id => mgDef(id)).filter(Boolean).map(q => ({
    q, cap: 1, ammo: 1, rt: 0, cd: 0, kick: 0, rectLock: !!syn.rectLock,
  }));

  const k = syn.nodes.length;
  const bid = syn.bridge && k >= 2 ? ++bfsBridgeSeq : 0;
  const yBase = fieldY(0.3);
  const made = [];
  syn.nodes.forEach((nd, i) => {
    const x = W * (i + 1) / (k + 1);
    const e = numMake({ ...nd, par: syn.parShots }, x, yBase + (k === 2 ? (i ? 6 : -4) : 0), true, false);
    e.ey = 0;
    e.amp = Math.max(8, W / (k + 1) - 22);
    e.rectLock = !!syn.rectLock;
    if (bid) e.bridgeId = bid;
    made.push(e);
  });
  waveTasks = made.length;
  return syn;
}

if (typeof globalThis !== 'undefined') {
  Object.assign(globalThis, {
    BFS_BARREL_CD, BFS_IMP_CD,
    bfsRng, bfsFormatSeed, bfsParseSeed, bfsFactorPairs, bfsStepGun,
    bfsShortestTime, bfsSynth, bfsInspectField, bfsTriggerImpulse,
    bfsTick, drawBfsBridges, bfsSpawnStage,
    getBfsState: () => ({ cadetBarrel: bfsCadetBarrel, barrelCd: bfsBarrelCd, barrelMax: bfsBarrelMax, impCd: bfsImpCd, wakeId: bfsWakeId, wakeT: bfsWakeT }),
    setBfsCadetBarrel: v => { bfsCadetBarrel = !!v; bfsBarrelCd = 0; },
  });
}
