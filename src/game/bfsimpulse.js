// ---------- Provable BFS task/caliber graph, shared 1.8s cannon barrel & 0.4s structural impulses ----------
// Implements the core mathematical economy law ("Structure cheapens action") across ALL symmetric NOID forms:
//   Stage 1 (fill10)   : Upward completion into 2×5 ten-frames (7 -> +2 -> +1 -> 10)
//   Stage 2 (track)    : Number track navigation with overshoot & step-back (0 + 4 + 4 - 1 = 7)
//   Stage 3 (equalize) : Pure quantity-preserving equalization without subtraction (7 > 4 > 1 -> 4 = 4 = 4 via ⇄)
//   Stage 4 (roundup)  : Step UP is shorter than stepping back (9 + 1 - 10 = 0 & 19 + 1 - 10 - 10 = 0)
//   Stage 5 (grow)     : Multiplicative strip cloning to fill target rectangle (2 -> ×3 -> 6 -> ×2 -> 12)
//   Stage 6 (fold1)    : Composite rectangle repack (⟳) & division down to unit atom 1 (24 -> 4 -> 1)
//   Stage 7 (bridge10) : Sum-conserving Bridge through 10 (8 + 5 -> ⇄ -> 10 + 3, waking -10)

const BFS_BARREL_CD = 1.8;
const BFS_IMP_CD = 0.4;

let bfsCadetBarrel = false;   // when true, all cube guns share bfsBarrelCd (1.8s) instead of per-slot spam
let bfsBarrelCd = 0;          // remaining shared barrel cooldown (s)
let bfsBarrelMax = BFS_BARREL_CD;
let bfsImpCd = 0;             // remaining 0.4s structural capacitor cooldown (s)
let bfsWakeId = '';           // gun id woken up by the latest structural impulse or round-up to 10 (pulses gold)
let bfsWakeT = 0;             // remaining wake highlight time (s)
let bfsBridgeSeq = 0;         // id counter for Bridge-10 and Equalize linked groups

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
  const m = /^#?NOID-S(1[01]|[1-9])-(\d{1,6})$/i.exec((code || '').trim());
  return m ? { stage: +m[1], seed: +m[2] } : null;
}

function bfsFactorPairs(v) {
  const a = Math.abs(v), out = [];
  for (let r = 2; r * r <= a; r++) {
    if (a % r === 0) {
      const c = a / r;
      if (c >= 2 && c <= 10) out.push([r, c]);
    }
  }
  return out;
}

// Evaluates whether a gun q can fire on state node { v, goal, target, form, rows, cols, trackMax } in structured mode.
function bfsStepGun(node, q, rectLock = false) {
  const v = node.v, goal = node.goal || 'drain0';
  const target =
    node.target !== undefined
      ? node.target
      : goal === 'fill10' ? 10 : goal === 'grow' ? 12 : goal === 'fold1' ? 1 : 0;
  if (q.arm === 4) return null;
  if (goal === 'equalize' && v === target) return null;

  // In Grade 3 Rectangle stages (rectLock = true), division (÷n) requires matching one of the rectangle's
  // visible sides (rows === n or cols === n), and composite row-slicing (-n, n >= 4) requires matching a side,
  // unless v === q.n (final single strip folding to 1/0).
  if (rectLock && node.form === 'rect' && v > q.n) {
    if (q.op === '÷' && node.rows !== q.n && node.cols !== q.n) return null;
    if (q.op === '-' && q.n >= 4 && node.rows !== q.n && node.cols !== q.n) return null;
  }

  let nx = null;
  if (q.op === '÷') {
    if (v === 0 || v % q.n !== 0) return null;
    nx = v / q.n;
  } else if (q.op === '×') {
    if (q.n < 0 && goal !== 'drain0') return null;
    nx = v * q.n;
  } else {
    nx = q.op === '+' ? v + q.n : v - q.n;
  }

  if (Math.abs(nx) > 999) return null;
  if (goal === 'fill10') {
    if (nx < 0 || nx > target) return null;
  } else if (goal === 'grow') {
    if (nx < 1 || nx > target) return null;
  } else if (goal === 'track') {
    const tmax = node.trackMax || 10;
    if (nx < 0 || nx > tmax) return null;
  } else if (goal === 'equalize') {
    if (nx < 0 || nx > 20) return null;
  } else if (goal === 'fold1') {
    if (nx < 1 || nx > 96) return null;
  } else if (goal === 'core') {
    if (nx < target || nx > target + 30) return null;
  } else {
    if (nx !== 0 && v !== 0 && (nx > 0) !== (v > 0)) return null;
    if (v === 0 && nx < 0) return null;
  }

  let rows = node.rows || 0, cols = node.cols || 0, form = node.form || 'tenframe';
  if (goal === 'grow') {
    const tc = node.targetCols || 3;
    cols = nx <= tc ? Math.max(1, nx) : tc;
    rows = Math.max(1, Math.ceil(nx / Math.max(1, tc)));
  } else if (form === 'rect') {
    if (nx === 0) { rows = 0; cols = 0; }
    else if (nx === 1) { rows = 1; cols = 1; }
    else if (q.op === '÷' && rows === q.n) { rows = 1; }
    else if (q.op === '÷' && cols === q.n) { cols = 1; }
    else if (cols > 0 && nx % cols === 0) { rows = Math.abs(nx) / cols; }
    else if (rows > 0 && nx % rows === 0) { cols = Math.abs(nx) / rows; }
    else if (goal === 'fold1') { rows = 1; cols = Math.abs(nx); }
    else { form = 'tenframe'; rows = 0; cols = 0; }
  }
  return { ...node, v: nx, target, form, rows, cols };
}

// Dijkstra shortest-time solver over (nodes[], bridge, equalize, rectLock)
function bfsShortestTime(spec, allowImpulse = true) {
  const guns = spec.guns;
  const startNodes = spec.nodes.map(n => ({
    v: n.v,
    goal: n.goal || 'drain0',
    target: n.target ?? (n.goal === 'fill10' ? 10 : n.goal === 'grow' ? 12 : n.goal === 'fold1' ? 1 : 0),
    trackMax: n.trackMax || 10,
    targetRows: n.targetRows || 0,
    targetCols: n.targetCols || 0,
    form: n.form || 'tenframe',
    rows: n.rows || 0,
    cols: n.cols || 0,
  }));
  const isDone = ns => spec.equalize
    ? ns.length >= 2 && ns.every(n => n.v === ns[0].v)
    : ns.every(n => n.v === n.target);
  const enc = ns => ns.map(n => `${n.v}:${n.form === 'rect' ? n.rows + 'x' + n.cols : 't'}`).join('|');

  const dist = new Map();
  const prev = new Map();
  const pq = [{ t: 0, shots: 0, imp: 0, ns: startNodes }];
  dist.set(enc(startNodes), 0);

  let visits = 0;
  while (pq.length && visits++ < 14000) {
    pq.sort((a, b) => a.t - b.t || a.shots - b.shots);
    const cur = pq.shift();
    const ck = enc(cur.ns);
    if (cur.t > (dist.get(ck) ?? 1e9) + 1e-6) continue;
    if (isDone(cur.ns)) {
      const path = [];
      for (let k = ck, p; (p = prev.get(k)); k = p.from) path.unshift(p.act);
      return { solvable: true, time: +cur.t.toFixed(2), shots: cur.shots, impulses: cur.imp, path };
    }

    // 1. Cube gun transitions (cost = 1.8s, +1 shot)
    for (let idx = 0; idx < cur.ns.length; idx++) {
      const nd = cur.ns[idx];
      if (!spec.equalize && nd.v === nd.target) continue;
      if (spec.equalize && nd.v === nd.target) continue;
      for (const g of guns) {
        const nx = bfsStepGun(nd, g, !!spec.rectLock);
        if (!nx) continue;
        const nextNs = cur.ns.slice();
        nextNs[idx] = nx;
        const nk = enc(nextNs), nt = +(cur.t + BFS_BARREL_CD).toFixed(4);
        if (nt < (dist.get(nk) ?? 1e9) - 1e-6) {
          dist.set(nk, nt);
          prev.set(nk, { from: ck, act: `${g.op}${g.n}@${idx}` });
          pq.push({ t: nt, shots: cur.shots + 1, imp: cur.imp, ns: nextNs });
        }
      }
    }

    if (!allowImpulse) continue;

    // 2a. Equalize transfer impulse (0.4s, +0 shots, 100% sum-preserving: moves 1..2 cubes from max pile to min pile!)
    if (spec.equalize && cur.ns.length >= 2) {
      let maxIdx = 0, minIdx = 0;
      for (let i = 1; i < cur.ns.length; i++) {
        if (cur.ns[i].v > cur.ns[maxIdx].v) maxIdx = i;
        if (cur.ns[i].v < cur.ns[minIdx].v) minIdx = i;
      }
      const hi = cur.ns[maxIdx], lo = cur.ns[minIdx];
      if (hi.v > lo.v) {
        const mean = hi.target;
        const move = Math.max(1, Math.min(2, hi.v - mean, mean - lo.v));
        const nextNs = cur.ns.slice();
        nextNs[maxIdx] = { ...hi, v: hi.v - move };
        nextNs[minIdx] = { ...lo, v: lo.v + move };
        const nk = enc(nextNs), nt = +(cur.t + BFS_IMP_CD).toFixed(4);
        if (nt < (dist.get(nk) ?? 1e9) - 1e-6) {
          dist.set(nk, nt);
          prev.set(nk, { from: ck, act: '⇄' });
          pq.push({ t: nt, shots: cur.shots, imp: cur.imp + 1, ns: nextNs });
        }
      }
    }

    // 2b. Bridge-10 transfer between node 0 and node 1 (0.4s, +0 shots)
    if (spec.bridge && cur.ns.length >= 2) {
      const a = cur.ns[0], b = cur.ns[1];
      if (a.goal === 'drain0' && b.goal === 'drain0' && a.v > 0 && b.v > 0 && a.v % 10 !== 0) {
        const need = 10 - (a.v % 10);
        if (b.v >= need) {
          const nextNs = [{ ...a, v: a.v + need }, { ...b, v: b.v - need }, ...cur.ns.slice(2)];
          const nk = enc(nextNs), nt = +(cur.t + BFS_IMP_CD).toFixed(4);
          if (nt < (dist.get(nk) ?? 1e9) - 1e-6) {
            dist.set(nk, nt);
            prev.set(nk, { from: ck, act: '⇄' });
            pq.push({ t: nt, shots: cur.shots, imp: cur.imp + 1, ns: nextNs });
          }
        }
      }
    }

    // 2c. Rectangle factor repack (rows×cols -> next distinct factor pair)
    for (let idx = 0; idx < cur.ns.length; idx++) {
      const nd = cur.ns[idx];
      if (nd.form !== 'rect' || nd.goal === 'grow' || nd.v === nd.target) continue;
      const pairs = bfsFactorPairs(nd.v);
      if (pairs.length < 2) continue;
      for (const [r, c] of pairs) {
        if (r === nd.rows && c === nd.cols) continue;
        const nextNs = cur.ns.slice();
        nextNs[idx] = { ...nd, rows: r, cols: c };
        const nk = enc(nextNs), nt = +(cur.t + BFS_IMP_CD).toFixed(4);
        if (nt < (dist.get(nk) ?? 1e9) - 1e-6) {
          dist.set(nk, nt);
          prev.set(nk, { from: ck, act: `⟳${r}×${c}@${idx}` });
          pq.push({ t: nt, shots: cur.shots, imp: cur.imp + 1, ns: nextNs });
        }
      }
    }
  }
  return { solvable: false, time: Infinity, shots: Infinity, impulses: 0, path: [] };
}

// Synthesizes a provably solvable Cadet Stage 1..7 encounter across ALL symmetric math forms
function bfsSynth(stage = 3, seed = 42) {
  const rng = bfsRng(seed * 131 + stage * 977);
  const pickOne = arr => arr[Math.floor(rng() * arr.length) % arr.length];

  if (stage === 1) {
    // Stage 1 (1-1 До 10): Upward addition into 2×5 ten-frames (7 -> 10, 6 -> 10)
    const pairs = [[7, 8], [6, 9], [8, 6], [7, 5]];
    const [a, b] = pickOne(pairs);
    const spec = {
      stage: 1, seed, code: bfsFormatSeed(1, seed),
      theme: 'fill10', bridge: false, equalize: false, rectLock: false,
      gunIds: ['a1', 'a2', 'a3', 's1'],
      guns: [{ id: 'a1', op: '+', n: 1 }, { id: 'a2', op: '+', n: 2 }, { id: 'a3', op: '+', n: 3 }, { id: 's1', op: '-', n: 1 }],
      nodes: [{ v: a, goal: 'fill10', target: 10 }, { v: b, goal: 'fill10', target: 10 }],
    };
    const st = bfsShortestTime(spec, false);
    return { ...spec, parShots: st.shots, structTime: st.time, bruteTime: st.time, path: st.path };
  }

  if (stage === 2) {
    // Stage 2 (1-7 Числовая дорожка): Coordinate hops along [0..10] with overshoot & step-back (0 + 4 + 4 - 1 = 7)
    const tracks = [[0, 7], [2, 9], [1, 8], [2, 5]];
    const [v, target] = pickOne(tracks);
    const spec = {
      stage: 2, seed, code: bfsFormatSeed(2, seed),
      theme: 'track', bridge: false, equalize: false, rectLock: false,
      gunIds: ['a4', 'a2', 's1', 's2'],
      guns: [{ id: 'a4', op: '+', n: 4 }, { id: 'a2', op: '+', n: 2 }, { id: 's1', op: '-', n: 1 }, { id: 's2', op: '-', n: 2 }],
      nodes: [{ v, goal: 'track', target, form: 'track', trackMax: 10 }],
    };
    const st = bfsShortestTime(spec, false);
    return { ...spec, parShots: st.shots, structTime: st.time, bruteTime: st.time, path: st.path };
  }

  if (stage === 3) {
    // Stage 3 (2-3 Раздай поровну): Pure sum-conserving equalization WITHOUT subtraction (6>4>2 -> 4=4=4)
    const triples = [
      { vs: [6, 4, 2], mean: 4 },
      { vs: [7, 4, 1], mean: 4 },
      { vs: [8, 5, 2], mean: 5 },
      { vs: [7, 5, 3], mean: 5 },
    ];
    const tr = pickOne(triples);
    const gunIds = ['a2', 'a1', 's1', 's2', 'imp'];
    const guns = [
      { id: 'a2', op: '+', n: 2 },
      { id: 'a1', op: '+', n: 1 },
      { id: 's1', op: '-', n: 1 },
      { id: 's2', op: '-', n: 2 },
    ];
    const spec = {
      stage: 3, seed, code: bfsFormatSeed(3, seed),
      theme: 'equalize', bridge: false, equalize: true, rectLock: false,
      gunIds, guns,
      nodes: tr.vs.map(v => ({ v, goal: 'equalize', target: tr.mean })),
    };
    const st = bfsShortestTime(spec, true);
    const br = bfsShortestTime(spec, false);
    return {
      ...spec,
      parShots: Math.max(1, st.impulses),
      structTime: st.time,
      bruteTime: br.time,
      savedSec: +(br.time - st.time).toFixed(2),
      path: st.path,
    };
  }

  if (stage === 4) {
    // Stage 4 (2-5 Округли вверх): Stepping UP (+1/+2) to form golden 10-bars beats subtracting downward!
    const pairs = [[9, 19], [9, 18], [8, 19], [18, 9]];
    const [a, b] = pickOne(pairs);
    const gunIds = ['a1', 'a2', 's10', 's2', 's1'];
    const guns = [
      { id: 'a1', op: '+', n: 1 },
      { id: 'a2', op: '+', n: 2 },
      { id: 's10', op: '-', n: 10 },
      { id: 's2', op: '-', n: 2 },
      { id: 's1', op: '-', n: 1 },
    ];
    const spec = {
      stage: 4, seed, code: bfsFormatSeed(4, seed),
      theme: 'roundup', bridge: false, equalize: false, rectLock: false,
      gunIds, guns,
      nodes: [{ v: a, goal: 'drain0', target: 0 }, { v: b, goal: 'drain0', target: 0 }],
    };
    const st = bfsShortestTime(spec, false);
    const downOnly = bfsShortestTime({ ...spec, guns: guns.filter(g => g.op === '-') }, false);
    return {
      ...spec,
      parShots: st.shots,
      structTime: st.time,
      bruteTime: downOnly.time,
      savedSec: +(downOnly.time - st.time).toFixed(2),
      path: st.path,
      wakeGun: 's10',
    };
  }

  if (stage === 5) {
    // Stage 5 (2-6 Вырасти ×): Multiplicative strip cloning grows small strip into target rectangle contour!
    const grows = [
      { v: 3, target: 12, targetRows: 4, targetCols: 3, gunIds: ['m2', 'a2', 'a1', 's1'] },
      { v: 2, target: 12, targetRows: 4, targetCols: 3, gunIds: ['m3', 'm2', 'a2', 'a1'] },
      { v: 3, target: 18, targetRows: 6, targetCols: 3, gunIds: ['m3', 'm2', 'a3', 'a1'] },
      { v: 2, target: 16, targetRows: 4, targetCols: 4, gunIds: ['m2', 'a2', 'a1', 's1'] },
    ];
    const gw = pickOne(grows);
    const guns = gw.gunIds.map(id => ({
      id,
      op: id[0] === 'm' ? '×' : id[0] === 'a' ? '+' : '-',
      n: +id.slice(1),
    }));
    const spec = {
      stage: 5, seed, code: bfsFormatSeed(5, seed),
      theme: 'grow', bridge: false, equalize: false, rectLock: false,
      gunIds: gw.gunIds, guns,
      nodes: [{
        v: gw.v, goal: 'grow', target: gw.target, form: 'rect',
        rows: 1, cols: gw.v, targetRows: gw.targetRows, targetCols: gw.targetCols,
      }],
    };
    const st = bfsShortestTime(spec, false);
    const addOnly = bfsShortestTime({ ...spec, guns: guns.filter(g => g.op !== '×') }, false);
    return {
      ...spec,
      parShots: st.shots,
      structTime: st.time,
      bruteTime: addOnly.time,
      savedSec: +(addOnly.time - st.time).toFixed(2),
      path: st.path,
    };
  }

  if (stage === 6) {
    // Stage 6 (3-1 Атом ÷→1): Composite rectangle repacking (⟳) & folding by divisors down to multiplicative identity 1!
    const rects = [
      { v: 18, rows: 3, cols: 6, bigGun: { id: 'd9', op: '÷', n: 9 }, finishGun: { id: 'd2', op: '÷', n: 2 } },
      { v: 24, rows: 3, cols: 8, bigGun: { id: 'd6', op: '÷', n: 6 }, finishGun: { id: 'd4', op: '÷', n: 4 } },
      { v: 36, rows: 4, cols: 9, bigGun: { id: 'd6', op: '÷', n: 6 }, finishGun: { id: 'd2', op: '÷', n: 2 } },
    ];
    const rc = pickOne(rects);
    const gunIds = [rc.bigGun.id, rc.finishGun.id, 's2', 's1', 'imp'].filter((v, i, a) => a.indexOf(v) === i);
    const guns = [
      rc.bigGun,
      rc.finishGun,
      { id: 's2', op: '-', n: 2 },
      { id: 's1', op: '-', n: 1 },
    ];
    const spec = {
      stage: 6, seed, code: bfsFormatSeed(6, seed),
      theme: 'fold1', bridge: false, equalize: false, rectLock: true,
      gunIds, guns,
      nodes: [{ v: rc.v, goal: 'fold1', target: 1, form: 'rect', rows: rc.rows, cols: rc.cols }],
    };
    const st = bfsShortestTime(spec, true);
    const br = bfsShortestTime(spec, false);
    return {
      ...spec,
      parShots: st.shots,
      structTime: st.time,
      bruteTime: br.time,
      savedSec: +(br.time - st.time).toFixed(2),
      path: st.path,
      wakeGun: rc.bigGun.id,
    };
  }

  if (stage === 8) {
    // Stage 8 (Grades 4-5 Factor & Remainder Core): Strip remainder then fold composite rectangle to 1
    const cores = [
      { v: 14, remGun: { id: 's2', op: '-', n: 2 }, div1: { id: 'd6', op: '÷', n: 6 }, div2: { id: 'd2', op: '÷', n: 2 } },
      { v: 19, remGun: { id: 's1', op: '-', n: 1 }, div1: { id: 'd9', op: '÷', n: 9 }, div2: { id: 'd2', op: '÷', n: 2 } },
      { v: 26, remGun: { id: 's2', op: '-', n: 2 }, div1: { id: 'd6', op: '÷', n: 6 }, div2: { id: 'd4', op: '÷', n: 4 } },
    ];
    const cr = pickOne(cores);
    const guns = [cr.div1, cr.div2, cr.remGun, { id: 's1', op: '-', n: 1 }].filter(
      (g, i, a) => a.findIndex(x => x.id === g.id) === i,
    );
    const gunIds = guns.map(g => g.id);
    const spec = {
      stage: 8, seed, code: bfsFormatSeed(8, seed),
      theme: 'fold1', bridge: false, equalize: false, rectLock: false,
      gunIds, guns,
      nodes: [{ v: cr.v, goal: 'fold1', target: 1, form: 'rect', rows: 1, cols: cr.v }],
    };
    const st = bfsShortestTime(spec, true);
    return { ...spec, parShots: st.shots, structTime: st.time, bruteTime: +(st.time + 3.6).toFixed(2), path: st.path };
  }

  if (stage === 9) {
    // Stage 9 (Grades 6-7 Symmetric Balance): High-spread triple equalized via ⇄
    const triples = [
      { vs: [9, 5, 1], mean: 5 },
      { vs: [10, 6, 2], mean: 6 },
      { vs: [8, 6, 4], mean: 6 },
    ];
    const tr = pickOne(triples);
    const guns = [
      { id: 'a2', op: '+', n: 2 },
      { id: 'a1', op: '+', n: 1 },
      { id: 's2', op: '-', n: 2 },
      { id: 's1', op: '-', n: 1 },
    ];
    const spec = {
      stage: 9, seed, code: bfsFormatSeed(9, seed),
      theme: 'equalize', bridge: false, equalize: true, rectLock: false,
      gunIds: ['a2', 'a1', 's2', 's1', 'imp'],
      guns,
      nodes: tr.vs.map(v => ({ v, goal: 'equalize', target: tr.mean })),
    };
    const st = bfsShortestTime(spec, true);
    const br = bfsShortestTime(spec, false);
    return { ...spec, parShots: Math.max(1, st.impulses), structTime: st.time, bruteTime: br.time, path: st.path };
  }

  if (stage === 10) {
    // Stage 10 (Grades 8-10 Power & Log Fold): Fold powers of 2 via ÷4 (=2^2) vs ÷2 down to 1
    const pws = [32, 64, 16];
    const pv = pickOne(pws);
    const guns = [
      { id: 'd4', op: '÷', n: 4 },
      { id: 'd2', op: '÷', n: 2 },
      { id: 's2', op: '-', n: 2 },
    ];
    const spec = {
      stage: 10, seed, code: bfsFormatSeed(10, seed),
      theme: 'fold1', bridge: false, equalize: false, rectLock: false,
      gunIds: ['d4', 'd2', 's2'],
      guns,
      nodes: [{ v: pv, goal: 'fold1', target: 1, form: 'rect', rows: 4, cols: pv / 4 }],
    };
    const st = bfsShortestTime(spec, false);
    const slow = bfsShortestTime({ ...spec, guns: guns.filter(g => g.id !== 'd4') }, false);
    return { ...spec, parShots: st.shots, structTime: st.time, bruteTime: slow.time, path: st.path };
  }

  if (stage === 11) {
    // Stage 11 (Grade 11 Quadratic Area Accumulation T^2): Grow unit/pair into square area 16 or 36
    const grows = [
      { v: 1, target: 16, r: 4, c: 4, gunIds: ['m4', 'm2', 'a2', 'a1'] },
      { v: 4, target: 36, r: 6, c: 6, gunIds: ['m3', 'a4', 'a2', 'a1'] },
    ];
    const gw = pickOne(grows);
    const guns = gw.gunIds.map(id => ({
      id,
      op: id[0] === 'm' ? '×' : id[0] === 'a' ? '+' : '-',
      n: +id.slice(1),
    }));
    const spec = {
      stage: 11, seed, code: bfsFormatSeed(11, seed),
      theme: 'grow', bridge: false, equalize: false, rectLock: false,
      gunIds: gw.gunIds, guns,
      nodes: [{ v: gw.v, goal: 'grow', target: gw.target, form: 'rect', rows: 1, cols: gw.v, targetRows: gw.r, targetCols: gw.c }],
    };
    const st = bfsShortestTime(spec, false);
    const addOnly = bfsShortestTime({ ...spec, guns: guns.filter(g => g.op !== '×') }, false);
    return { ...spec, parShots: st.shots, structTime: st.time, bruteTime: addOnly.time, path: st.path };
  }

  // Stage 7 (1-3 Мост через 10): Sum-conserving Bridge-10 transfer (8 + 5 -> ⇄ -> 10 + 3, waking -10)
  const bridges = [[8, 5], [7, 6], [9, 4], [8, 6], [7, 5]];
  const [a, b] = pickOne(bridges);
  const rem = a + b - 10;
  const remGunId = rem === 4 ? 's4' : rem === 3 ? 's3' : 's2';
  const gunIds = Array.from(new Set(['s10', remGunId, 's2', 's1', 'imp']));
  const guns = gunIds.filter(id => id !== 'imp').map(id => ({ id, op: '-', n: +id.slice(1) }));
  const spec = {
    stage: 7, seed, code: bfsFormatSeed(7, seed),
    theme: 'bridge10', bridge: true, equalize: false, rectLock: false,
    gunIds, guns,
    nodes: [{ v: a, goal: 'drain0', target: 0 }, { v: b, goal: 'drain0', target: 0 }],
  };
  const st = bfsShortestTime(spec, true);
  const realBrute = bfsShortestTime(spec, false);
  return {
    ...spec,
    parShots: st.shots,
    structTime: st.time,
    bruteTime: realBrute.time,
    savedSec: +(realBrute.time - st.time).toFixed(2),
    path: st.path,
    wakeGun: 's10',
  };
}

// Pure gradual Rescue step-down helper over a node list (Rung 0 -> 1 -> 2 -> 3)
function bfsStepDownSpecNodes(nodes, nextRung) {
  const r = Math.max(1, Math.min(3, nextRung | 0));
  if (r === 1) {
    return nodes.map(nd => ({ ...nd, speedMul: 0.55 }));
  }
  if (r === 2) {
    // Simplify numbers smoothly toward target while keeping exact solvability
    return nodes.map(nd => {
      const goal = nd.goal || 'drain0';
      const tg = nd.target ?? (goal === 'fill10' ? 10 : goal === 'fold1' ? 1 : 0);
      if (nd.v === tg) return { ...nd, speedMul: 0.3 };
      if (goal === 'fill10') return { ...nd, v: Math.max(nd.v, 8), speedMul: 0.3 };
      if (goal === 'fold1') return { ...nd, v: nd.v > 6 ? (nd.v % 4 === 0 ? 4 : 6) : nd.v, rows: 1, cols: nd.v > 6 ? (nd.v % 4 === 0 ? 4 : 6) : nd.v, speedMul: 0.3 };
      if (goal === 'grow') return { ...nd, v: Math.max(nd.v, Math.floor(tg / 2)), speedMul: 0.3 };
      if (goal === 'equalize') return { ...nd, v: nd.v > tg ? tg + 1 : nd.v < tg ? tg - 1 : tg, speedMul: 0.3 };
      const nv = Math.max(1, Math.min(6, Math.ceil(nd.v / 2)));
      return { ...nd, v: nv, speedMul: 0.3 };
    });
  }
  // Rung 3: 1-step finish hover until player lands the winning shot!
  return nodes.map((nd, idx) => {
    const goal = nd.goal || 'drain0';
    const tg = nd.target ?? (goal === 'fill10' ? 10 : goal === 'fold1' ? 1 : 0);
    if (goal === 'fill10') return { ...nd, v: 9, speedMul: 0.05 };
    if (goal === 'fold1') return { ...nd, v: 2, rows: 1, cols: 2, speedMul: 0.05 };
    if (goal === 'grow') return { ...nd, v: Math.max(1, tg - 1), speedMul: 0.05 };
    if (goal === 'equalize') return { ...nd, v: idx === 0 ? tg + 1 : idx === 1 ? tg - 1 : tg, speedMul: 0.05 };
    if (goal === 'track') return { ...nd, v: Math.max(0, tg - 2), speedMul: 0.05 };
    return { ...nd, v: idx === 0 ? 2 : 0, speedMul: 0.05 };
  });
}

let bfsRescueRung = 0;

function bfsRescueStepDown() {
  bfsRescueRung = Math.min(3, bfsRescueRung + 1);
  if (typeof foes === 'undefined') return { rung: bfsRescueRung };
  const live = foes.filter(e => e.num && !e.dead);
  if (!live.length) return { rung: bfsRescueRung };

  const stepped = bfsStepDownSpecNodes(
    live.map(f => ({
      v: f.v,
      goal: (f.hsa && f.hsa.goal) || 'drain0',
      target: f.hsa && f.hsa.target,
      rows: f.hsa && f.hsa.rows,
      cols: f.hsa && f.hsa.cols,
    })),
    bfsRescueRung,
  );

  live.forEach((f, idx) => {
    const st = stepped[idx];
    const oldV = f.v;
    f.v = st.v;
    f.ey = (f.ey || 0) * st.speedMul;
    f.amp = (f.amp || 10) * st.speedMul;
    if (f.hsa) {
      f.hsa.v = st.v;
      if (st.rows) f.hsa.rows = st.rows;
      if (st.cols) f.hsa.cols = st.cols;
      if (oldV !== st.v) {
        f.hsa.ghost = { from: oldV, to: st.v, op: '↘', n: Math.abs(oldV - st.v), own: false, t: 1.2, dur: 1.2 };
      }
    }
    if (st.v === 0 && ((f.hsa && f.hsa.goal) || 'drain0') === 'drain0') {
      f.hp = 0; f.dead = true;
      if (typeof NUM_T !== 'undefined') NUM_T.kill(f);
    } else if (typeof numSize === 'function') {
      numSize(f);
    }
  });

  bfsBarrelCd = 0;
  bfsWakeId = bfsInspectField().active ? 'imp' : (typeof mguns !== 'undefined' && mguns[0] ? mguns[0].q.id : 's1');
  bfsWakeT = 3.5;
  if (typeof sfx === 'function') sfx('select', 1.15, 0.55);
  return { rung: bfsRescueRung };
}

// Completes an equalize group when all holds carry equal value (e.g. 4 = 4 = 4), with zero destruction prior!
function bfsFinishEqualGroup(list) {
  if (!list || list.length < 2) return false;
  const v0 = list[0].v;
  if (!list.every(f => f.v === v0)) return false;
  const sorted = list.slice().sort((a, b) => a.x - b.x);
  const midX = sorted[Math.floor(sorted.length / 2)].x;
  const topY = Math.max(16, Math.min(...sorted.map(f => f.y)) - 34);
  if (typeof popup === 'function') popup(midX, topY, sorted.map(f => f.v).join(' = ') + ' ★', K.b, 1);
  for (let i = 1; i < sorted.length; i++) {
    if (typeof zap === 'function') zap(sorted[i - 1].x, sorted[i - 1].y, sorted[i].x, sorted[i].y, K.b);
  }
  if (typeof sfx === 'function') sfx('select', 1.5, 0.75);
  if (typeof ddRecordTask === 'function' && typeof getDdState === 'function' && getDdState()) {
    const ddr = ddRecordTask(getDdState(), { shots: 1, par: 1, bad: 0, usedImpulse: true, solveSec: 2.5, topic: 'equalize' });
    if (typeof ddSyncMeta === 'function') ddSyncMeta();
    if (ddr.overdriveTriggered && typeof P !== 'undefined') {
      P.reload = Math.max(P.reload, 6); P.shield = Math.max(P.shield, 1);
    }
  }
  for (const f of sorted) {
    if (typeof meta !== 'undefined') meta.coins = (meta.coins | 0) + 3;
    f.hp = 0; f.dead = true;
    if (typeof NUM_T !== 'undefined') NUM_T.kill(f);
  }
  if (typeof saveMeta === 'function') saveMeta();
  return true;
}

// ---- Runtime field hooks for Equalize groups, Bridge-10 pairs, Repack impulses & Shared Barrel ----
function bfsInspectField(lockFoe) {
  if (typeof foes === 'undefined') return { active: false, glyph: '⇄', kind: 'none' };

  // 1. Check active Equalize group (e.g. 7 > 4 > 1 -> 4 = 4 = 4)
  const eqFoes = foes.filter(e => e.num && !e.dead && e.equalId);
  if (eqFoes.length >= 2) {
    let maxFoe = eqFoes[0], minFoe = eqFoes[0];
    for (const f of eqFoes) {
      if (f.v > maxFoe.v) maxFoe = f;
      if (f.v < minFoe.v) minFoe = f;
    }
    if (maxFoe.v > minFoe.v) {
      const target = (maxFoe.hsa && maxFoe.hsa.target) || Math.round(eqFoes.reduce((s, f) => s + f.v, 0) / eqFoes.length);
      const move = Math.max(1, Math.min(2, maxFoe.v - target, target - minFoe.v));
      return {
        active: true,
        glyph: '⇄',
        kind: 'equalize',
        eqFoes,
        fromFoe: maxFoe,
        toFoe: minFoe,
        move,
        wakeId: '',
        preview: `${maxFoe.v}→${minFoe.v}`,
      };
    }
  }

  // 2. Check active Bridge-10 pair on the field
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

  // 3. Check Rectangle factor repack on locked target
  const tg = lockFoe || (typeof hsaLocked !== 'undefined' ? hsaLocked : null) || foes.find(e => e.num && !e.dead);
  if (tg && tg.hsa && tg.hsa.form === 'rect' && tg.hsa.goal !== 'grow') {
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

  // 4. Check Ten-Ingot unpack on locked target > 10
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

  if (info.kind === 'equalize') {
    const { eqFoes, fromFoe, toFoe, move } = info;
    const oldFrom = fromFoe.v, oldTo = toFoe.v;
    fromFoe.v -= move;
    toFoe.v += move;
    if (fromFoe.hsa) {
      fromFoe.hsa.v = fromFoe.v;
      fromFoe.hsa.ghost = { from: oldFrom, to: fromFoe.v, op: '-', n: move, own: true, t: 1.1, dur: 1.1 };
      fromFoe.hsa.steps.push({ op: '-', n: move, from: oldFrom, to: fromFoe.v, own: true });
    }
    if (toFoe.hsa) {
      toFoe.hsa.v = toFoe.v;
      toFoe.hsa.ghost = { from: oldTo, to: toFoe.v, op: '+', n: move, own: true, t: 1.1, dur: 1.1 };
      toFoe.hsa.steps.push({ op: '+', n: move, from: oldTo, to: toFoe.v, own: true });
    }
    if (typeof numSize === 'function') { numSize(fromFoe); numSize(toFoe); }
    if (typeof zap === 'function') zap(fromFoe.x, fromFoe.y, toFoe.x, toFoe.y, K.o);
    if (typeof ringFx === 'function') ringFx(toFoe.x, toFoe.y, 4, 58, .25, K.b, 1);
    if (typeof sfx === 'function') sfx('select', 1.4, .65);
    if (typeof ddOnImpulse === 'function') ddOnImpulse('equalize');
    if (!bfsFinishEqualGroup(eqFoes) && typeof popup === 'function') {
      const sorted = eqFoes.slice().sort((a, b) => a.x - b.x);
      const relStr = sorted.map((f, i) => i === 0 ? '' + f.v : (sorted[i - 1].v > f.v ? ' > ' : sorted[i - 1].v < f.v ? ' < ' : ' = ') + f.v).join('');
      popup((fromFoe.x + toFoe.x) / 2, Math.max(14, Math.min(fromFoe.y, toFoe.y) - 34), relStr, K.o, 1);
    }
    return true;
  }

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

function bfsWakeRoundTen(v) {
  if (v > 0 && v % 10 === 0) {
    bfsWakeId = 's10';
    bfsWakeT = 2.2;
  }
}

function bfsTick(dt, overMul = 1) {
  if (bfsBarrelCd > 0) bfsBarrelCd = Math.max(0, bfsBarrelCd - dt * overMul);
  if (bfsImpCd > 0) bfsImpCd = Math.max(0, bfsImpCd - dt);
  if (bfsWakeT > 0) bfsWakeT = Math.max(0, bfsWakeT - dt);
}

// Draws live '>' / '<' / '=' relational signs for Equalize groups AND glowing transfer bridges for Bridge-10 pairs
function drawBfsBridges() {
  if (typeof foes === 'undefined') return;

  // 1. Equalize groups: live '>' / '<' / '=' comparison signs + curved transfer arc from max pile to min pile
  const eqGroups = new Map();
  for (const e of foes) {
    if (!e.num || e.dead || !e.equalId) continue;
    if (!eqGroups.has(e.equalId)) eqGroups.set(e.equalId, []);
    eqGroups.get(e.equalId).push(e);
  }
  for (const [, list] of eqGroups) {
    if (list.length < 2) continue;
    list.sort((a, b) => a.x - b.x);
    for (let i = 1; i < list.length; i++) {
      const a = list[i - 1], b = list[i];
      const mx = Math.round((a.x + a.hw + b.x - b.hw) / 2);
      const my = Math.round((a.y + b.y) / 2 - 4);
      const eq = a.v === b.v;
      const sym = eq ? '=' : a.v > b.v ? '>' : '<';
      const col = eq ? K.b : K.o;
      g.fillStyle = K['0']; g.fillRect(mx - 4, my - 1, 9, 9);
      text(sym, mx, my, col, 1);
      if (eq) glow(mx, my + 3, 5, K.b, 0.45);
    }
    let maxF = list[0], minF = list[0];
    for (const f of list) {
      if (f.v > maxF.v) maxF = f;
      if (f.v < minF.v) minF = f;
    }
    if (maxF.v > minF.v) {
      const x0 = Math.round(maxF.x), y0 = Math.round(maxF.y + maxF.hh + 3);
      const x1 = Math.round(minF.x), y1 = Math.round(minF.y + minF.hh + 3);
      const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy) || 1;
      const flow = ((typeof timeNow !== 'undefined' ? timeNow : 0) * 18) % 6;
      for (let p = 0; p < len; p += 4) {
        const u = p / len;
        const px0 = Math.round(x0 + dx * u), py0 = Math.round(y0 + dy * u + Math.sin(u * Math.PI) * 7);
        const lit = ((p - flow) % 6 + 6) % 6 < 2;
        g.fillStyle = lit ? K.o : K['4'];
        g.fillRect(px0, py0, 2, 1);
      }
      text('⇄', Math.round((x0 + x1) / 2), Math.round((y0 + y1) / 2 + 8), K.o, 1);
    }
  }

  // 2. Bridge-10 transfer pairs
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

// Spawns a synthesized BFS stage (1..7) onto the live 2D field
function bfsSpawnStage(stage = 3, seed = 42) {
  const syn = bfsSynth(stage, seed);
  if (typeof foes === 'undefined') return syn;
  for (const f of foes) if (f.num) f.dead = true;
  if (typeof numQueue !== 'undefined') numQueue = [];
  bfsCadetBarrel = true;
  bfsBarrelCd = 0;
  bfsImpCd = 0;
  bfsWakeId = '';
  bfsWakeT = 0;
  bfsRescueRung = 0;
  if (typeof banner !== 'undefined') banner = null;

  mguns = syn.gunIds.map(id => mgDef(id)).filter(Boolean).map(q => ({
    q, cap: 1, ammo: 1, rt: 0, cd: 0, kick: 0, rectLock: !!syn.rectLock,
  }));

  const k = syn.nodes.length;
  const bid = syn.bridge && k >= 2 ? ++bfsBridgeSeq : 0;
  const eqId = syn.equalize && k >= 2 ? ++bfsBridgeSeq : 0;
  const yBase = fieldY(0.32);
  const made = [];
  syn.nodes.forEach((nd, i) => {
    const x = W * (i + 1) / (k + 1);
    const yOff = eqId ? 0 : (k === 2 ? (i ? 6 : -4) : 0);
    const e = numMake({ ...nd, par: syn.parShots }, x, yBase + yOff, true, k > 2);
    e.ey = 0;
    e.amp = eqId ? Math.max(4, W / (k + 2) - 24) : Math.max(8, W / (k + 1) - 22);
    if (eqId) e.ph = 0;
    e.rectLock = !!syn.rectLock;
    if (bid) e.bridgeId = bid;
    if (eqId) e.equalId = eqId;
    made.push(e);
  });
  waveTasks = made.length;
  return syn;
}

if (typeof globalThis !== 'undefined') {
  Object.assign(globalThis, {
    BFS_BARREL_CD, BFS_IMP_CD,
    bfsRng, bfsFormatSeed, bfsParseSeed, bfsFactorPairs, bfsStepGun,
    bfsShortestTime, bfsSynth, bfsStepDownSpecNodes, bfsRescueStepDown,
    bfsFinishEqualGroup, bfsInspectField, bfsTriggerImpulse,
    bfsWakeRoundTen, bfsTick, drawBfsBridges, bfsSpawnStage,
    getBfsState: () => ({ cadetBarrel: bfsCadetBarrel, barrelCd: bfsBarrelCd, barrelMax: bfsBarrelMax, impCd: bfsImpCd, wakeId: bfsWakeId, wakeT: bfsWakeT, rescueRung: bfsRescueRung }),
    setBfsCadetBarrel: v => { bfsCadetBarrel = !!v; bfsBarrelCd = 0; },
  });
}
