// NOID Math (the lock in an expression, math/): the model in node, then the page in headless Chrome.
//
//   node tools/mathtest.mjs [shots dir]
//
// No build is needed: math/ is served as it lies in the repository.
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { open as launch, root } from './harness.mjs';

// at most five browsers at a time: with more of them the machine is too busy for the checks that look at the clock
let free = 5; const line = [];
async function open(...a) {
  if (free) free--; else await new Promise(r => line.push(r));
  const g = await launch(...a), close = g.browser.close.bind(g.browser);
  g.browser.close = async () => { await close(); const next = line.shift(); next ? next() : free++; };
  return g;
}

const out = process.argv[2] || path.join(root, 'shots');
fs.mkdirSync(out, { recursive: true });
let fails = 0;
const ok = (c, msg) => { if (!c) { fails++; console.log('  FAIL ' + msg); } };
const eq = (a, b, msg) => ok(JSON.stringify(a) == JSON.stringify(b), `${msg}: got ${JSON.stringify(a)}, want ${JSON.stringify(b)}`);

// ---------- the model ----------
const host = {}; new Function('self', fs.readFileSync(path.join(root, 'math/model.js'), 'utf8'))(host);
const M = host.NoidMath, L = a => a.map(([k, v]) => ({ k, v })), flat = r => r.layers.map(l => l.k + l.v).join(' ');
let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;

const onDial = (v, c) => (M.factors(v) || [0]).every(p => c.primes.includes(p));
const at = (l, S, t) => M.VARS.reduce((s, z) => s + (l[S[z]] || 0) * (t[z] || 0), 0), holds = (l, t) => M.value(l.w || [], at(l, M.LS, t) + (l.n || 0)) == at(l, M.RS, t) + l.r, isFree = c => c.kinds == 'pair' || c.kinds == 'trio', size = t => t.sys && t.sys.pair ? t.sys.pair.reduce((s, l) => s + l.r, 0) : Math.abs(t.rhs);
const inLine = l => M.VARS.filter(z => l[M.LS[z]]).length;
for (let lv = 0; lv <= M.MAXL; lv++) {      // every task is true, fits its level and opens with the level's own joystick
  const c = M.cfg(lv);
  if (isFree(c)) {      // two or three open equations: true, small, and the shortest way opens them and leaves the dark lock
    const tri = c.kinds == 'trio'; let sums = 0, boxes = 0; for (let i = 0; i < 1000; i++) {
      const t = M.make(lv, rnd, i % 4 ? rnd() * 7 : null), name = `level ${lv}: ${M.say(t)}`, P = t.sys && t.sys.pair; if (!P) { ok(false, name + ' is no pair'); continue; }
      ok(P.length == (tri ? 3 : 2) && P.every(l => holds(l, t) && l.r > 0 && l.r <= c.cap && !M.VARS.some(z => l[M.RS[z]]) && !M.tells(l) && (tri || inLine(l) == 2) && (l.w || []).length <= (c.round || 0)) && [t.x, t.y, ...tri ? [t.z] : []].every((v, i, a) => v > 0 && a.indexOf(v) == i), name);
      const n0 = P.map(inLine).sort().join(); ok(!tri || n0 == { steps: '1,2,3', full: '2,2,3', ring: '2,2,2', all: '3,3,3' }[c.shape], name + ' has another shape: ' + n0); boxes += P.filter(l => l.w && l.w.length).length;
      let st = t, n = 0; for (const op of M.solve([], c, 0, t.sys)) { const r = M.apply(st, op, c); if (!r.ok) { ok(false, name + ' refuses ' + M.opText(op)); break; } st = r; n++; sums += op.k == 's'; } ok(!st.sys && st.rhs == t.x && n == t.par && M.depth([], 0, t.sys) > 2, name + ' does not open in par');
    }
    ok(c.sum ? sums > 800 : !sums, `round ${lv + 1}: added up ${sums} times`); eq(boxes, 1000 * (c.box || 0), `round ${lv + 1}: lines with brackets`); continue;
  }
  for (let i = 0; i < 2000; i++) {
    const t = M.make(lv, rnd, i % 4 ? rnd() * 7 : null), name = `level ${lv}: ${M.say(t)}`, two = c.kinds == 'sys' || c.kinds == 'put';
    ok(M.value(t.layers, t.x, t.y) == t.rhs + t.rx * t.x, name + ' is not true for x = ' + t.x);
    ok(two == !!t.sys && (!two || M.value(t.sys.layers, t.y) == t.sys.rhs + t.sys.rx * t.x && t.y > 0 && t.y != t.x && !!t.sys.rx == (c.kinds == 'put') && t.layers.filter(l => l.k == 'y').length == 1), name + ': the second equation');
    ok(two || t.layers.length >= c.d[0] && t.layers.length <= c.d[1], name + ' has the wrong depth');
    ok(Math.abs(t.rhs) <= c.cap && (c.minus || t.rhs > 0 && t.x > 0), name + ' leaves the range');
    ok(t.layers.every(l => l.k == 'a' || two && (l.k == 'y' && l.v < 4 || l.k == 'm' && l.v < 5) || l.k == 'n' && c.flip || l.k == 'r' && c.recip || c.kinds == 'both' && l.k == 'm' && l.v < 8 || l.k == 'b' && c.kinds.startsWith('b') || onDial(l.v, c)), name + ' has a factor that is not on the joystick');
    ok(c.bare || t.layers.concat(two ? t.sys.layers : []).every(l => M.cost(l, c) <= c.acts), name + ' has a layer that takes too many moves');
    ok(c.kinds == 'both' ? t.rx > 0 && t.rx < M.total(t.layers[0].k == 'b' ? t.layers[0].v : [t.layers[0].v]) : !t.rx, name + ': the locks at the right');
    let st = t, n = 0, deep = M.depth(t.layers, t.rx, t.sys);
    for (const op of M.solve(t.layers, c, t.rx, t.sys)) { const r = M.apply(st, op, c); if (!r.ok) { ok(false, name + ' refuses ' + M.opText(op) + ' (' + r.why + ')'); break; } st = r; n++; const now = M.depth(st.layers, st.rx, st.sys); ok(now <= deep, name + ' gets deeper by ' + M.opText(op)); deep = now; }
    ok(!M.depth(st.layers, st.rx, st.sys) && st.rhs == t.x && n == t.par, name + ' does not open in par');
  }
}
for (let lv = 0; lv <= M.MAXL; lv++) {      // the start of a round: its own shape, smaller numbers, and still enough different tasks
  const c = M.cfg(lv), seen = new Set(); let a = 0, b = 0;
  for (let i = 0; i < 1500; i++) {
    const t = M.make(lv, rnd, 0), u = M.make(lv, rnd); a += size(t); b += size(u); seen.add(M.say(t));
    ok(isFree(c) || M.value(t.layers, t.x, t.y) == t.rhs + t.rx * t.x && (t.sys || t.layers.length == c.d[0]) && M.nest(t.layers) >= Math.min(c.nest, c.d[0] - 1), `round ${lv + 1}, first task: ${M.say(t)}`);
  }
  ok(a < b, `round ${lv + 1}, starts with smaller numbers (${a} and ${b})`); ok(seen.size > 6, `round ${lv + 1}: only ${seen.size} different first tasks`);
  if (isFree(c)) { const e = M.SHOW[lv], w = M.solve([], c, 0, e.sys); ok(e.sys.pair.every(l => holds(l, e) && l.r <= c.cap) && w.length && w.some(o => o.k == 's') == !!c.sum, `the picture of round ${lv + 1}: ${M.say(e)}`); continue; }
  const e = M.SHOW[lv], L0 = e.layers; let v = e.x, whole = true; for (const l of L0) { v = M.value([l], v, e.y); whole = whole && (Number.isInteger(v) || l.k == 'r' || L0[0].k == 'a' && L0[1] && L0[1].k == 'r'); }      // its picture is a task the round could give
  ok(whole && v == e.rhs + e.rx * e.x && (e.sys ? M.value(e.sys.layers, e.y) == e.sys.rhs + e.sys.rx * e.x : L0.length >= c.d[0] && L0.length <= c.d[1]) && Math.abs(v) <= c.cap && M.nest(L0) >= c.nest && L0.every(l => l.k == 'y' ? e.sys : l.k == 'b' ? c.kinds == 'bunch' || c.wide : l.k == 'n' ? c.flip : l.k == 'r' ? c.recip : l.k == 'a' ? M.addCost(Math.abs(l.v), c.segs) <= c.acts : onDial(l.v, c) && M.cost(l, c) <= c.acts), `the picture of round ${lv + 1}: ${M.text(L0)} = ${v}`);
}
{
  const r = { p: 0, sum: 0, n: 0, best: 0 };
  eq([M.step(r, .4, 3), M.step(r, M.LATE, 0), r.p, M.step(r, .6, 3), M.step(r, .5, 3), r], [false, false, 0, false, true, { p: 0, sum: 0, n: 0, best: 2 }], 'a round: running out of time takes it back to its start, not out of it, and costs a star');
}
{
  const c = M.cfg(5), z = M.cfg(8), st = (a, x) => ({ layers: L(a), rhs: M.value(L(a), x) });
  let r = M.apply(st([['a', 3], ['m', 2]], 2), { k: 'd', v: 2 }, c); eq([r.fx, flat(r), r.rhs], ['cancel', 'a3', 5], '2·(x + 3) ÷ 2');
  r = M.apply(st([['a', 3]], 2), { k: 'a', v: -1 }, c); eq([r.fx, flat(r), r.rhs], ['merge', 'a2', 4], 'x + 3 − 1');
  r = M.apply(st([['a', 3]], 2), { k: 'a', v: -4 }, c); eq([r.fx, flat(r), r.rhs], ['merge', 'a-1', 1], 'x + 3 − 4');
  r = M.apply(st([['a', 3]], 3), { k: 'm', v: 2 }, c); eq([r.fx, flat(r), r.rhs], ['wrap', 'a3 m2', 12], '(x + 3) × 2');
  r = M.apply(st([['a', 3]], 3), { k: 'd', v: 2 }, c); eq([r.fx, flat(r), r.rhs], ['wrap', 'a3 d2', 3], '(x + 3) ÷ 2');
  r = M.apply(st([['a', 3]], 2), { k: 'd', v: 2 }, c); eq([r.ok, r.why], [false, 'frac'], '5 does not divide by 2');
  r = M.apply(st([['a', 3]], 2), { k: 'a', v: -8 }, c); eq([r.ok, r.why], [false, 'neg'], 'below zero on a level without negatives');
  ok(M.apply(st([['a', 3]], 2), { k: 'a', v: -8 }, M.cfg(8)).ok, 'below zero is fine from level 9');
  r = M.apply(st([['m', 6], ['a', 4]], 2), { k: 'd', v: 2 }, c); eq([r.fx, flat(r), r.rhs], ['share', 'm3 a2', 8], '(6·x + 4) ÷ 2');
  r = M.apply(st([['m', 2], ['a', 4]], 2), { k: 'd', v: 2 }, c); eq([r.fx, flat(r), r.rhs], ['share', 'a2', 4], '(2·x + 4) ÷ 2');
  r = M.apply(st([['a', 1], ['m', 2], ['a', 4]], 2), { k: 'd', v: 2 }, c); eq([r.fx, flat(r), r.rhs], ['share', 'a3', 5], '(2·(x + 1) + 4) ÷ 2');
  r = M.apply(st([['d', 2], ['a', 1]], 4), { k: 'm', v: 2 }, c); eq([r.fx, flat(r), r.rhs], ['share', 'a2', 6], '(x / 2 + 1) × 2');
  r = M.apply(st([['m', 3], ['a', 4]], 2), { k: 'd', v: 2 }, c); eq([r.fx, flat(r), r.rhs], ['wrap', 'm3 a4 d2', 5], '(3·x + 4) ÷ 2 has no common factor');
  r = M.apply(st([['m', 3]], 4), { k: 'd', v: 2 }, c); eq([r.fx, flat(r), r.rhs], ['wrap', 'm3 d2', 6], '3·x ÷ 2');
  r = M.apply(st([['d', 3]], 6), { k: 'd', v: 2 }, c); eq([r.fx, flat(r), r.rhs], ['merge', 'd6', 1], 'x / 3 ÷ 2');
  const X = v => ({ k: 'x', v }), two = (a, x, rx) => ({ layers: L(a), rhs: M.value(L(a), x) - rx * x, rx }), all = r => [r.fx, M.text(r.layers) + ' = ' + M.right(r.rhs, r.rx)];
  eq(all(M.apply(two([['b', [2, 1]], ['a', 3]], 4, 0), X(0), c)), ['fuse', '3·x + 3 = 15'], 'a bunch becomes one product');
  eq(all(M.apply(two([['b', [3, -2]], ['a', 3]], 4, 0), X(0), c)), ['fuse', 'x + 3 = 7'], 'or a single lock');
  eq(all(M.apply(two([['b', [2, 1]], ['d', 3], ['a', 1]], 4, 0), X(0), c)), ['fuse', 'x + 1 = 5'], 'and meets what stands over it');
  eq(all(M.apply(two([['m', 3], ['a', 2]], 4, 1), X(1), c)), ['takeaway', '2·x + 2 = 10'], 'a lock is taken from both sides');
  eq(all(M.apply(two([['m', 3], ['a', 2]], 4, 2), X(2), c)), ['takeaway', 'x + 2 = 6'], 'two locks are taken from both sides');
  eq(all(M.apply(two([['m', 4], ['a', 2]], 4, 2), { k: 'd', v: 2 }, c)), ['share', '2·x + 1 = x + 5'], 'a common factor goes through both sides');
  eq([M.apply(two([['m', 3], ['a', 2]], 4, 1), { k: 'd', v: 2 }, c).why, M.apply(two([['m', 3], ['a', 2], ['m', 2]], 4, 1), X(1), c).why, M.apply(two([['m', 3]], 4, 0), X(0), c).why], ['frac', 'deep', 'deep'], 'half a lock is not whole; locks inside brackets cannot be taken; one product is no bunch');
  eq([M.depth(L([['a', 3], ['m', 2]])), M.depth(L([['b', [1, 1]], ['a', 3]])), M.depth(L([['m', 3], ['a', 3]]), 1)], [2, 3, 3], 'the depth the stake counts');
  const NEG = { k: 'n', v: -1 };
  eq([M.text(L([['n', -1], ['a', 5]])), M.text(L([['m', 2], ['n', -1], ['a', -5]])), M.text(L([['a', 3], ['n', -1]])), M.value(L([['n', -1], ['a', 5]]), 3)], ['5 − x', '−2·x − 5', '−(x + 3)', 2], 'the sign as it is written');
  r = M.apply(st([['n', -1]], 3), NEG, z); eq([r.fx, flat(r), r.rhs], ['cancel', '', 3], '−x = −3, times −1');
  r = M.apply(st([['n', -1], ['a', 5]], 3), NEG, z); eq([r.fx, flat(r), r.rhs], ['flip', 'a-5', -2], '5 − x = 2, times −1: x − 5 = −2');
  r = M.apply(r, NEG, z); eq([r.fx, flat(r), r.rhs], ['flip', 'n-1 a5', 2], 'and back again'); r = M.apply(st([['m', 2], ['a', -5]], 3), NEG, z); eq([r.fx, M.text(r.layers), r.rhs], ['flip', '5 − 2·x', -1], '2·x − 5 is turned round too');
  eq([M.right(5, -1), M.right(-5, -2), M.right(0, -1)], ['5 − x', '-2·x − 5', '−x'], 'the right side begins with what is not taken away');
  r = M.apply(st([['a', 3]], 2), NEG, z); eq([r.fx, flat(r), r.rhs], ['wrap', 'a3 n-1', -5], 'x + 3 = 5, times −1');
  r = M.apply(st([['m', 2], ['n', -1]], 3), { k: 'd', v: 2 }, z); eq([r.fx, flat(r), r.rhs], ['cancel', 'n-1', -3], '−2·x ÷ 2');
  r = M.apply(st([['m', 2], ['n', -1], ['a', 4]], 3), { k: 'd', v: 2 }, z); eq([r.fx, flat(r), r.rhs], ['share', 'n-1 a2', -1], '(4 − 2·x) ÷ 2');
  r = M.apply(st([['a', 3]], 2), NEG, c); eq([r.ok, r.why], [false, 'neg'], 'no sign change before the right side may go below zero');
  { let bad = 0; const ops = [NEG, { k: 'a', v: 4 }, { k: 'a', v: -1 }, { k: 'm', v: 2 }, { k: 'm', v: 3 }, { k: 'd', v: 2 }, { k: 'd', v: 3 }];      // any legal moves keep the equation true
    for (let i = 0; i < 4000; i++) { const t = M.make(6 + i % 5, rnd); let q = { layers: t.layers, rhs: t.rhs }; for (let j = 0; j < 8; j++) { const w = M.apply(q, ops[Math.floor(rnd() * ops.length)], M.cfg(10)); if (w.ok) q = w; } if (Math.abs(M.value(q.layers, t.x) - q.rhs) > 1e-9) bad++; }
    eq(bad, 0, 'random moves that broke an equation'); }
  { let bad = 0, put = 0; const ops = [{ k: 'a', v: 4 }, { k: 'a', v: -1 }, { k: 'm', v: 2 }, { k: 'd', v: 2 }, { k: 'd', v: 3 }], all = [{ k: 'y' }, { k: 'x', v: 0 }, ...ops, ...ops.map(o => ({ ...o, on: 1 }))];      // and both equations of a system
    for (let i = 0; i < 4000; i++) { const t = M.make([13, 14, 24, 25][i % 4], rnd, i % 3); let q = { layers: t.layers, rhs: t.rhs, rx: 0, sys: t.sys }; for (let j = 0; j < 12; j++) { const w = M.apply(q, all[Math.floor(rnd() * all.length)], M.cfg(13)); if (w.ok) { put += w.fx == 'put'; q = w; } } if (Math.abs(M.value(q.layers, t.x, t.y) - q.rhs) > 1e-9 || q.sys && Math.abs(M.value(q.sys.layers, t.y) - q.sys.rhs - q.sys.rx * t.x) > 1e-9) bad++; }
    eq([bad, put > 500], [0, true], 'random moves that broke a system'); }
  { const w = M.cfg(28), P = (...a) => ({ layers: [], rhs: 0, rx: 0, sys: { pair: a.map(([p, q, n]) => M.lineOf(p, q, n || 0, 6, 4)) } }), go = (q, ...ops) => { for (const o of ops) { const r = M.apply(q, o, w); if (!r.ok) return r.why; q = r; } return M.say(q); }, X = { k: 'x', z: 'x', side: 'l' }, Y = { k: 'x', z: 'y', side: 'l' };      // two open equations, moves by hand
    const t = P([1, 1], [1, -1]); eq(M.say(t), 'x + y = 10, x − y = 2', 'a free system in words');
    eq([go(t, X), go(t, Y), go(t, X, { k: 'y' }), go(t, X, { k: 'y' }, { k: 'a', v: 10, on: 1 }, { k: 'd', v: 2, on: 1 })], ['y = −x + 10, x − y = 2', 'x = −y + 10, x − y = 2', 'y = −x + 10, 2·x − 10 = 2', 'x = 6'], 'a lock goes over, the line is put into the other');
    eq([go(t, { k: 's', v: 1 }), go(t, { k: 's', v: -1, on: 1 }), go(t, { k: 's', v: 1 }, { k: 'd', v: 2 })], ['2·x = 12, x − y = 2', 'x + y = 10, −2·y = −8', 'x = 6'], 'lines added and subtracted');
    eq([go(t, { k: 'm', v: 2 }), go(t, { k: 'n', v: -1, on: 1 }), go(t, { k: 'd', v: 2 }), go(t, { k: 'y' }), go(P([1, 1, 3], [1, -1]), { k: 'a', v: -3 })], ['2·x + 2·y = 20, x − y = 2', 'x + y = 10, −x + y = −2', 'frac', 'deep', 'x + y = 10, x − y = 2'], 'the dial does both sides of a line');
    eq(go(P([2, 1], [1, -1]), { k: 's', v: -1, on: 1 }, { k: 'n', v: -1, on: 1 }, { k: 'x', z: 'y', side: 'l', on: 1 }), '2·x + y = 16, x = −2·y + 14', 'signs');
    eq(M.apply(t, { k: 's', v: 1 }, M.cfg(26)).ok, false, 'lines are added only where the buttons are');
    let bad = 0, dead = 0, won = 0; for (let i = 0; i < 400; i++) { const lv = 26 + i % 4, c = M.cfg(lv), u = M.make(lv, rnd, i % 6); let q = { layers: [], rhs: 0, rx: 0, sys: u.sys };      // whatever is played, it stays true and a way out stays open
      for (let j = 0; j < 12 && q.sys; j++) { const on = rnd() < .5 ? 1 : 0, v = Math.pow(2, Math.floor(rnd() * 4)), all = [{ k: 'a', v: rnd() < .5 ? v : -v, on }, { k: 'n', v: -1, on }, { k: 'y', on }, { k: 'y', on }, { k: 's', v: rnd() < .5 ? 1 : -1, on }, ...'xy'.split('').flatMap(z => ['l', 'r'].map(side => ({ k: 'x', z, side, on }))), ...[2, 3, 5].flatMap(p => [{ k: 'm', v: p, on }, { k: 'd', v: p, on }])], r = M.apply(q, all[Math.floor(rnd() * all.length)], c); if (!r.ok) continue; q = r; if (q.sys) { bad += q.sys.pair.some(l => !holds(l, u)); dead += !M.solve([], c, 0, q.sys).length; } else bad += q.rhs != u.x; }
      for (const o of q.sys ? M.solve([], c, 0, q.sys) : []) { const r = M.apply(q, o, c); if (r.ok) q = r; } won += !q.sys && q.rhs == u.x; }
    eq([bad, dead, won], [0, 0, 400], 'random moves in a free system: true, never stuck'); }
  { const w = M.cfg(75), T = { x: 6, y: 5, z: 4 }, P = (...a) => ({ layers: [], rhs: 0, rx: 0, sys: { pair: a.map(([a, b, c, w]) => M.lineAt({ a, b, c, w: w && L(w) }, T)) } }), go = (q, ...ops) => { for (const o of ops) { const r = M.apply(q, o, w); if (!r.ok) return r.why; q = r; } return M.say(q); }, X = (z, on) => ({ k: 'x', z, side: 'l', on });      // three equations by hand
    const t = P([0, 0, 2], [0, 1, 1], [1, 1, 1]); eq(M.say(t), '2·z = 8, y + z = 9, x + y + z = 15', 'three equations in words');
    eq(go(t, { k: 'd', v: 2 }, { k: 'y' }), 'z = 4, y + 4 = 9, x + y + 4 = 15', 'what is found goes to every line that needs it, in one move');
    eq(go(t, { k: 'd', v: 2 }, { k: 'y' }, { k: 'a', v: -4, on: 1 }, { k: 'a', v: -1, on: 1 }, { k: 'a', v: 1, on: 1 }, { k: 'y', on: 1 }, { k: 'a', v: -8, on: 2 }, { k: 'a', v: -1, on: 2 }), 'x = 6', 'and so to the end');
    eq([go(P([1, 1, 1], [1, 1, 0], [0, 1, -1]), X('y', 1), { k: 'y', on: 1 }), go(P([1, 1, 1], [1, 1, 0], [0, 1, -1]), X('z', 2), { k: 'y', on: 2 })], ['z + 11 = 15, x = −y + 11, y − z = 1', 'x + 2·z + 1 = 15, x + z + 1 = 11, y = z + 1'], 'one lock told by the others');
    const s = P([1, 1, 1], [1, -1, 1], [2, 1, -1]); eq([go(s, { k: 's', v: -1, from: 1 }), go(s, { k: 's', v: 1, on: 1, from: 2 }), go(s, { k: 's', v: 1, on: 1 }), go(s, { k: 's', v: 1, on: 1, from: 1 })], ['2·y = 10, x − y + z = 5, 2·x + y − z = 13', 'x + y + z = 15, 3·x = 18, 2·x + y − z = 13', 'deep', 'deep'], 'the line to add is named when there are three');
    const b = P([1, 1, 0, [['m', 2]]], [1, -1], [1, 1, 1, [['m', 3], ['a', -4]]]); eq(M.say(b), '2·(x + y) = 22, x − y = 1, 3·(x + y + z) − 4 = 41', 'something round the locks');
    eq([go(b, X('x', 0)), go(b, { k: 's', v: 1, from: 1 }), go(b, { k: 'd', v: 2 }), go(b, { k: 'd', v: 3, on: 2 }), go(b, { k: 'a', v: 4, on: 2 }, { k: 'd', v: 3, on: 2 }), go(b, X('y', 1), { k: 'y', on: 1 })], ['deep', 'deep', 'x + y = 11, x − y = 1, 3·(x + y + z) − 4 = 41', 'frac', '2·(x + y) = 22, x − y = 1, x + y + z = 15', '2·(2·y + 1) = 22, x = y + 1, 3·(2·y + z + 1) − 4 = 41'], 'it goes first, but a lock can be told inside it');
    eq([go(P([1, 1, 0, [['m', 2], ['a', 4]]], [1, -1], [0, 1, 1]), { k: 'd', v: 2 }), go(P([1, 1, 0, [['d', 11]]], [1, -1], [0, 1, 1]), { k: 'm', v: 11 })], ['x + y + 2 = 13, x − y = 1, y + z = 9', 'x + y = 11, x − y = 1, y + z = 9'], 'a factor through the brackets');
    let bad = 0, dead = 0, won = 0; for (let i = 0; i < 400; i++) { const lv = 70 + i % 8, c = M.cfg(lv), u = M.make(lv, rnd, i % 6); let q = { layers: [], rhs: 0, rx: 0, sys: u.sys }; const N = u.sys.pair.length, any = n => Math.floor(rnd() * n);      // whatever is played, it stays true and a way out stays open
      for (let j = 0; j < 14 && q.sys; j++) { const on = any(N), v = Math.pow(2, any(4)), all = [{ k: 'a', v: rnd() < .5 ? v : -v, on }, { k: 'n', v: -1, on }, { k: 'y', on }, { k: 'y', on }, { k: 's', v: rnd() < .5 ? 1 : -1, on, from: (on + 1 + any(N - 1)) % N }, { k: 'x', z: 'xyz'[any(3)], side: 'lr'[any(2)], on }, { k: 'm', v: [2, 3][any(2)], on }, { k: 'd', v: [2, 3][any(2)], on }], r = M.apply(q, all[any(all.length)], c); if (!r.ok) continue; q = r; if (q.sys) { bad += q.sys.pair.some(l => !holds(l, u)); dead += !M.solve([], c, 0, q.sys).length; } else bad += q.rhs != u.x; }
      for (const o of q.sys ? M.solve([], c, 0, q.sys) : []) { const r = M.apply(q, o, c); if (r.ok) q = r; } won += !q.sys && q.rhs == u.x; }
    eq([bad, dead, won], [0, 0, 400], 'random moves in three equations and in brackets: true, never stuck'); }
  { eq([...M.ORDER].sort((a, b) => a - b), M.LEVELS.map((_, k) => k), 'every round stands in one topic'); eq([M.nameOf(0), M.nameOf(16), M.nameOf(29), M.nameOf(72), M.nameOf(60)], ['1.1.1', '1.2.3', '11.2.1', '12.1.1', '7.3.5'], 'topic, unit, round');
    // the road: two rounds of a unit, then the next thought; past the summit and the branch; who goes beyond it goes on to the end of the unit
    eq([0, 1, 30, 16, 31, 33, 38, 44, 6, 57, 76, 60, 69].map(M.nextOf), [1, 30, 2, 31, 33, 2, 3, 19, 55, 78, null, null, null], 'the way through the tree'); eq([30, 1, 16, 43, 40].map(M.moreOf), [16, null, null, 44, null], 'the harder ones beside it');
    ok(M.ROAD.length > 45 && new Set(M.ROAD).size == M.ROAD.length && M.TOPICS.every(t => t.units.every(u => u.rounds.slice(0, u.way).every(k => M.ROAD.includes(k) == !t.off))), 'the road goes through every unit but those of the summit and the branch');
    ok(M.TREE.length == 5 && M.TREE.every(s => s.ru && s.en) && M.TOPICS.every(t => t.rounds.length > 2 && t.ru && t.en && t.units.every(u => u.ru && u.en && u.rounds.length) && t.from.every(f => M.TOPICS.some(o => o.id == f))), 'every section, topic and unit has a name, every topic a ladder, and it grows out of one there is');
    for (const t of M.TOPICS) ok(t.rounds.every(k => M.SHOW[k] && M.cfg(k).kinds), t.id);
    { const all = (k, f) => { for (let i = 0; i < 400; i++) { const t = M.make(k, rnd, i % 6); if (!f(M.say(t), t)) return M.say(t); } return true; }; eq([all(15, s => /^\d+ \/ x [+−]/.test(s)), all(22, s => /\(x/.test(s) && !/\) [+−]/.test(s)), all(11, s => !/\(/.test(s)), all(78, s => !/[2-9]\d* =|− /.test(s.replace(/·/g, '')) || /x =/.test(s)), all(79, s => /^\d·x = (\d·)?x \+ \d+$/.test(s)), all(26, (s, t) => { const [a, b] = t.sys.pair; return Math.abs(a.a) == Math.abs(b.a) || Math.abs(a.b) == Math.abs(b.b); })], [true, true, true, true, true, true], 'one thought at a time: a number beside the fraction, a number under it, locks alone, a ready pair'); }
    let off = 0; for (const lv of [11, 20, 12, 21, 13, 14, 24, 25]) for (let i = 0; i < 1500; i++) { const t = M.make(lv, rnd, i % 6), c = M.cfg(lv); for (const o of M.solve(t.layers, c, t.rx, t.sys)) if ((o.k == 'm' || o.k == 'd') && !c.primes.includes(o.v) || o.k == 'a' && !c.segs.includes(Math.abs(o.v))) off++; } eq(off, 0, 'every move of the answer is on the dial'); }
  { const w = M.cfg(15), R1 = { k: 'r', v: 1 }, say = q => [q.fx, flat(q), M.num(q.rhs)];      // one over a: both sides are turned over
    eq([M.text(L([['r', 1], ['m', 12]])), M.text(L([['a', 3], ['r', 1], ['m', 12], ['a', -1]])), M.text(L([['m', 3], ['r', 1]])), M.value(L([['r', 1], ['m', 12]]), 4)], ['12 / x', '12 / (x + 3) − 1', '1 / (3·x)', 3], '12 / x as it is written');
    let q = M.apply(st([['r', 1], ['m', 12]], 4), R1, w); eq(say(q), ['share', 'd12', '1/3'], '12 / x = 3, turned over');
    eq([M.apply(q, { k: 'a', v: 1 }, w).why, M.apply(q, { k: 'd', v: 2 }, w).why], ['frac', 'frac'], 'a fraction is multiplied first');
    q = M.apply(q, { k: 'm', v: 2 }, w); eq(say(q), ['merge', 'd6', '2/3'], 'x / 6 = 2/3'); q = M.apply(q, { k: 'm', v: 3 }, w); eq(say(q), ['merge', 'd2', '2'], 'x / 2 = 2');
    q = M.apply(st([['a', 3]], 2), R1, w); eq(say(q), ['wrap', 'a3 r1', '1/5'], 'x + 3 = 5, turned over'); eq(say(M.apply(q, R1, w)), ['cancel', 'a3', '5'], 'and back');
    eq([M.apply(st([['a', -4]], 4), R1, w).ok, M.apply(st([['a', 3]], 2), R1, M.cfg(5)).ok], [false, false], 'zero has no 1/a, and before its rounds there is none');
    let bad = 0, turned = 0; const ops = [NEG, R1, R1, { k: 'a', v: 4 }, { k: 'a', v: -1 }, { k: 'm', v: 2 }, { k: 'm', v: 3 }, { k: 'd', v: 2 }, { k: 'd', v: 5 }];
    for (let i = 0; i < 4000; i++) { const t = M.make([9, 10, 15][i % 3], rnd, i % 7); let q = { layers: t.layers, rhs: t.rhs }; for (let j = 0; j < 10; j++) { const w = M.apply(q, ops[Math.floor(rnd() * ops.length)], M.cfg(15)); if (w.ok) { turned += !Number.isInteger(w.rhs); q = w; } } if (Math.abs(M.value(q.layers, t.x) - q.rhs) > 1e-6 || !M.ratio(q.rhs)) bad++; }
    eq([bad, turned > 1000], [0, true], 'random moves with fractions that broke an equation'); }
  { let n = 0; for (let i = 0; i < 1000; i++) if (M.make(6, rnd).layers.some(l => l.k == 'n')) n++; ok(n > 200 && n < 700, 'tasks that subtract the lock on level 7: ' + n + ' of 1000'); }
  eq(M.solve(L([['d', 6]]), c).map(M.opText), ['×2', '×3'], 'x / 6 opens with two primes');
  eq(M.addPath(7, [1, 2, 4, 8]), [8, -1], '7 is 8 − 1');
  eq(M.addPath(-3, [1, 2, 4]), [-1, -2], '−3 is −2 −1');
eq(M.addPath(3, [1, 2, 4]), [2, 1], '3 is 2 + 1');
  eq(M.addCost(15, [1, 2, 4, 8, 16]), 2, '15 is 16 − 1');
  eq(M.typed('1', [1, 2, 4, 8, 16]), { hit: 1, more: true }, 'typing 1 with 16 on the arm');
  eq(M.typed('16', [1, 2, 4, 8, 16]), { hit: 16, more: false }, 'typing 16');
  eq(M.typed('1', [2, 3, 5, 7, 11, 13]), { hit: null, more: true }, 'typing 1 on the primes');
  eq(M.typed('9', [1, 2, 4, 8, 16]), { hit: null, more: false }, 'typing 9');
  eq(M.typed('16', [1, 2, 4]), { hit: null, more: false }, 'typing 16 before the level has it');
  eq(M.grade(3, 3, 4, 8).stars, 3, 'a clean answer at the usual pace'); eq(M.grade(3, 6, 4, 8).stars, 1, 'twice the moves'); eq(M.grade(3, 3, 4, 8, true).stars, 1, 'with a hint');
  eq([M.grade(3, 3, 14, 8).stars, M.grade(3, 3, 30, 8).stars], [2, 1], 'slower than usual');
  // the heat: how the next lock is made after the one before it
  const f = o => +M.feel({ layers: 3, par: 6, moves: 6, used: 31, hinted: false, said: false, right: false, ahead: 0, ...o }).toFixed(2);
  eq([f({}), f({ used: 8 }), f({ used: 8, said: true, right: true, ahead: 1 }), f({ used: 90, said: true, right: true, ahead: 1 })], [.12, .82, 1, .5], 'quick or right early: harder; to think long and be right is no slowness');
  ok(f({ used: 90 }) < 0 && f({ moves: 12 }) < -.4 && f({ said: true }) < -.4 && f({ hinted: true }) < -.6, 'slow, wasteful, wrong or with a clue: easier');
  for (let lv = 0; lv <= M.MAXL; lv++) {      // one rung turns one knob by one notch, and every task of a rung takes just that many moves for its hardest layer
    const c = M.cfg(lv), n = M.ladder(lv).length, K = [...Array(n + 1)].map((_, h) => M.knobs(lv, h)); eq(K[n], { acts: c.acts, size: 1, layers: c.d[1] > c.d[0] ? 1 : 0 }, `round ${lv + 1}: all the knobs up`);
    ok(K.slice(1).every((k, h) => [k.acts - K[h].acts, 2 * (k.size - K[h].size), k.layers - K[h].layers].sort().join() == '0,0,1'), `round ${lv + 1}: one knob at a time`);
    for (let i = 0; i < 300; i++) { const h = i % (n + 1), t = M.make(lv, rnd, h); if (isFree(c)) { const box = c.box ? 2 * c.round : 0, tri = c.kinds == 'trio'; ok(t.par >= (tri ? c.shape == 'all' && K[h].size < .5 ? 2 : 3 + K[h].acts : 2 + K[h].acts) && t.par <= (tri ? 6 : 4) + 2 * K[h].acts + box, `round ${lv + 1}, heat ${h}: ${M.say(t)} takes ${t.par} moves`); continue; } if (c.bare) { ok(t.par <= 2, `round ${lv + 1}: ${M.say(t)} takes ${t.par} moves`); continue; } const most = Math.max(...t.layers.filter(l => l.k == 'a' || !t.rx).concat(t.sys ? [...t.sys.layers, ...M.put(t.layers, M.opened(t.sys))] : []).map(l => M.cost(l, c))); ok(most == K[h].acts, `round ${lv + 1}, heat ${h}: ${M.say(t)} takes ${most} moves a layer`); }
  }
  // three players in one round of three layers: seconds a move and a layer, and how deep they see. The quick one is at the top in a
  // few locks, the slow one stays at the plainest, the one between settles between them; no lock turns more than one rung
  const settle = p => { let sum = 0, step = 0; for (let k = 0; k < 60; k++) { let h = 1; for (let i = 0; i < 12; i++) { const t = M.make(5, rnd, h), used = t.layers.reduce((s, l) => s + p.think * (.5 + .5 * M.cost(l, M.cfg(5))), 0) + t.par * p.tap, said = t.par <= p.see, right = said && rnd() < .8, was = h; h = M.heatOf(h, M.feel({ layers: 3, par: t.par, moves: t.par + (rnd() < p.slip ? 2 : 0), used, said, right, ahead: 1 }), 5); step = Math.max(step, Math.abs(h - was)); if (i > 5) sum += h; } } return [sum / 360, step]; };
  { const [a, b, z] = [{ think: 1.2, tap: 1.3, see: 9, slip: .05 }, { think: 3.5, tap: 2.4, see: 5, slip: .1 }, { think: 9, tap: 4.5, see: 0, slip: .5 }].map(settle); ok(a[0] > 4.5 && b[0] < 4 && b[0] > z[0] + .15 && z[0] < 1.3 && Math.max(a[1], b[1], z[1]) < 1.001, 'a quick, a middling and a slow player: ' + [a, b, z].join(' | ')); }
  eq([M.heatOf(3, M.EASIER, 5), M.gainOf(1, 5, 5), M.gainOf(1, 2, 5), +M.gainOf(0, 2, 5).toFixed(2), M.warm(4, 1, 6), M.warm(4, .1, 6), M.warm(4, .1, 12)], [1.5, 1, .6, .3, 4, 3, 2], 'after the time ran out it is easier; one lock is a round when it is as hard as can be and flies');
  eq([M.clock(3, 0), M.clock(1, 5), M.clock(4, 10), M.clock(9, 12)], [120, 60, 120, 180], 'the clock: two minutes for a newcomer, then one to three by the pace');
  eq([M.paceOf(0, 8), M.paceOf(10, 5), +M.paceOf(10, 20).toFixed(1)], [8, 8.5, 10.8], 'the pace follows faster answers quickly and slower ones slowly');
  eq([M.roll(0, () => 0), M.roll(0, () => .999999), M.roll(1, () => .999999)], [0, 8, 8], 'the ends of the capsule roll');
  const share = lk => { let n = 0, sum = 0; for (let i = 0; i < 20000; i++) { const k = M.roll(lk, rnd); sum += k; if (!k) n++; } return [n / 20000, sum / 20000]; };
  const [c0, m0] = share(0), [c1, m1] = share(1);
  ok(Math.abs(c0 - .5) < .02 && c1 < .35 && m1 > m0 * 1.8, `a high level leans the odds upwards (common ${c0} and ${c1}, mean tier ${m0} and ${m1})`);
  eq([M.luck(0), M.luck(10)], [.4, 1], 'luck from the level');
  eq([1, 2, 3, 4, 5, 6, 7, 9].map(M.stake), [4, 8, 16, 32, 64, 128, 256, 256], 'every layer doubles the stack');
  eq([M.worth({ layers: L([['a', 3]]) }, M.cfg(0)), M.worth({ layers: L([['a', 88]]) }, M.cfg(33)), M.worth({ layers: Array(7).fill({ k: 'a', v: 1 }) }, M.cfg(0))], [1, 3, 6], 'hard numbers double it too, layers by themselves up to 128');
  for (const t of M.TOPICS) { const p = t.rounds.map(M.price); ok(p[0] == 0 && p.slice(1).every((v, i) => v > p[i] && v % 5 == 0), `${t.id}: the first round is free, every next one costs more: ${p}`); const w = t.rounds.map(k => M.stake(M.worth(M.SHOW[k], M.cfg(k)))); ok(Math.max(...w) >= 2 * w[0] && t.rounds.slice(1).every((k, i) => p[i + 1] <= 12 * Math.max(...w.slice(0, i + 1))), `${t.id}: the hardest round pays much more than the first, and no price is out of reach: ${w}`); }
  eq([[0, 1, 2, 9].map(m => M.pot(3, 3, m)), [0, 1, 2, 3, 4, 5, 9].map(m => M.pot(1, 4, m)), [0, 1, 4, 11].map(m => M.pot(3, 12, m))], [[16, 8, 4, 1], [4, 3, 2, 1, 1, 1, 1], [16, 13, 8, 1]], 'every move costs, a layer about a half; the last coin stays');
  for (let l = 1; l < 9; l++) for (let p = l; p <= Math.min(24, 4 * l); p++) { let bad = 0; for (let m = 1; m < p; m++) if (!(M.pot(l, p, m) < M.pot(l, p, m - 1))) bad++; eq(bad, 0, `${l} layers, ${p} moves: every move on the shortest way is felt`); }
  { const w = M.cfg(8), run = ms => { let L1 = L([['a', 15]]), need = M.solve(L1, w).length, over = 0, q = { layers: L1, rhs: 20 }; for (const v of ms) { q = M.apply(q, { k: 'a', v }, w); const now = M.solve(q.layers, w).length; over += M.detour(need, now); need = now; } return [over, M.pot(1, 2, over)]; };
    eq([run([-16, 1]), run([-8, -4, -2, -1]), run([4, -4, -16, 1])], [[0, 4], [2, 2], [2, 2]], '15 as 16 − 1 keeps all four coins, as 8 + 4 + 2 + 1 two of them'); }
  { let bad = 0; for (let i = 0; i < 6000; i++) { const lv = i % (M.MAXL + 1), t = M.make(lv, rnd, i % 7), w = M.cfg(lv); let q = t, need = t.par; for (const op of M.solve(t.layers, w, t.rx, t.sys)) { q = M.apply(q, op, w); const now = M.solve(q.layers, w, q.rx, q.sys).length; bad += M.detour(need, now); need = now; } } eq(bad, 0, 'the shortest way never costs a coin after the guess'); }
}
{ const notes = JSON.parse(fs.readFileSync(path.join(root, 'math/notes.json'), 'utf8')), v = /name="version" content="([^"]+)"/.exec(fs.readFileSync(path.join(root, 'math/index.html'), 'utf8'))[1];
  eq(notes[0].v, v, 'the version of the page heads the list of changes'); ok(notes.every(n => n.ru.length && n.ru.length == n.en.length), 'every version says what has changed, in both languages'); }
console.log(fails ? `model: ${fails} failed` : 'model: ok');

// ---------- the page: parts that do not depend on each other, each in a browser of its own ----------
// Served over the web like the real page: under file:// headless Chrome now and then forgets localStorage at a reload
const files = http.createServer((q, a) => {
  const f = path.join(root, 'math', path.basename(new URL(q.url, 'http://x').pathname) || 'index.html');
  if (!fs.existsSync(f)) { a.writeHead(204); return a.end(); }
  a.writeHead(200, { 'content-type': f.endsWith('.js') ? 'text/javascript' : f.endsWith('.json') ? 'application/json' : 'text/html; charset=utf-8' }); a.end(fs.readFileSync(f));
}).listen(0);
await new Promise(r => files.once('listening', r));
async function part(run) {
  const g = await open(`http://localhost:${files.address().port}/`, { w: 390, h: 844, dsf: 2 }), { page, sleep } = g;
  const shot = name => page.screenshot({ path: path.join(out, name + '.png') });
  const text = () => page.evaluate(() => NOIDMATH.text());
  const at = sel => page.evaluate(sel => { const r = document.querySelector(sel).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2, r.height]; }, sel);
  const tapAt = async (sel, dy = 0) => { const p = await at(sel); await page.touchscreen.tap(p[0], p[1] + dy * p[2]); };
  const tapSeg = (arm, v) => tapAt(`.arm[data-arm="${arm}"] .seg[data-v="${v}"] text`);
  try { await sleep(300); await run({ page, sleep, shot, text, at, tapAt, tapSeg }); } catch (e) { ok(false, 'a part of the test broke off: ' + e.stack); }
  ok(!g.errors.length, 'page errors:\n' + g.errors.join('\n'));
  await g.browser.close();
}
await Promise.all([part(async ({ page, sleep, shot, text, tapSeg }) => {
eq(await page.evaluate(() => [NOIDMATH.S.cfg.level, NOIDMATH.S.T, /^[12]:\d\d$/.test(document.querySelector('#clk').textContent), document.querySelectorAll('#dial .seg').length]), [0, 120, true, 4], 'a new player: level 1, two minutes on the lock, four numbers on the dial');
await shot('math-1-first');

// taps: 2·(x + 3) = 10 opens with ÷2, −2, −1
await page.evaluate(() => { NOIDMATH.level(4.2); NOIDMATH.set([['a', 3], ['m', 2]], 2, true); });
await sleep(200);
await shot('math-2-brackets');
await tapSeg('/', 2); await sleep(380);
await shot('math-3-operation-lands');
await sleep(600);
eq(await text(), 'x + 3 = 5', 'after ÷2');
await tapSeg('/', 2); await sleep(100);
eq(await text(), 'x + 3 = 5', '5 does not divide by 2: the move is refused');
ok(await page.evaluate(() => /2[.,]5/.test((document.querySelector('.calc.bad b') || {}).textContent)), 'and the card shows why: 2.5 is not whole');
await shot('math-3b-refused');
ok(await page.evaluate(() => document.querySelector('.arm[data-arm="/"] .seg[data-v="2"]').classList.contains('dim')), '÷2 is dimmed while the right side is odd');
await tapSeg('-', 2); await tapSeg('-', 1);      // the second tap does not wait for the first one's picture
eq(await page.evaluate(() => [NOIDMATH.S.phase, NOIDMATH.S.rhs, NOIDMATH.S.moves]), ['won', 2, 3], 'the lock is open: x = 2 in three moves');
await page.waitForFunction(() => document.querySelectorAll('#stars b').length, { timeout: 6000, polling: 30 });
eq(await page.evaluate(() => [NOIDMATH.save.n, NOIDMATH.save.coins]), [1, 0], 'the answer is counted; without a guess it pays nothing');
eq(await page.evaluate(() => [document.querySelector('#eq .code').textContent, document.querySelectorAll('#stars b:not(.no)').length]), ['2', 3], 'the code is on the lock, three stars');
await shot('math-4-open');
await sleep(1500);
eq(await page.evaluate(() => NOIDMATH.S.phase), 'play', 'the next lock is dealt');

// stuck: the outer layer stirs, then the number that takes it off lights up
await page.evaluate(() => { NOIDMATH.set([['a', 3], ['m', 2]], 2, true); NOIDMATH.S.idle = 100; });
await sleep(150);
eq(await page.evaluate(() => [!!document.querySelector('.sh.top.nudge'), [...document.querySelectorAll('#dial .seg.hint')].map(e => e.parentNode.dataset.arm + e.dataset.v).join(), NOIDMATH.S.hinted]), [true, '/2', true], 'a hint after a long pause');
await shot('math-4b-hint');

// a drag from the hub: the knob goes right to ×3, back to the hub cancels
await page.evaluate(() => NOIDMATH.set([['a', 1]], 2, true));
const box = await page.evaluate(() => { const r = document.querySelector('#dial').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
const seg3 = await page.evaluate(() => { const r = document.querySelector('.arm[data-arm="*"] .seg[data-v="3"] text').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
const drag = async (to) => {
  const cdp = await page.createCDPSession(), pt = (x, y) => [{ x, y, id: 1 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(box[0], box[1]) });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(seg3[0], seg3[1]) });
  await sleep(60);
  if (to == 'hot') ok(await page.evaluate(() => document.querySelector('.arm[data-arm="*"] .seg[data-v="3"]').classList.contains('hot')), 'the number under the finger is lit');
  if (to == 'back') await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(box[0], box[1]) });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach();
};
await drag('back'); eq(await text(), 'x + 1 = 3', 'a drag that returns to the hub does nothing');
await drag('hot'); eq(await text(), '3·(x + 1) = 9', 'a drag released on ×3 multiplies both sides');
}), part(async ({ page }) => {
// a layer comes off: the sum is written out in the line, and the sword cuts exactly the coins that are gone
  const film = await page.evaluate(async () => {
    NOIDMATH.screen(''); NOIDMATH.level(5.2); NOIDMATH.set([['a', 3], ['m', 5], ['a', 1]], 4); await new Promise(r => setTimeout(r, 200)); NOIDMATH.op('-', 1);
    const line = new Set(), end = performance.now() + 2200; let sword = 0, chop = 0, most = 0;
    while (performance.now() < end) {
      const r = document.querySelector('#eq .run'), e = document.querySelector('#eq').getBoundingClientRect(), b = document.querySelector('#sheet').getBoundingClientRect(); if (r && Math.abs(parseFloat(getComputedStyle(document.querySelector('#eq')).fontSize) - parseFloat(document.querySelector('#eq').style.fontSize)) < .2) most = Math.max(most, e.right - b.right);
      line.add(document.querySelector('#eq .rhs').textContent + (r ? ' ' + r.querySelector('u').textContent + (r.classList.contains('done') ? r.querySelector('.res').textContent : '') : ''));
      if (document.querySelector('.sword')) sword = 1; chop = Math.max(chop, document.querySelectorAll('.chop').length); await new Promise(r => requestAnimationFrame(r));
    }
    NOIDMATH.guess(4); NOIDMATH.op('/', 5); await new Promise(r => setTimeout(r, 300)); const calm = !document.querySelector('.sword'); NOIDMATH.flush();
    return [[...line], sword, chop, document.querySelectorAll('#stack i').length, most < 4, calm];
  });
  eq(film, [['36', '36 −1', '36 −1=35', '35'], 1, 6, 10, true, true], 'the sum in the line; the sword takes 6 coins of 16, and none once the guess is written');
    // what stands on the sheet, what flies and what the vault gets is one number, whatever the tier; without a right guess it is none
  await page.evaluate(() => { const c = FX.coins, v = VAULT.show; window.SEEN = []; FX.coins = (f, t, n, o) => { SEEN.push(n); c(f, t, n, o); }; VAULT.show = (n, fresh, o) => { SEEN.push('+' + fresh); v(n, fresh, o); }; });
  const coinsOf = (L, x, g, tier, ops) => page.evaluate(async (L, x, g, tier, ops) => {
    NOIDMATH.screen(''); NOIDMATH.hooks.tier = tier; NOIDMATH.level(10.2); NOIDMATH.set(L, x); if (g != null) NOIDMATH.guess(g); const had = NOIDMATH.save.coins, sheet = +document.querySelector('#stack b').textContent; for (const o of ops) NOIDMATH.op(...o);
    SEEN.length = 0; const end = performance.now() + 30000; while (performance.now() < end && NOIDMATH.S.phase != 'play' && !VAULT.open) await new Promise(r => setTimeout(r, 40)); const seen = SEEN.join(); NOIDMATH.flush(); NOIDMATH.flush(); await new Promise(r => setTimeout(r, 400)); NOIDMATH.screen('');
    return [sheet, NOIDMATH.save.coins - had, seen];
  }, L, x, g, tier, ops);
  const six = [['a', 1], ['m', 2], ['a', 1], ['m', 3], ['a', 1], ['m', 2]], open6 = [['/', 2], ['-', 1], ['/', 3], ['-', 1], ['/', 2], ['-', 1]];
  eq(await coinsOf(six, 3, 3, 3, open6), [128, 128, '128,128,+128'], 'six layers seen through: 128 on the sheet, 128 fly, 128 in the vault');
  eq(await coinsOf([['a', 1], ['m', 2]], 3, 3, 8, [['/', 2], ['-', 1]]), [8, 8, '8,8,+8'], 'the rarest capsule does not change the coins');
  eq(await coinsOf([['a', 1]], 3, null, 0, [['-', 1]]), [4, 0, '4'], 'no guess: the four coins fall off the table and none is won');
  eq(await coinsOf([['a', 15]], 5, 5, 0, [['-', 16], ['+', 1]]), [4, 4, '4,4,+4'], '15 as 16 − 1: all the coins');
  eq((await coinsOf([['a', 15]], 5, 5, 0, [['-', 8], ['-', 4], ['-', 2], ['-', 1]]))[1], 2, '15 as 8 + 4 + 2 + 1: the wasted moves are cut off after the guess too');
  eq(await page.evaluate(async () => { NOIDMATH.set([['a', 15]], 5); NOIDMATH.guess(5); NOIDMATH.op('-', 8); await new Promise(r => setTimeout(r, 1200)); const got = [NOIDMATH.S.bet, document.querySelectorAll('#stack i').length]; NOIDMATH.set([['n', -1], ['a', 5]], 3); NOIDMATH.op('n'); await new Promise(r => setTimeout(r, 1300)); return [...got, NOIDMATH.text(), document.querySelector('#eq .lhs').textContent.replace('?', 'x')]; }), [3, 3, 'x − 5 = -2', 'x−5'], 'a wasted move is seen on the stack; ± turns a difference round');
  await page.evaluate(() => { NOIDMATH.hooks.tier = null; });
}), part(async ({ page, sleep, shot, text }) => {
// the keyboard at level 8: + − × ÷ half-select an arm, digits pick the number, a pause tells 1 from 16
await page.evaluate(() => { NOIDMATH.level(7.2); NOIDMATH.set([['a', 17], ['m', 3]], 4, true); });
await page.keyboard.press('/');
ok(await page.evaluate(() => document.querySelector('.arm[data-arm="/"]').classList.contains('half')), '÷ half-selects the left arm');
await shot('math-5-keyboard-arm');
await page.keyboard.press('3');
eq(await text(), 'x + 17 = 21', '/ 3 divides at once: no other prime begins with 3');
eq(await page.evaluate(() => { for (const key of ['-', '1']) dispatchEvent(new KeyboardEvent('keydown', { key })); const got = [NOIDMATH.text(), [...document.querySelectorAll('.arm[data-arm="-"] .seg.cand')].map(e => e.dataset.v).join()]; dispatchEvent(new KeyboardEvent('keydown', { key: 'Backspace' })); return got; }), ['x + 17 = 21', '1,16'], 'after "− 1" nothing yet: it may be 16, and both are lit');
await page.evaluate(() => { for (const key of ['1', '6']) dispatchEvent(new KeyboardEvent('keydown', { key })); });      // no slower than fingers, however busy the machine is
eq(await text(), 'x + 1 = 5', '"1" then "6" quickly is −16');
await shot('math-6-keyboard-digit');
await page.keyboard.press('1'); await sleep(750);
eq(await page.evaluate(() => [NOIDMATH.S.phase, NOIDMATH.S.rhs]), ['won', 4], '"1" and a pause is −1 (the arm stays selected): x = 4');
await sleep(3000);
await page.evaluate(() => NOIDMATH.set([['a', 2]], 3, true));
await page.keyboard.press('ArrowUp'); await page.keyboard.press('9');
eq(await text(), 'x + 2 = 5', '9 is not on the arm: refused');
await page.keyboard.press('ArrowRight'); await page.keyboard.press('1'); await sleep(700);
eq(await text(), 'x + 2 = 5', '× 1 alone is nothing: it waits for 11 or 13');
await page.keyboard.press('Escape');

// the time runs out: the lock opens by itself, the round goes back to its start, the way is shown by itself, then an easier lock
await page.evaluate(() => { NOIDMATH.level(4.2); NOIDMATH.set([['m', 3], ['a', 4]], 2, true); NOIDMATH.S.t = .25; });
await sleep(1150);
eq(await page.evaluate(() => [NOIDMATH.S.phase, +NOIDMATH.save.s.toFixed(2)]), ['late', 4], 'it takes the round back to its start, and not out of it');
await shot('math-7-late');
eq(await page.evaluate(() => [document.querySelector('#eq .code').textContent, NOIDMATH.save.coins - NOIDMATH.save.won, document.body.classList.contains('told')]), ['2', 0, true], 'the lock shows its number, no coins for it');
await sleep(2300);
eq(await page.evaluate(() => NOIDMATH.S.phase), 'demo', 'the answer is being shown');
await shot('math-8-answer-shown');
await sleep(6500);
eq(await page.evaluate(() => [NOIDMATH.S.phase, NOIDMATH.S.cfg.level]), ['play', 4], 'then a lock of the same round');
}), part(async ({ page, sleep, shot, tapAt, tapSeg }) => {
// the guess: a note on the sheet, its keys under it, then the moves check it and a right guess drops a capsule
await page.evaluate(() => { localStorage.removeItem('noid_math'); NOIDMATH.save.caps.fill(0); NOIDMATH.level(4.2); NOIDMATH.set([['a', 3], ['m', 2]], 2); NOIDMATH.hooks.tier = 3; });
eq(await page.evaluate(() => { const k = document.querySelector('#keys').getBoundingClientRect(), s = document.querySelector('#sheet').getBoundingClientRect(), d = document.querySelector('#dial').getBoundingClientRect(); return [document.querySelectorAll('#keys button').length, k.top >= s.bottom - 8, k.bottom <= d.top + 1, getComputedStyle(document.querySelector('[data-k=neg]')).display]; }), [13, true, true, 'none'], 'the keys of the guess stand between the sheet and the dial, no sign on this level');
const lcd = () => page.evaluate(() => document.querySelector('#noteN').textContent), key = k => tapAt(`#keys [data-k="${k}"]`);
eq(await page.evaluate(() => { const at = x => { NOIDMATH.set([['a', 3]], x); return [document.querySelectorAll('#noteN i').length, document.querySelectorAll('#eq .wh').length, document.querySelector('#noteN').textContent, !!document.querySelector('#eq .mn')]; }, res = [7, 12, -5, -14].map(at); NOIDMATH.set([['a', 3], ['m', 2]], 12); return res; }), [[1, 1, '?', false], [2, 2, '??', false], [1, 1, '?', false], [2, 2, '??', false]], 'as many boxes and wheels as digits, a minus is not given away');
const wheels = () => page.evaluate(() => document.querySelector('#eq .code').textContent);
await key(1); eq([await lcd(), await wheels()], ['1?', '1?'], 'a digit goes into the first box and on the first wheel'); await key('ok');
eq(await page.evaluate(() => [NOIDMATH.S.guess, document.querySelector('#note').classList.contains('no')]), [null, true], 'half a code is no guess');
await key(7); eq([await lcd(), await wheels()], ['17', '17'], 'the second digit'); await key(5); eq(await lcd(), '5?', 'all boxes are full: the next digit begins again'); await key(7);
eq(await page.evaluate(() => [NOIDMATH.S.guess, NOIDMATH.S.moves, document.querySelector('#note').classList.contains('draft')]), [null, 0, true], 'typed, not written down yet, and no move is made of it');
await shot('math-11-guess-keys');
await key('del'); eq(await lcd(), '5?', 'the eraser takes the last digit');
await key('del'); await key('del'); await key(0); await key(2); eq(await lcd(), '2?', 'no zero in front'); await page.evaluate(() => NOIDMATH.set([['a', 3], ['m', 2]], 2)); await key(2);
eq(await page.evaluate(() => [NOIDMATH.S.full, document.querySelectorAll('#stack i').length]), [8, 8], 'two layers: a stack of eight coins stands on the sheet');
eq(await page.evaluate(() => { const e = [...document.querySelector('#bet').children].filter(e => e.offsetWidth), x = e.map(a => a.getBoundingClientRect().left); return [e.map(a => a.id || a.textContent), x.every((v, i) => !i || v > x[i - 1])]; }), [['guess', 'note', 'to win', 'stack'], true], 'the note and the stack read as one phrase');
await page.evaluate(() => { NOIDMATH.S.t = 90; }); await sleep(120); eq(await page.evaluate(() => document.querySelectorAll('#stack i').length), 8, 'time takes nothing away');
await key('ok'); await page.evaluate(() => { NOIDMATH.S.t = 60; }); await sleep(120);
eq(await page.evaluate(() => [NOIDMATH.S.guess, NOIDMATH.S.bet, document.querySelector('#noteN').textContent, document.body.classList.contains('picking'), document.querySelector('#stack').classList.contains('set')]), [2, 8, '2', false, true], 'the guess is on the note and stops the stack where it was');
await tapSeg('/', 2); await sleep(50); await tapSeg('-', 2); await sleep(50); await tapSeg('-', 1);
await page.waitForFunction(() => /ok|bad/.test(document.querySelector('#note').className), { timeout: 9000, polling: 30 });
eq(await page.evaluate(() => [document.querySelector('#note').classList.contains('ok'), NOIDMATH.save.caps[3], NOIDMATH.save.coins, document.querySelector('#bagn').textContent]), [true, 1, 8, '0'], 'a right guess: the note is ticked, the coins are the stack on the sheet, whatever the capsule, and the coins are still on their way');
await page.waitForFunction(() => document.querySelector('#fx .cap:not(.sealed)'), { timeout: 12000, polling: 30 }); await shot('math-12-capsule-climbs');
ok(await page.evaluate(() => !!document.querySelector('#fx .cap')), 'the capsule is on the table');
await page.waitForFunction(() => document.querySelector('#fx .cap.open'), { timeout: 12000, polling: 30 }); await shot('math-13-capsule-opens');
eq(await page.evaluate(() => document.querySelector('.sum').textContent), '+8', 'the coins are written under it');
await page.waitForFunction(() => VAULT.open && VAULT.baked == 8, { timeout: 9000 }); await shot('math-14-vault');
await page.waitForFunction(() => !VAULT.open && NOIDMATH.S.phase == 'play', { timeout: 6000 }); await sleep(350);
eq(await page.evaluate(() => [NOIDMATH.S.guess, NOIDMATH.S.bet, document.querySelector('#bagn').textContent, document.querySelector('#noteN').textContent, !!document.querySelector('#fx .cap'), document.querySelectorAll('#stack i').length == NOIDMATH.S.full, FX.load < 400]), [null, null, '8', '?', false, true, true], 'the coins are in the vault, the next lock has a blank note and a full stack');
for (const width of [320, 375, 390]) {      // the longest phrase there is: a guess of two digits below zero and the tallest stacks
  await page.setViewport({ width, height: 700, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  ok(await page.evaluate(() => ['#hud', '#pause', '#sheet', '#pad'].every(k => document.querySelector(k).offsetLeft + document.querySelector(k).offsetWidth <= innerWidth)), `nothing sticks out of a screen ${width} wide`);
  for (const n of [30, 64, 128]) ok(await page.evaluate(n => { NOIDMATH.set(Array.from({ length: 6 }, (_, i) => ['a', i + 1]), 2); NOIDMATH.S.pot = n; NOIDMATH.guess(-17); const k = document.querySelector('#stack'), b = document.querySelector('#bet'); return document.querySelectorAll('#stack i').length == n && k.offsetLeft + k.offsetWidth <= b.clientWidth && k.offsetHeight < 70; }, n), `the longest phrase with ${n} coins fits a sheet on a screen ${width} wide`);
}
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, hasTouch: true, isMobile: true }); await sleep(200);
await page.evaluate(() => { NOIDMATH.set([['a', 3], ['m', 2]], 2); NOIDMATH.guess(5); NOIDMATH.op('/', 2); NOIDMATH.guess(2); }); eq(await page.evaluate(() => NOIDMATH.S.bet), 5, 'a guess changed after a move is priced anew');
eq(await page.evaluate(() => {
  const { S, guess, set, op } = NOIDMATH, res = [], wipe = () => { document.querySelector('#keys [data-k=del]').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); document.querySelector('#keys [data-k=ok]').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); };
  set([['a', 3], ['m', 2]], 2); guess(5); op('/', 2); guess(5); res.push(S.bet); wipe(); res.push(S.guess, S.bet, S.pot); guess(5); res.push(S.bet); guess(7); res.push(S.bet); guess(5); res.push(S.bet);
  set([['a', 3], ['m', 2]], 2); op('/', 2); op('*', 2); op('+', 1); res.push(S.pot); return res;
}), [8, null, null, 5, 8, 5, 5, 2], 'the same number keeps its price, wiped and written again too; another one is priced anew, and every move costs');
await page.evaluate(() => NOIDMATH.set([['a', 3], ['m', 2]], 2)); await key(7); await tapSeg('/', 2); await sleep(700);
eq(await page.evaluate(() => [NOIDMATH.S.guess, NOIDMATH.S.bet, NOIDMATH.text(), document.querySelector('#note').classList.contains('draft')]), [7, 8, 'x + 3 = 5', false], 'a move writes the typed guess down first, at the price before the move');
for (const [w, h] of [[320, 568], [375, 548], [390, 660], [844, 340]]) {      // small screens: keys for a finger, nothing over anything, six layers still legible
  await page.setViewport({ width: w, height: h, deviceScaleFactor: 1, hasTouch: true, isMobile: true }); await sleep(250);
  const m = await page.evaluate(() => {
    NOIDMATH.set([['a', 20], ['m', 13], ['a', 11], ['d', 5], ['a', -21], ['m', 3]], -7);
    const R = s => document.querySelector(s).getBoundingClientRect(), k = R('#keys'), s = R('#sheet'), d = R('#dial'), b = R('#keys [data-k="3"]'), e = R('#eq'), p = R('#bet'), side = innerWidth > innerHeight;
    return { key: [Math.round(b.width), Math.round(b.height)], over: k.top < s.bottom - 10 || (side ? k.right > d.left + 1 || k.bottom > innerHeight : k.bottom > d.top + 1) || d.bottom > innerHeight, eq: e.bottom <= p.bottom - 46 && e.top >= s.top && e.right <= s.right + 2, font: parseFloat(document.querySelector('#eq').style.fontSize) };
  });
  ok(m.key[0] >= 36 && m.key[1] >= 33 && !m.over && m.eq && m.font >= 13, `the keys on a screen ${w} × ${h}: ${JSON.stringify(m)}`);
  await shot('math-15-keys-' + w);
}
// every number of the fullest dial, and of one with 32 on it, takes a finger 42 points wide laid on its middle: iPhone with Safari's bars
await page.setViewport({ width: 390, height: 664, deviceScaleFactor: 1, hasTouch: true, isMobile: true }); await sleep(250);
eq(await page.evaluate(() => {
  const c = NOIDMATH.model.LEVELS[10], was = c.segs, s0 = NOIDMATH.save.s, bad = [], dial = document.querySelector('#dial'), send = (type, x, y) => dial.dispatchEvent(new PointerEvent(type, { clientX: x, clientY: y, pointerId: 1, bubbles: true }));
  for (const segs of [was, [...was, 32]]) {
    c.segs = segs; NOIDMATH.level(10.5); const d = dial.getBoundingClientRect(), ox = d.left + d.width / 2, oy = d.top + d.height / 2; let n = 0;
    for (const g of dial.querySelectorAll('.seg')) {
      const r = g.querySelector('text').getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, l = Math.hypot(x - ox, y - oy), ux = (x - ox) / l, uy = (y - oy) / l; n++;
      for (const [a, b] of [[0, 0], [21, 0], [-21, 0], [0, 21], [0, -21], [14, 14], [14, -14], [-14, 14], [-14, -14]]) {
        send('pointerdown', x + ux * a - uy * b, y + uy * a + ux * b); const hot = dial.querySelector('.hot'); send('pointercancel', x, y);
        if (hot != g) bad.push(g.textContent + ' ' + a + ',' + b);
      }
    }
    if (n != segs.length * 2 + 12) bad.push(n + ' numbers');
    for (const [cls, way] of [['flip', -1], ['rec', 1]]) for (const [x, y] of [[4, 0], [18, 0], [30, 0], [16, 21], [16, -21]]) { send('pointerdown', ox + way * x, oy + y); const hot = dial.querySelector('.hot'); send('pointercancel', ox, oy); if (!hot || !hot.classList.contains(cls)) bad.push(cls + ' ' + x + ',' + y); }      // ± and 1/a, each a half of the middle
  }
  c.segs = was; NOIDMATH.level(s0); return bad;
}), [], 'a finger hits every number');
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, hasTouch: true, isMobile: true }); await sleep(200);
await page.evaluate(() => { NOIDMATH.set([['a', 3]], 2); NOIDMATH.guess(9); NOIDMATH.op('-', 2); NOIDMATH.op('-', 1); });
await page.waitForFunction(() => /ok|bad/.test(document.querySelector('#note').className), { timeout: 12000, polling: 30 });
eq(await page.evaluate(() => [document.querySelector('#note').classList.contains('bad'), NOIDMATH.save.caps.reduce((a, b) => a + b), NOIDMATH.save.coins]), [true, 1, 8], 'a wrong guess: crossed out, no capsule, nothing taken and nothing paid');
await page.waitForFunction(() => NOIDMATH.S.phase == 'play', { timeout: 12000, polling: 30 });
eq(await page.evaluate(() => NOIDMATH.S.phase), 'play', 'and the next lock comes at once');
await page.evaluate(() => { NOIDMATH.screen(''); NOIDMATH.level(8.2); NOIDMATH.set([['a', 9]], -12); });
await page.keyboard.press('='); await page.keyboard.press('1'); await page.keyboard.press('-'); await page.keyboard.press('7');
eq(await page.evaluate(() => [document.body.classList.contains('picking'), getComputedStyle(document.querySelector('[data-k=neg]')).display != 'none', document.querySelector('#noteN').textContent]), [true, true, '−17'], '"=" opens the guess from the keyboard, the sign is there from level 9');
await page.keyboard.press('Backspace'); await page.keyboard.press('2'); await page.keyboard.press('Enter');
eq(await page.evaluate(() => [NOIDMATH.S.guess, document.querySelector('#noteN').textContent]), [-12, '−12'], 'typed: −12');
await page.keyboard.press('='); await page.keyboard.press('4'); eq(await lcd(), '4?', 'a new digit writes over the old guess');
await page.keyboard.press('Backspace'); await page.keyboard.press('Enter');
eq(await page.evaluate(() => [NOIDMATH.S.guess, document.querySelector('#noteN').textContent]), [null, '??'], 'an erased guess leaves the note blank');
await page.click('#bag'); await sleep(450);
eq(await page.evaluate(() => [NOIDMATH.S.paused, VAULT.open, VAULT.baked, document.querySelector('#vn').textContent, document.querySelectorAll('#shelf span:not(.none)').length]), [true, true, 8, '8', 1], 'the coins in the bar open the vault, the game waits');
await tapAt('#vtop'); await sleep(80); eq(await page.evaluate(() => [NOIDMATH.S.paused, VAULT.open]), [false, false], 'a tap closes it');
eq(await page.evaluate(() => [...document.querySelectorAll('#stat b')].map(b => b.textContent)), ['4', '50%', '2'], 'the vault tells coins for a lock, right guesses and the layers still on');
eq(await page.evaluate(() => [[1, 0], [36, 36], [137, 36], [500, 90], [20000, 1000], [100000, 300]].filter(([n, f]) => {      // [all, just won]
  const h = VAULT.plan(n, f, 390, 520), Y = [...h.Y], old = n - f;
  const fits = h.X.length == n && h.X.every(x => x >= h.r * .9 && x <= 391 - h.r * .9) && Math.max(...Y.slice(-1000), ...h.tops.map(i => Y[i])) + h.r <= 521;
  const stacked = Y.slice(0, old).every((y, i) => i % h.cap == 0 || y > Y[i - 1]), before = !old || !f || h.front > 2 * h.r;      // the handful lies on the floor before the stacks
  return !(fits && stacked && before);
})), [], 'every coin has its place in the room: the old ones in stacks, the handful before them');
}), part(async ({ page, sleep, shot, at, tapAt, tapSeg }) => {
  // a system: the second lock is found with the dial, a tap puts it in the first equation, and one lock is left
  const say = () => page.evaluate(() => NOIDMATH.text()), look = () => page.evaluate(() => { const S = NOIDMATH.S, r = document.querySelector('#eq').getBoundingClientRect(), b = document.querySelector('#box').getBoundingClientRect(); return [S.on, S.pot, S.phase, document.querySelectorAll('#eq .ln').length, !!document.querySelector('#eq .ln.ready'), r.right <= b.right + 1 && r.bottom <= b.bottom + 1]; });
  await page.evaluate(() => { NOIDMATH.level(13.2); NOIDMATH.set([['m', 2], ['y', 1]], 3, true, 0, [[['a', 3]], 5]); });
  eq([await say(), await look()], ['y + 3 = 8, 2·x + y = 11', [1, 32, 'play', 2, false, true]], 'two equations, the dial works on the one that opens first'); await shot('math-20-system');
  await tapAt('#eq .ln[data-l="0"] .eqs'); eq((await look())[0], 0, 'a tap chooses the other line');
  await tapSeg('-', 1); await sleep(900); eq(await say(), 'y + 3 = 8, 2·x + y − 1 = 10', 'and the dial works on it'); await tapSeg('+', 1); await sleep(900);
  await tapAt('#eq .ln[data-l="1"] .eqs'); await tapSeg('-', 2); await sleep(1000); await tapSeg('-', 1); await sleep(1000);
  eq([await say(), await look()], ['y = 5, 2·x + y = 11', [0, 5, 'play', 2, true, true]], 'the second lock is a number'); await shot('math-21-system-ready');
  await tapAt('#eq .ln.ready'); await sleep(1000);
  eq([await say(), await look()], ['2·x + 5 = 11', [0, 3, 'play', 0, false, true]], 'it takes the place of the same lock below');
  await page.evaluate(() => NOIDMATH.guess(3)); await tapSeg('-', 4); await tapSeg('-', 1); await tapSeg('/', 2); await page.waitForFunction(() => NOIDMATH.save.coins, { timeout: 5000 });
  eq(await page.evaluate(() => [NOIDMATH.S.phase, NOIDMATH.save.coins]), ['won', 2], 'and the last one opens as ever, and pays its share');
  await page.evaluate(() => { NOIDMATH.flush(); NOIDMATH.level(14.2); NOIDMATH.set([['y', 1]], 4, true, 0, [[], 6, 1]); }); await sleep(60);
  eq([await say(), await look()], ['y = x + 2, x + y = 10', [0, 32, 'play', 2, true, true]], 'the second lock is told by the first'); await shot('math-22-system-told');
  await tapAt('#eq .ln[data-l="0"] .lock.u1'); await sleep(1000); eq(await say(), 'x + x + 2 = 10', 'the lock itself can be tapped too, and an expression comes in its place');
  await tapAt('#eq .tap'); await sleep(300); await tapSeg('-', 2); await tapSeg('/', 2); await sleep(50); eq(await page.evaluate(() => [NOIDMATH.S.phase, NOIDMATH.S.rhs]), ['won', 4], 'the same locks are joined');
  // a bunch is one button, and a hand shows it until the player has done it three times, and again when they are stuck
  { const bunch = (taps, L = [['b', [1, 1]]], x = 4, rx) => page.evaluate((taps, L, x, rx) => { NOIDMATH.flush(); NOIDMATH.flush(); NOIDMATH.level(78.2); NOIDMATH.save.taps = taps; NOIDMATH.set(L, x, true, rx); return NOIDMATH.text(); }, taps, L, x, rx);
    const see = () => page.evaluate(() => [document.querySelectorAll('#eq .join').length, !!document.querySelector('#eq .join .hand'), (document.querySelector('#eq .gh b') || {}).textContent || '', document.querySelectorAll('#eq .takes').length]);
    await bunch([0, 0]); await sleep(60); eq(await see(), [1, true, '2', 0], 'a hand shows that two locks become 2·x');
    await tapAt('#eq .join>i'); await sleep(900); eq([await say(), await see(), await page.evaluate(() => NOIDMATH.save.taps)], ['2·x = 8', [0, false, '', 0], [1, 0]], 'the green plus joins them');
    await bunch([3, 0]); await sleep(60); eq(await see(), [1, false, '', 0], 'who has done it three times sees no hand');
    await page.evaluate(() => { NOIDMATH.S.idle = 999; }); await sleep(120); eq((await see())[1], true, 'but it comes to who is stuck');
    await bunch([3, 0], [['m', 2]], 4, 1); await sleep(60); eq([await say(), await page.evaluate(() => [document.querySelectorAll('#eq .tap .hand').length, document.querySelectorAll('#eq .takes').length])], ['2·x = x + 4', [1, 2]], 'a lock at the right is shown to leave both sides');
    await tapAt('#eq .tap .lock'); await sleep(900); eq([await page.evaluate(() => [NOIDMATH.S.phase, NOIDMATH.save.taps])], [['won', [3, 1]]], 'and it does'); await page.evaluate(() => { NOIDMATH.flush(); NOIDMATH.save.taps = [9, 9]; }); }
  await page.evaluate(() => { NOIDMATH.flush(); NOIDMATH.flush(); NOIDMATH.level(13.2); NOIDMATH.set([['m', 2], ['y', 1]], 3, true, 0, [[['a', 3]], 5]); NOIDMATH.S.on = 0; NOIDMATH.S.idle = 999; }); await sleep(120);
  eq(await page.evaluate(() => [NOIDMATH.S.on, !!document.querySelector('#dial .hint')]), [1, true], 'the hint goes to the line it is about');
  await page.keyboard.press('-'); await page.keyboard.press('2'); await sleep(300); await page.keyboard.press('-'); await page.keyboard.press('1'); await sleep(700); await page.keyboard.press('y'); await sleep(60); eq(await say(), '2·x + 5 = 11', 'and it all works at the keyboard');
  await page.evaluate(() => { NOIDMATH.set([['m', 2], ['y', 1]], 3, true, 0, [[['a', 3]], 5]); NOIDMATH.S.t = .01; }); await page.waitForFunction(() => NOIDMATH.S.phase == 'demo', { timeout: 9000 });
  await page.waitForFunction(() => NOIDMATH.text() == 'x = 3', { timeout: 15000 }); ok(true, 'the answer of a system is shown move by move');
  // a free system: a lock of the lit line goes over, the line that is ready goes into the other one, a tap at the other line lights it
  { const line = () => page.evaluate(() => [NOIDMATH.text(), NOIDMATH.S.on, NOIDMATH.S.moves, document.querySelectorAll('#eq .ln.ready').length, getComputedStyle(document.querySelector('#sums')).display]), fits = () => page.evaluate(() => { const r = document.querySelector('#eq').getBoundingClientRect(), b = document.querySelector('#box').getBoundingClientRect(), s = document.querySelector('#sums').getBoundingClientRect(); return r.right <= b.right + 1 && r.bottom <= b.bottom + 1 && r.left >= Math.max(b.left - 1, s.right); });
    const free = (lv, ...a) => page.evaluate(([lv, a]) => { NOIDMATH.flush(); NOIDMATH.flush(); NOIDMATH.screen(''); NOIDMATH.level(lv + .2); NOIDMATH.pair(...a); }, [lv, a]);
    await page.waitForFunction(() => NOIDMATH.S.phase == 'play', { timeout: 9000 }); await free(26, 6, 4, [1, 1], [1, -1]); await sleep(100);
    eq([await line(), await fits()], [['x + y = 10, x − y = 2', 0, 0, 0, 'none'], true], 'two open equations'); await shot('math-24-free');
    await tapAt('#eq .ln[data-l="1"] .mv'); eq((await line()).slice(0, 3), ['x + y = 10, x − y = 2', 1, 0], 'the first tap lights the line'); await tapAt('#eq .ln[data-l="1"] .mv[data-z="x"]'); await sleep(900); eq((await line()).slice(0, 4), ['x + y = 10, −y = −x + 2', 1, 1, 0], 'the next one takes the lock over');
    await tapAt('#dial .flip'); await sleep(900); eq((await line()).slice(0, 4), ['x + y = 10, y = x − 2', 0, 2, 1], '± makes it say what the red lock is, and the other line is lit'); await shot('math-25-free-ready');
    await tapAt('#eq .ln.ready'); await sleep(1000); eq((await line()).slice(0, 2), ['2·x − 2 = 10, y = x − 2', 0], 'it goes into the other line and stays where it is'); await page.evaluate(() => NOIDMATH.guess(6)); await tapSeg('+', 2); await tapSeg('/', 2); await sleep(60); eq(await page.evaluate(() => [NOIDMATH.S.phase, NOIDMATH.S.rhs, NOIDMATH.text()]), ['won', 6, 'x = 6'], 'the black lock is open');
    await free(28, 5, 3, [2, 3], [5, -3]); await sleep(100); eq([(await line())[4], await fits()], ['flex', true], 'the buttons between the lines'); ok(await page.evaluate(() => [...document.querySelectorAll('#sums button')].every(b => { const r = b.getBoundingClientRect(), t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return t == b && r.width >= 42 && r.height >= 42; })), 'they are open to a finger'); await shot('math-26-free-sum');
    await page.evaluate(() => { NOIDMATH.S.idle = 999; }); await sleep(120); eq(await page.evaluate(() => document.querySelector('.hint').dataset.v), '1', 'the hint shows the button'); await page.evaluate(() => { NOIDMATH.S.idle = 0; });
    await tapAt('#sums [data-v="1"]'); await sleep(1000); eq((await line()).slice(0, 3), ['7·x = 35, 5·x − 3·y = 16', 0, 1], 'the other line is added to the lit one'); eq(await page.evaluate(() => document.querySelector('#hist').textContent.includes('+ (5·')), true, 'and written down as what was added');
    await free(28, 5, 3, [2, 3], [5, -3]); await page.keyboard.press('a'); await sleep(900); await page.keyboard.press('/'); await page.keyboard.press('7'); await sleep(900); eq(await page.evaluate(() => NOIDMATH.S.phase), 'won', 'a system at the keyboard');
    {      // three equations: what is found goes to all of them, a line is added by its own buttons, brackets go first
      const three = (lv, at, L) => page.evaluate(([lv, at, L]) => { NOIDMATH.flush(); NOIDMATH.flush(); NOIDMATH.screen(''); NOIDMATH.level(lv + .2); NOIDMATH.lines(at, L); }, [lv, at, L]), now = async () => (await line()).slice(0, 3);
      await three(72, [6, 5, 4], [{ c: 2 }, { b: 1, c: 1 }, { a: 1, b: 1, c: 1 }]); await sleep(100); eq([await now(), await fits()], [['2·z = 8, y + z = 9, x + y + z = 15', 0, 0], true], 'three equations'); await shot('math-28-three');
      await tapSeg('/', 2); await sleep(1000); await tapAt('#eq .ln.ready'); await sleep(1000); eq(await now(), ['z = 4, y + 4 = 9, x + y + 4 = 15', 1, 2], 'one tap puts the green lock into both lines, and the first of them is lit');
      await tapSeg('-', 4); await sleep(1000); await tapAt('#eq .ln[data-l="2"] [data-z="y"]'); await sleep(1000); eq(await now(), ['z = 4, y = 5, x + 9 = 15', 2, 4], 'the lock where it stands can be tapped as well'); await page.reload(); await sleep(500); await page.evaluate(() => NOIDMATH.screen('')); eq(await now(), ['z = 4, y = 5, x + 9 = 15', 2, 4], 'a reload keeps three equations');
      await tapSeg('-', 8); await sleep(900); await tapSeg('-', 1); await sleep(60); eq(await page.evaluate(() => [NOIDMATH.S.phase, NOIDMATH.S.rhs]), ['won', 6], 'and the dark lock is open');
      // a guess for every unknown: its own note, its own share, checked when the moves find it
      const notes = () => page.evaluate(() => [...document.querySelectorAll('#bet .nt')].filter(e => e.offsetWidth).map(e => e.querySelector('b').textContent + (e.classList.contains('ok') ? ' ok' : e.classList.contains('bad') ? ' bad' : e.classList.contains('found') ? ' found' : '') + (e.classList.contains('sel') ? ' <' : ''))), rolls = () => page.evaluate(() => [...document.querySelectorAll('#bet .pot')].map(e => e.classList.contains('gone') ? 0 : e.querySelectorAll('i').length)), bets = () => page.evaluate(() => NOIDMATH.S.g.map(g => g.bet)), put = async (...k) => { for (const d of k) await tapAt(`#keys [data-k="${d}"]`); };
      const sys3 = () => three(72, [6, 15, 14], [{ c: 1, n: 2 }, { b: 1, c: 1 }, { a: 1, b: 1, c: 1 }]);
      await sys3(); await sleep(400); eq([await notes(), await rolls()], [['? <', '??', '??'], [22, 21, 21]], 'three notes, the stack is shared out');
      // every coin is seen to be thick, the rolls of one lock keep one scale, and a cut roll is a shorter one
      const coins = () => page.evaluate(() => [...document.querySelectorAll('#bet .pot')].filter(e => e.offsetWidth && !e.classList.contains('gone')).map(e => { const all = [...e.querySelectorAll('i')], css = e.querySelector('.cols').style, t = parseFloat(css.getPropertyValue('--t')), seams = all.filter(c => !c.classList.contains('m')), one = seams.length < 2 ? 1 : all.indexOf(seams[1]); return { n: all.length, scale: css.cssText, thick: t * one, wide: Math.max(...[...e.querySelectorAll('.cols span')].map(r => r.offsetWidth)), in: e.offsetLeft + e.offsetWidth <= document.querySelector('#bet').clientWidth + 1 }; }));
      { const three = await coins(); ok(three.every(c => c.thick >= 2.9 && c.in && c.scale == three[0].scale), 'three rolls to one scale, and every coin has an edge ' + JSON.stringify(three));
        await page.evaluate(() => { NOIDMATH.level(28.2); NOIDMATH.pair(6, 4, [1, 1], [1, -1, 3]); }); await sleep(200); const two = await coins(); ok(two.length == 2 && two.every(c => c.n == 128 && c.thick >= 2.9 && c.in), 'a hundred coins in little room are drawn as thick ones ' + JSON.stringify(two));
        await page.evaluate(() => { NOIDMATH.level(4.2); NOIDMATH.set([['a', 3], ['m', 2], ['a', 5]], 7); }); await sleep(200); const [one] = await coins(); ok(one.in && one.thick >= 2.9, 'after a system the roll of a single lock stays on the sheet ' + JSON.stringify(one));
        await page.evaluate(() => NOIDMATH.op('-', 1)); await sleep(1400); const [cut] = await coins(); ok(cut.n < one.n && cut.scale == one.scale && cut.wide < one.wide, 'a cut roll is shorter by the coins that are gone ' + JSON.stringify([one, cut])); await sys3(); await sleep(400); }
      await put(6, 'ok'); eq([await notes(), await bets()], [['6', '?? <', '??'], [22, null, null]], 'after the tick the keys go on to the next lock');
      await tapAt('#bet .nt[data-k="2"]'); await put(1, 3); eq(await page.evaluate(() => [...document.querySelectorAll('#eq .code')].map(e => e.textContent)), ['13', '??', '13', '6', '??', '13'], 'a tap on a note turns the keys to it, and the wheels of that lock follow');
      await tapSeg('-', 2); await sleep(1300); eq([await notes(), await bets(), await page.evaluate(() => document.querySelectorAll('#eq .lock.u2.open').length)], [['6', '?? <', '13 bad'], [22, null, 21], 3], 'the move writes it down; the green lock is found, it opens and its wrong guess is crossed out at once');
      await tapAt('#bet .nt[data-k="2"]'); eq((await notes())[1], '?? <', 'nothing more can be written for it'); await put(1);
      await page.evaluate(() => NOIDMATH.keepRun()); await page.reload(); await sleep(500); await page.evaluate(() => NOIDMATH.screen('')); eq([await notes(), await bets()], [['6', '1? <', '13 bad'], [22, null, 21]], 'a reload keeps all the guesses, what is typed and what is found'); await shot('math-31-three-guesses');
      await put(5, 'ok'); const kept = (await bets())[1]; ok(kept > 0 && kept < 21, 'a later guess is worth less: ' + kept);
      const had = await page.evaluate(() => NOIDMATH.save.coins); for (let i = 0; i < 30 && await page.evaluate(() => NOIDMATH.S.phase == 'play'); i++) { await page.evaluate(() => { const S = NOIDMATH.S, o = NOIDMATH.model.solve(S.layers, S.cfg, S.rx, S.sys)[0]; if (o.k != 'y' && o.on != null && S.on != o.on) document.querySelector(`#eq .ln[data-l="${o.on}"] .eqs`).dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); if (o.k == 'y') NOIDMATH.op('y', o.on); else if (o.k == 'x') NOIDMATH.op('x', { z: o.z, side: o.side, on: o.on }); else NOIDMATH.op({ a: o.v < 0 ? '-' : '+', m: '*', d: '/', n: 'n' }[o.k], Math.abs(o.v)); }); await sleep(250); }
      await page.waitForFunction(() => document.body.classList.contains('told'), { timeout: 5000 });
      eq(await page.evaluate(() => [NOIDMATH.S.phase, NOIDMATH.save.coins]), ['won', had + 22 + kept], 'two right guesses of three are paid, the wrong one loses only its own share'); await sleep(1500); await page.evaluate(() => { NOIDMATH.flush(); NOIDMATH.flush(); }); await sleep(600);
      await sys3(); await tapSeg('-', 2); await sleep(1500); eq([await notes(), (await rolls())[2]], [['? <', '??', '14 found'], 0], 'a lock found without a guess: its number stands on the note, its coins are gone');
      await three(75, [4, 5, 6], [{ a: 1, b: 1, c: 1 }, { a: 1, b: -1, c: 1 }, { a: 2, b: 1, c: -1 }]); await sleep(100); eq(await page.evaluate(() => [...document.querySelectorAll('.pm')].map(e => getComputedStyle(e).visibility).concat(getComputedStyle(document.querySelector('#sums')).display)), ['hidden', 'visible', 'visible', 'none'], 'the lines that are not lit can be added'); await shot('math-29-three-sum');
      await tapAt('#eq .ln[data-l="1"] .pm [data-v="-1"]'); await sleep(1000); eq(await now(), ['2·y = 10, x − y + z = 5, 2·x + y − z = 7', 0, 1], 'the second line is taken away from the first');
      await three(76, [6, 5, 3], [{ a: 1, b: 1, c: 1, w: [['m', 2]] }, { a: 1, b: 1, w: [['m', 3], ['a', -7]] }, { b: 1, c: -1 }]); await sleep(100); eq([await page.evaluate(() => [...document.querySelectorAll('#eq .ln')].map(l => l.querySelectorAll('.mv').length)), await fits()], [[0, 0, 2], true], 'no lock can be taken out of the brackets'); await shot('math-30-three-brackets');
      await tapSeg('/', 2); await sleep(1000); eq(await now(), ['x + y + z = 14, 3·(x + y) − 7 = 26, y − z = 2', 0, 1], 'the factor goes and the brackets open');
      for (const [w, h] of [[320, 568], [375, 548], [844, 340], [390, 664]]) { await page.setViewport({ width: w, height: h, deviceScaleFactor: 2, hasTouch: true, isMobile: true }); await sleep(250); await three(77, [9, 8, 7], [{ a: 3, b: 3, c: 3, w: [['m', 3]] }, { a: 3, b: -2, c: 3 }, { a: 2, b: 3, c: -3 }]); await sleep(150);
        eq([await fits(), await page.evaluate(() => { const b = document.querySelector('#eq .ln[data-l="2"] .pm button').getBoundingClientRect(), n = document.querySelector('#bet').getBoundingClientRect(), l = document.querySelector('#eq .ln[data-l="2"]').getBoundingClientRect(); return [b.width >= 21 || b.width, l.bottom <= n.bottom - 30 || [l.bottom, n.bottom]]; })], [true, [true, true]], `the longest three equations on ${w} by ${h}`); if (h == 664) await shot('math-31-three-long'); }
      await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, hasTouch: true, isMobile: true }); await sleep(250);
    }
    await free(27, 5, 2, [2, 3], [1, -1, 4]); await page.evaluate(() => { NOIDMATH.S.t = .01; }); await page.waitForFunction(() => NOIDMATH.S.phase == 'demo', { timeout: 9000 }); await page.waitForFunction(() => NOIDMATH.text() == 'x = 5', { timeout: 20000 }); ok(true, 'the answer of a free system is shown move by move'); await page.waitForFunction(() => NOIDMATH.S.phase == 'play', { timeout: 9000 });
    for (const [w, h] of [[320, 568], [844, 340], [390, 664]]) { await page.setViewport({ width: w, height: h, deviceScaleFactor: 2, hasTouch: true, isMobile: true }); await sleep(250); for (const [lv, ...a] of [[27, 9, 8, [4, 4, 21], [3, -2, -17]], [29, 9, 8, [4, 5], [6, -5]]]) { await free(lv, ...a); await sleep(120); eq([await fits(), await page.evaluate(() => { const s = parseFloat(document.querySelector('#eq').style.fontSize); return s >= 14 || s; })], [true, true], `a long free system on ${w} by ${h}, round ${lv + 1}`); if (h == 664) await shot('math-27-free-' + lv); } } await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, hasTouch: true, isMobile: true }); await sleep(200); await page.evaluate(() => { NOIDMATH.level(13.2); }); }
  await page.setViewport({ width: 390, height: 664, deviceScaleFactor: 2, hasTouch: true, isMobile: true }); await page.waitForFunction(() => NOIDMATH.S.phase == 'play', { timeout: 9000 }); await sleep(300);
  await page.evaluate(() => { NOIDMATH.level(14.2); NOIDMATH.set([['m', 3], ['y', 1], ['a', -8]], 4, true, 0, [[['a', 12]], 14, 3]); }); await sleep(300);
  { const m = await page.evaluate(() => [parseFloat(document.querySelector('#eq').style.fontSize), Math.min(...[...document.querySelectorAll('#eq .ln')].map(e => e.getBoundingClientRect().height))]); ok(m[0] >= 17 && m[1] >= 34, 'two lines on a small phone: ' + m); } await shot('math-23-system-small');

  // how much it is: under every number as many dots as it says, a multiplier is a pile of as many cards; ÷3 lays the right side out in three rows and two leave
  await page.evaluate(() => { NOIDMATH.flush(); NOIDMATH.level(5.2); NOIDMATH.set([['a', 13], ['m', 3], ['a', -7]], 1); });
  const much = () => page.evaluate(() => [[...document.querySelectorAll('#eq .dots')].map(d => 10 * d.querySelectorAll('.ten').length + d.querySelectorAll('circle').length + (d.querySelector('.less') ? '-' : '')).join(' '), document.querySelectorAll('#eq .pc').length, document.querySelectorAll('#hist .dots').length]);
  eq(await much(), ['13 7- 35', 2, 0], 'dots for 13, 7 taken away and 35, and a pile of three'); await shot('math-24-quantity');
  await page.evaluate(() => { NOIDMATH.set([['a', 2], ['m', 3]], 4); NOIDMATH.op('/', 3); }); await page.waitForFunction(() => document.querySelector('.arr'), { timeout: 5000, polling: 20 });
  eq(await page.evaluate(() => { const a = document.querySelector('.arr'), i = [...a.children]; return [i.length, i.filter(e => e.className == 'go').length, new Set(i.map(e => e.offsetTop)).size]; }), [18, 12, 3], '18 ÷ 3 in rows');
  await sleep(1200); eq([await much(), await page.evaluate(() => document.querySelectorAll('.arr,.pc.gone').length)], [['2 6', 0, 0], 0], 'what is left of it');
  await page.evaluate(() => { NOIDMATH.level(7.2); NOIDMATH.set([['a', 13], ['m', 3]], 2); }); eq(await much(), ['', 0, 0], 'not in the high rounds'); await page.evaluate(() => { NOIDMATH.level(4.2); NOIDMATH.set([['a', 3], ['m', 2]], 2); });
  await tapAt('#pause'); await sleep(120); await tapAt('#opt [data-dots]'); await sleep(80); eq([await much(), await page.evaluate(() => NOIDMATH.save.plain)], [['', 0, 0], 1], 'and it can be switched off'); await tapAt('#opt [data-dots]'); eq((await much())[0], '3 10', 'and on again');
  {      // the sign of multiplication: a dot, a cross, or none; between two numbers there is always one
    const read = () => page.evaluate(() => { const c = document.querySelector('#eq').cloneNode(true); for (const e of c.querySelectorAll('svg')) e.replaceWith(e.classList.contains('dots') ? '' : 'b'); return c.textContent.replace(/\s/g, ''); });
    await page.evaluate(() => { NOIDMATH.screen(''); NOIDMATH.set([['m', 3], ['d', 4], ['m', 5]], 8); NOIDMATH.screen('veil'); }); const seen = [];
    for (const k of [0, 1, 2]) { await tapAt(`#mulo [data-mul="${k}"]`); await sleep(60); seen.push(await read()); if (k == 2) await shot('math-17-signs'); }
    eq(seen, ['5·3·b÷4=30', '5×3×b÷4=30', '5·3b÷4=30'], 'the sign of multiplication');
    for (const [w, h] of [[320, 568], [844, 340]]) { await page.setViewport({ width: w, height: h, deviceScaleFactor: 2, hasTouch: true, isMobile: true }); await sleep(200); ok(await page.evaluate(() => [...document.querySelectorAll('#veil > *')].filter(e => e.offsetHeight).every(e => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth; })), `the pause screen fits ${w} by ${h}`); }
    await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, hasTouch: true, isMobile: true }); await sleep(200); await tapAt('#mulo [data-mul="0"]'); await page.evaluate(() => NOIDMATH.screen('')); }

  // one over a, in the middle of the dial beside ±: 12 ÷ x = 3 is turned over
  await page.evaluate(() => { NOIDMATH.screen(''); NOIDMATH.flush(); NOIDMATH.level(15.2); NOIDMATH.set([['r', 1], ['m', 12]], 4); });
  const rhs = () => page.evaluate(() => [NOIDMATH.text(), document.querySelector('#eq .rhs').textContent, document.querySelectorAll('#eq .cake .on').length, document.querySelector('#dial .rec').classList.contains('dim')]);
  eq(await page.evaluate(() => document.querySelector('#eq .lhs').textContent.replace('?', 'x')), '12÷x', '12 ÷ x on the sheet');
  await tapAt('#dial .rec path'); await sleep(1100); eq(await rhs(), ['x / 12 = 1/3', '13', 1, false], 'the right half of the middle: x ÷ 12 = 1/3, and a third of a cake'); await shot('math-25-one-over-a');
  await tapSeg('+', 1); await sleep(60); eq((await rhs())[0], 'x / 12 = 1/3', 'nothing is added to a fraction');
  await tapSeg('*', 3); await tapSeg('*', 2); await tapSeg('*', 2); await sleep(60); eq(await page.evaluate(() => [NOIDMATH.S.phase, NOIDMATH.S.rhs]), ['won', 4], 'and it opens');
  await page.evaluate(() => { NOIDMATH.flush(); NOIDMATH.flush(); NOIDMATH.level(15.2); NOIDMATH.set([['r', 1], ['m', 12]], 4); }); await page.keyboard.press('r'); await page.keyboard.press('r'); eq((await rhs())[0], '1 / (x / 12) = 3', 'r on the keyboard, and it can be turned back');
}), part(async ({ page, sleep, shot, at, tapAt, tapSeg }) => {
// the light show: it draws, it stops by itself, and the copy of the page that the waves bend looks like the page
await page.evaluate(() => { NOIDMATH.level(5.3); NOIDMATH.set([['a', 3], ['m', 2], ['a', -4]], 4); });
await page.evaluate(() => { FX.q = 1; NOIDMATH.op('+', 4); }); await sleep(330);
ok(await page.evaluate(() => FX.ok && FX.load > 20), 'a layer breaks into shards and sparks');
eq(await page.evaluate(() => { const c = FX.snap(), p = document.querySelector('#sheet').getBoundingClientRect(), k = c.width / innerWidth, d = c.getContext('2d').getImageData((p.left + 10) * k | 0, (p.top + p.height * .72) * k | 0, 4, 12).data; for (let i = 0; i < d.length; i += 4) if (d[i] > 235 && d[i + 2] > 200) return true; return [...d.slice(0, 3)]; }), true, 'the paper is on the copy');
await page.evaluate(() => { NOIDMATH.S.paused = true; }); await sleep(2600);
eq(await page.evaluate(() => [FX.load, document.querySelector('#app').style.transform]), [0, ''], 'and nothing is left of it after a while');
await page.evaluate(() => { NOIDMATH.S.paused = false; });

// every number on the dial wears its sign on every level; from level 7 the hub is ±, a tap on it is times −1
for (let l = 0; l <= M.MAXL; l++) {
  const t = await page.evaluate(l => { NOIDMATH.level(l + .2); return [...document.querySelectorAll('#dial .seg')].map(s => s.closest('.arm').dataset.arm + s.dataset.v + '|' + s.textContent); }, l);
  ok(t.every(v => { const [k, w] = v.split('|'); return w == ({ '+': '+', '-': '−', '*': '×', '/': '÷' })[k[0]] + k.slice(1); }), `level ${l + 1}: a number without its sign: ${t}`);
}
await page.evaluate(() => { NOIDMATH.level(5.2); }); eq(await page.evaluate(() => !!document.querySelector('.hub.flip')), false, 'no ± before level 7');
await page.evaluate(() => { NOIDMATH.level(6.2); NOIDMATH.set([['n', -1], ['a', 5]], 3); });
eq(await page.evaluate(() => document.querySelector('#eq .lhs').textContent.replace('?', 'x')), '5−x', '5 − x on the sheet');
await tapSeg('-', 4); await tapSeg('-', 1); await sleep(60); await shot('math-15-minus-lock');
await tapAt('#dial .hub'); await sleep(60);
eq(await page.evaluate(() => [NOIDMATH.S.phase, NOIDMATH.S.rhs, NOIDMATH.S.moves]), ['won', 3, 3], 'the hub changes the sign of both sides');
await page.evaluate(() => { NOIDMATH.set([['n', -1]], 3); }); await page.keyboard.press('n'); eq(await page.evaluate(() => NOIDMATH.S.rhs), 3, 'n on the keyboard does the same');

// the page never zooms or scrolls: the browser's gestures are stopped, taps and buttons still work
await page.evaluate(() => { NOIDMATH.level(4.2); NOIDMATH.set([['a', 6]], 5); window.leak = []; for (const k of ['touchstart', 'touchmove', 'touchend', 'dblclick', 'wheel']) addEventListener(k, e => { if (!e.defaultPrevented) leak.push(k); }); });
{ const p = await at('#dial .arm[data-arm="-"] .seg[data-v="1"]'); for (let i = 0; i < 4; i++) await page.touchscreen.tap(p[0], p[1]); }
eq(await page.evaluate(() => [NOIDMATH.S.moves, NOIDMATH.S.rhs, visualViewport.scale]), [4, 7, 1], 'four quick taps on one number are four moves and no zoom');
await page.touchscreen.touchStart(200, 300); await page.touchscreen.touchMove(200, 120); await page.touchscreen.touchEnd();
eq(await page.evaluate(() => [scrollY, document.documentElement.scrollTop, leak]), [0, 0, []], 'a drag scrolls nothing, no gesture is left to the browser');
await tapAt('#pause'); await sleep(80); eq(await page.evaluate(() => NOIDMATH.S.paused), true, 'a finger still presses the pause button');
await tapAt('#veil>svg'); await sleep(80); eq(await page.evaluate(() => NOIDMATH.S.paused), false, 'and goes back to the game');

// division is written in the line; the pause screen switches to a fraction bar and back
await page.evaluate(() => { NOIDMATH.level(4.2); NOIDMATH.set([['a', 3], ['d', 2]], 5, true); });
eq(await page.evaluate(() => [document.querySelector('#eq .lhs').textContent.replace('?', ''), !!document.querySelector('#eq .sh.d.row>.par'), !!document.querySelector('#eq .bar')]), ['+3÷2', true, false], '(x + 3) ÷ 2 in the line, with brackets');
await page.click('#pause'); await sleep(100);
const fr = await page.evaluate(() => { const r = document.querySelector('#opt button[data-frac="1"]').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
await page.touchscreen.tap(fr[0], fr[1]); await sleep(100);
eq(await page.evaluate(() => [NOIDMATH.S.paused, !!document.querySelector('#eq .bar'), !!document.querySelector('#eq .par'), JSON.parse(localStorage.noid_math).frac]), [true, true, false, 1], 'the fraction bar is chosen on the pause screen and kept');
await shot('math-8b-pause-setting');
await page.touchscreen.tap(195, 120); await sleep(100);
ok(await page.evaluate(() => !NOIDMATH.S.paused), 'a tap beside the setting goes on with the game');
await page.evaluate(() => NOIDMATH.frac(0));

// every number on the dial wears its sign, on the thinnest rings too
await page.evaluate(() => NOIDMATH.level(10.5));
eq(await page.evaluate(() => [...document.querySelectorAll('#dial .seg')].filter(g => g.textContent != { '+': '+', '-': '−', '*': '×', '/': '÷' }[g.parentNode.dataset.arm] + g.dataset.v).length), 0, 'a sign on every number');
ok(await page.evaluate(() => [...document.querySelectorAll('#dial .seg')].every(g => { const p = g.querySelector('path').getBoundingClientRect(); return [...g.querySelectorAll('text')].every(t => { const r = t.getBoundingClientRect(); return r.left >= p.left && r.right <= p.right && r.top >= p.top && r.bottom <= p.bottom; }); })), 'and every label stays inside its ring');

// the hardest level fits the sheet, and so does a phone on its side
await page.evaluate(() => { NOIDMATH.level(10.5); NOIDMATH.set([['a', -3], ['d', 3], ['a', -28], ['m', 3], ['a', -32], ['m', 5]], 9, true); });
await sleep(200);
const fits = () => page.evaluate(() => { const a = document.querySelector('#eq').getBoundingClientRect(), b = document.querySelector('#box').getBoundingClientRect(); return a.left >= b.left && a.right <= b.right && a.top >= b.top && a.bottom <= b.bottom && parseFloat(getComputedStyle(document.querySelector('#eq')).fontSize) >= 14; });
ok(await fits(), 'six layers fit the sheet');
await shot('math-9-six-layers');
await page.setViewport({ width: 844, height: 390, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
await sleep(400);
ok(await fits(), 'six layers fit the sheet on a phone on its side');
ok(await page.evaluate(() => { const d = document.querySelector('#dial').getBoundingClientRect(); return d.bottom <= innerHeight && d.right <= innerWidth && d.width > 250; }), 'the dial fits a phone on its side');
await shot('math-10-landscape');
}), (async () => {
  // served over the web: a page that finds itself zoomed gets out, and an old copy moves to the version that is out
  let ver = null;
  const srv = http.createServer((q, a) => {
    const u = new URL(q.url, 'http://x'), f = path.join(root, 'math', u.pathname == '/' ? 'index.html' : path.basename(u.pathname));
    if (!fs.existsSync(f)) { a.writeHead(404); return a.end(); }
    let t = fs.readFileSync(f, 'utf8'); if (ver && f.endsWith('notes.json')) t = JSON.stringify([{ v: ver, en: ['third'] }, { v: '98.0', en: ['first', 'second'] }].concat(JSON.parse(t))); if (ver && u.searchParams.has('v')) t = t.replace(/name="version" content="[^"]+"/, `name="version" content="${ver}"`);
    a.writeHead(200, { 'content-type': f.endsWith('.js') ? 'text/javascript' : 'text/html; charset=utf-8' }); a.end(t);
  }).listen(0);
  await new Promise(r => srv.once('listening', r));
  const url = `http://localhost:${srv.address().port}/`, g = await open(url, { w: 390, h: 844, dsf: 1 }), { page, sleep } = g, shot = name => page.screenshot({ path: path.join(out, name + '.png') });
  const zoom = z => page.evaluate(z => { Object.defineProperty(visualViewport, 'scale', { configurable: true, get: () => z }); visualViewport.dispatchEvent(new Event('resize')); }, z);
  const where = () => page.evaluate(() => location.search.replace(/\d{6,}/, 'N'));
  try {
    await sleep(500); eq([await where(), await page.evaluate(() => document.querySelector('#ver').textContent == 'v' + document.querySelector('meta[name=version]').content)], ['', true], 'the newest page stays and shows its version');
    await zoom(2); await sleep(1100); eq(await where(), '?z=N', 'a zoomed page opens anew by itself');
    await zoom(2); await sleep(900);
    eq(await page.evaluate(() => { const b = document.querySelector('#unzoom').getBoundingClientRect(), e = new Event('touchstart', { cancelable: true, bubbles: true }); e.touches = [1]; document.querySelector('#dial').dispatchEvent(e); return [getComputedStyle(document.querySelector('#unzoom')).display, Math.round(b.width), getComputedStyle(document.querySelector('#dial')).touchAction, e.defaultPrevented]; }), ['grid', 64, 'auto', false], 'zoomed again at once: no endless reloads, but a button, and the fingers are free to pinch');
    await zoom(1); await sleep(60); eq(await page.evaluate(() => [getComputedStyle(document.querySelector('#unzoom')).display, getComputedStyle(document.querySelector('#dial')).touchAction]), ['none', 'none'], 'back at the plain scale the gestures are stopped again');

    // a reload in the middle of a lock: everything on the table comes back, and the clock waits
    const table = () => page.evaluate(() => { const { S } = NOIDMATH; return [NOIDMATH.text(), S.task.x, S.moves, S.guess, S.bet, S.full, Math.round(S.t), S.T, S.hist.length, S.left.toFixed(3), document.querySelector('#noteN').textContent, document.querySelectorAll('#stack i').length]; });
    await page.evaluate(() => { NOIDMATH.screen(''); NOIDMATH.level(4.4); NOIDMATH.set([['a', 3], ['m', 2]], 2); NOIDMATH.guess(4); NOIDMATH.op('/', 2); NOIDMATH.S.t = 41.4; }); await sleep(150);
    const was = await table(); await page.reload(); await sleep(500);
    eq([await table(), await page.evaluate(() => [NOIDMATH.S.paused, NOIDMATH.S.screen, +NOIDMATH.save.s.toFixed(1), document.querySelectorAll('#hist div').length])], [was, [true, 'veil', 4.4, 1]], 'a reload puts the lock back: moves, time, guess, stake');
    await sleep(700); eq((await table())[6], was[6], 'the clock stands until the player taps');
    await page.evaluate(() => { NOIDMATH.screen(''); NOIDMATH.op('-', 2); NOIDMATH.op('-', 1); }); eq(await page.evaluate(() => NOIDMATH.S.phase), 'won', 'and it can be opened from there');
    await sleep(1500); const c0 = await page.evaluate(() => [NOIDMATH.save.n, NOIDMATH.save.coins]); await page.reload(); await sleep(400);
    eq([await page.evaluate(() => [NOIDMATH.save.n, NOIDMATH.save.coins]), await page.evaluate(() => [NOIDMATH.S.moves, NOIDMATH.S.phase])], [c0, [0, 'play']], 'a reload in the middle of the reward: the reward is kept and counted once');
    await page.evaluate(() => { NOIDMATH.save.run.ops = [{ k: 'a', v: 1e6 }]; const j = JSON.stringify(NOIDMATH.save); NOIDMATH.S.phase = 'won'; localStorage.setItem('noid_math', j); }); await page.reload(); await sleep(400);
    eq(await page.evaluate(() => [NOIDMATH.S.phase, NOIDMATH.S.moves]), ['play', 0], 'a kept lock that does not add up is dropped for a new one');

    // several locks: they are tapped where they stand, and a reload keeps those too
    const on = () => page.evaluate(() => [NOIDMATH.text(), NOIDMATH.S.pot, document.querySelectorAll('#eq .lock:not(.gh *,.takes *)').length, NOIDMATH.S.phase]), tapLock = async () => { const p = await page.evaluate(() => { const r = document.querySelector('#eq .tap:not(.dim)[data-x="' + NOIDMATH.S.rx + '"]').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2, Math.min(r.width, r.height)]; }); ok(p[2] > 30, 'a lock to tap is large enough: ' + p[2]); await page.touchscreen.tap(p[0], p[1]); };
    await page.evaluate(() => { NOIDMATH.screen(''); NOIDMATH.level(12.7); NOIDMATH.set([['b', [4, 1]], ['a', 3]], 7, true, 2); }); await sleep(150);
    eq(await on(), ['4·x + x + 3 = 2·x + 24', 32, 3, 'play'], 'locks on both sides'); await tapLock(); await sleep(900);
    eq(await on(), ['4·x + x − 2·x + 3 = 24', 18, 3, 'play'], 'the locks at the right are taken from both sides');
    await page.reload(); await sleep(500); await page.evaluate(() => NOIDMATH.screen('')); eq(await on(), ['4·x + x − 2·x + 3 = 24', 18, 3, 'play'], 'a reload keeps them');
    await tapLock(); await sleep(900); eq(await on(), ['3·x + 3 = 24', 11, 1, 'play'], 'the bunch becomes one');
    await page.evaluate(() => { for (const o of NOIDMATH.model.solve(NOIDMATH.S.layers, NOIDMATH.S.cfg)) NOIDMATH.op(o.k == 'a' ? o.v < 0 ? '-' : '+' : '/', Math.abs(o.v)); }); eq(await on().then(a => a[3]), 'won', 'and it is opened');
    await page.evaluate(() => { NOIDMATH.flush(); NOIDMATH.flush(); NOIDMATH.level(13.2); NOIDMATH.set([['m', 2], ['y', 1]], 3, true, 0, [[['a', 3]], 5]); NOIDMATH.op('-', 2); }); await sleep(300); await page.reload(); await sleep(500);
    const two = () => page.evaluate(() => { NOIDMATH.screen(''); return [NOIDMATH.text(), NOIDMATH.S.on, NOIDMATH.S.moves, NOIDMATH.S.pot]; }); eq(await two(), ['y + 1 = 6, 2·x + y = 11', 1, 1, 20], 'a reload keeps a system and the line that was chosen');
    await page.evaluate(() => { NOIDMATH.op('-', 1); NOIDMATH.op('y'); }); await sleep(300); await page.reload(); await sleep(500); eq(await two(), ['2·x + 5 = 11', 0, 3, 8], 'and what was put in its place');
    await page.evaluate(() => { NOIDMATH.level(15.2); NOIDMATH.set([['r', 1], ['m', 12]], 4); NOIDMATH.op('r'); NOIDMATH.op('*', 2); }); await sleep(300); await page.reload(); await sleep(500); eq(await two(), ['x / 6 = 2/3', 0, 2, 4], 'a fraction outlives a reload');
    await page.evaluate(() => { NOIDMATH.level(26.2); NOIDMATH.pair(6, 4, [1, 1], [1, -1]); NOIDMATH.op('x', { z: 'x', side: 'l', on: 0 }); NOIDMATH.op('y', 0); }); await sleep(300); { const was = await two(); await page.reload(); await sleep(500); eq([await two(), was[0]], [was, 'y = −x + 10, 2·x − 10 = 2'], 'a free system outlives a reload'); } await page.evaluate(() => { NOIDMATH.level(12.7); });
    await page.evaluate(() => { NOIDMATH.flush(); NOIDMATH.flush(); }); await sleep(400); await page.evaluate(() => { NOIDMATH.screen(''); NOIDMATH.set([['m', 3], ['a', 2]], 4, true, 1); NOIDMATH.S.t = .1; }); await sleep(8500);
    ok(await page.evaluate(() => NOIDMATH.S.phase == 'play' || NOIDMATH.S.phase == 'demo' && !NOIDMATH.S.rx), 'after the time ran out the locks are taken away in the worked answer too'); await page.evaluate(() => { NOIDMATH.flush(); document.querySelector('#sheet').dispatchEvent(new PointerEvent('pointerdown')); }); await sleep(400);

        // a newer version: nothing moves by itself, a lock in play is not interrupted, the card comes between two locks
    const card = () => page.evaluate(() => [document.querySelector('#news').classList.contains('on'), !!NOIDMATH.S.held]);
    await page.waitForNetworkIdle({ idleTime: 250 });      // this page has asked about versions already and has its answer
    ver = '99.1'; await page.evaluate(() => { NOIDMATH.screen(''); NOIDMATH.set([['a', 3], ['m', 2]], 2); NOIDMATH.op('/', 2); }); await sleep(200); await page.reload(); await sleep(600);      // Chrome hands the last write to a new process a moment later
   
    eq([await card(), await page.evaluate(() => [document.querySelector('#nv').textContent, [...document.querySelectorAll('#nlist h3')].slice(0, 2).map(e => e.textContent), [...document.querySelectorAll('#nlist li')].slice(0, 3).map(e => e.textContent), document.querySelectorAll('#nlist h3').length])], [[true, true], ['New version 99.1', ['99.1', '98.0'], ['third', 'first', 'second'], 2]], 'the card: number and the changes of every version missed, none of the old ones');
    await shot('math-14-news');
    await page.click('#nlater'); eq([await card(), await page.evaluate(() => [document.querySelector('#ver').textContent.includes('→ 99.1'), NOIDMATH.S.moves])], [[false, false], [true, 1]], 'later: the game goes on, a mark stays in the corner');
    await page.evaluate(() => { NOIDMATH.screen(''); NEWS.due = true; }); eq([await page.evaluate(() => NOIDMATH.calm()), (await card())[0]], [false, false], 'a lock in play is not interrupted');
    await page.evaluate(() => { NOIDMATH.op('-', 2); NOIDMATH.op('-', 1); }); await page.waitForFunction(() => NOIDMATH.S.phase == 'play', { timeout: 8000 }); await sleep(100); eq(await card(), [true, true], 'between two locks the card comes');
    await page.click('#nlater'); await page.evaluate(() => { NOIDMATH.screen(''); NOIDMATH.set([['a', 3], ['m', 2]], 2); NOIDMATH.guess(2); NOIDMATH.op('/', 2); NOIDMATH.S.t = 40.45; }); const mid = await table();
    await page.click('#ver'); await sleep(450); await page.click('#nget'); await sleep(900);
    eq([(await where()).replace(/-N/, ''), await page.evaluate(() => document.querySelector('#ver').textContent), await table(), await card()], ['?v=99.1', 'v99.1', mid, [false, false]], 'Update: the new version, and the same lock on the table');
  } catch (e) { ok(false, 'the web part broke off: ' + e.stack); }
  ok(!g.errors.filter(e => !/404/.test(e)).length, 'page errors:\n' + g.errors.join('\n'));
  await g.browser.close(); srv.close();
})(), part(async ({ page, sleep, shot, tapAt }) => {
  // the map of rounds: opened from the bar, every example fits its sheet, a tap on a sheet starts that round
  const on = () => page.evaluate(() => [...document.querySelectorAll('.over.on')].map(e => e.id).join()), sv = () => page.evaluate(() => [Math.floor(NOIDMATH.save.s), NOIDMATH.S.cfg.level, NOIDMATH.S.paused, NOIDMATH.S.phase]);
  const store = k => page.evaluate(k => JSON.parse(localStorage.getItem(k)), k);
  eq(await on(), '', 'a new player starts with a lock, not with a menu');
  await page.evaluate(() => { for (const k of NOIDMATH.model.ORDER) NOIDMATH.save.own[k] = 0; });      // every round open here, the locks have a test of their own
  await tapAt('#lvl'); await sleep(150);
  const cut = () => page.evaluate(() => [...document.querySelectorAll('#rounds .pv')].filter(b => { const e = b.firstChild.getBoundingClientRect(), r = b.getBoundingClientRect(); return e.width > r.width + .5 || e.height > r.height + .5 || e.width < 40; }).length);
  const texts = q => page.evaluate(q => [...document.querySelectorAll(q)].map(b => b.textContent).join(), q), sizes = async what => { for (const [w, h] of [[375, 548], [320, 568], [844, 340], [390, 844]]) { await page.setViewport({ width: w, height: h, deviceScaleFactor: 2, hasTouch: true, isMobile: true }); await sleep(250); eq([await cut(), await page.evaluate(() => [...document.querySelectorAll('.rc .nm')].filter(e => e.scrollWidth > e.clientWidth + 1 || e.getBoundingClientRect().height > 32).length)], [0, 0], `${what} on a screen of ${w} by ${h}`); } };
  eq([await on(), await texts('.rc .top>b'), await texts('#mback b'), await cut()], ['map', '1,1,2,3,4,5', 'Plus and minus', 0], 'the badge opens the rounds of the topic that is played');
  await tapAt('#mback'); await sleep(150); eq([await texts('.rc .top>b'), await texts('.rc .nm'), await page.evaluate(() => document.querySelector('.rc.cur').dataset.t)], ['1,2,3,4,5,6,7,8,9,10,11,12,13', 'Plus and minus,Times and divide,Layers, brackets,Below zero,Minus the lock,Lock below,Tower,Collect locks,Both sides,Put it in,Add the lines,Three locks,Odd dial', '0'], 'one floor up: all the topics');
  await sizes('every topic is whole'); await shot('math-11-map');
  for (let t = 0; t < 13; t++) { await page.evaluate(t => document.querySelector(`.rc[data-t="${t}"]`).click(), t); await sleep(60); eq(await cut(), 0, 'every example is whole in topic ' + (t + 1)); if (t == 10) { await shot('math-11-systems'); await sizes('every system is whole'); } if (t == 6) await sizes('every long one is whole'); if (t == 11) await sizes('every system of three is whole'); await tapAt('#mback'); await sleep(40); }
  {      // a finger that lands on a card moves the list, and the last card comes into view whole; a still finger opens it
    await page.setViewport({ width: 375, height: 548, deviceScaleFactor: 2, hasTouch: true, isMobile: true }); await sleep(250); const c = await page.createCDPSession(), touch = (type, y) => c.send('Input.dispatchTouchEvent', { type, touchPoints: type == 'touchEnd' ? [] : [{ x: 100, y }] }), roll = async d => { for (let k = 0; k < 3; k++) { const y = d < 0 ? 440 : 160; await touch('touchStart', y); for (let i = 1; i <= 14; i++) await touch('touchMove', y + Math.sign(d) * 20 * i); await touch('touchEnd'); await sleep(120); } }, where = () => page.evaluate(() => { const b = document.querySelector('#rounds'), r = b.getBoundingClientRect(), l = b.lastChild.getBoundingClientRect(); return [b.scrollTop > 0, l.bottom <= r.bottom + 1, b.classList.contains('up'), b.classList.contains('down')]; });
    eq(await where(), [false, false, false, true], 'the topics go on below the edge'); await roll(-1); eq(await where(), [true, true, true, false], 'a finger scrolls them to the end'); await roll(1); eq((await where())[0], false, 'and back');
    await tapAt('.rc[data-t="6"]'); await sleep(150); await roll(-1); eq([await on(), ...await where()], ['map', true, true, true, false], 'the rounds of a topic scroll too, and no round is opened by it'); await tapAt('#mback'); await sleep(100); await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, hasTouch: true, isMobile: true }); await sleep(250); await page.evaluate(() => document.querySelector('.rc[data-t="2"]').scrollIntoView({ block: 'nearest' })); }
  await tapAt('.rc[data-t="2"]'); await sleep(120); await tapAt('.rc[data-r="4"]'); await sleep(450); eq([await on(), await sv(), await texts('#lvn')], ['', [4, 4, false, 'play'], '3.2.1'], 'a tap on a topic, a tap on its third round: 3.2.1');

  // three clean locks finish a round: the map opens with its stars, the next round is set
  const solve = () => page.evaluate(() => { const { S, model: M } = NOIDMATH; for (const o of M.solve(S.layers, S.cfg)) NOIDMATH.op({ a: o.v < 0 ? '-' : '+', m: '*', d: '/', n: 'n' }[o.k], o.k == 'a' ? Math.abs(o.v) : o.v); NOIDMATH.flush(); }), dealt = async () => { await page.waitForFunction(() => NOIDMATH.S.phase == 'play', { timeout: 8000 }); await sleep(60); };
  for (let i = 0; i < 3; i++) { await solve(); await dealt(); }
  await sleep(700);
  eq([await on(), await sv(), await page.evaluate(() => [NOIDMATH.save.rd[4].best, document.querySelectorAll('.rc.just .st .on').length, document.querySelector('.rc.cur').dataset.r])], ['map', [41, 41, true, 'play'], [3, 3, '41']], 'three clean locks: three stars on round 3.2.1, 3.2.2 is next');
  await shot('math-12-round-done');
  await tapAt('.rc.cur'); await sleep(100); eq([await on(), await sv()], ['', [41, 41, false, 'play']], 'a tap on the lit sheet goes on');
  await page.evaluate(() => { NOIDMATH.save.lost = 2; NOIDMATH.save.s = 5; NOIDMATH.S.phase = 'demo'; }); await tapAt('#sheet'); await sleep(500);
  eq([await on(), await page.evaluate(() => (document.querySelector('.rc.ease') || { dataset: {} }).dataset.r), (await sv())[0]], ['map', '41', 5], 'after running out of time twice in a row the round before is offered, the round stays');

  // the last round of a topic: the next topic stands after its stars
  await page.evaluate(() => { NOIDMATH.screen(''); NOIDMATH.save.lost = 0; NOIDMATH.save.rd[30].best = NOIDMATH.save.rd[16].best = 2; NOIDMATH.level(30.99); }); await solve(); await dealt(); await sleep(600);
  const next = () => page.evaluate(() => [...document.querySelectorAll('#mnext button')].map(b => b.dataset.r + ' ' + b.querySelector('.wh').textContent + (b.classList.contains('lkd') ? ' ' + b.querySelector('.price').textContent : '')).join());
  eq([await on(), await texts('#mback b'), await page.evaluate(() => [Math.floor(NOIDMATH.save.s), document.querySelectorAll('.rc.just').length]), await next()], ['map', 'Plus and minus', [2, 1], '2 2.1.1Times and divide'], 'the road leaves the topic: a new thought is set, the harder round beside it was passed before');
  await page.evaluate(() => { NOIDMATH.screen(''); NOIDMATH.save.rd[16].best = 0; NOIDMATH.level(30.99); }); await solve(); await dealt(); await sleep(600); eq(await next(), '2 2.1.1Times and divide,16 1.2.3harder', 'the road or a harder round, two buttons');
  await page.evaluate(() => { NOIDMATH.S.did = 1; NOIDMATH.show({ done: 30 }); }); eq(await next(), '30 1.2.2once more,2 2.1.1Times and divide', 'after a play with one star the same round comes first'); await page.evaluate(() => { NOIDMATH.S.did = 3; NOIDMATH.show({ done: 30 }); });
  await tapAt('#mnext .more1'); await sleep(450); eq([await on(), (await sv())[0]], ['', 16], 'who wants it harder goes on in the unit'); await page.evaluate(() => { NOIDMATH.level(16.99); }); await solve(); await dealt(); await sleep(600); eq(await next(), '31 1.2.4next,2 2.1.1Times and divide', 'to its end, with the way back to the road beside it');
  await page.evaluate(() => { NOIDMATH.save.heat = 4; }); await tapAt('#mback'); await sleep(80); await page.evaluate(() => { NOIDMATH.save.s = 30; NOIDMATH.save.rd[30].p = 0; NOIDMATH.screen('map'); }); eq(await next(), '2 2.1.1Times and divide', 'from a round that is passed the button leads on');
  await tapAt('#mnext .on1'); await sleep(450); eq([await on(), (await sv())[0], await page.evaluate(() => [NOIDMATH.save.heat, NOIDMATH.S.task.par])], ['', 2, [0, 1]], 'and one tap starts it, with the plainest numbers, for the thought is new'); await solve(); await dealt(); eq(await page.evaluate(() => [Math.floor(NOIDMATH.save.s), NOIDMATH.save.heat >= 1, NOIDMATH.save.hold]), [2, true, null], 'one good lock, and the numbers are as hard as this player needs them');
  await page.evaluate(() => { NOIDMATH.save.rd[1].best = NOIDMATH.save.rd[0].best = 1; NOIDMATH.level(60.99); }); eq(await page.evaluate(() => { const s = NOIDMATH.save; s.rd[60].best = 1; s.way = 30; s.s = 60; NOIDMATH.screen('map'); return document.querySelector('#mnext button').dataset.r; }), '2', 'from the top of the tower back to the road, where the player had left it'); await page.evaluate(() => { const s = NOIDMATH.save; s.rd[60].best = s.rd[16].best = s.rd[30].best = s.rd[1].best = s.rd[0].best = 0; });
  await page.evaluate(() => { NOIDMATH.level(5); NOIDMATH.screen('map'); }); await tapAt('#mback'); await sleep(80);

  // the saves: a second player, a name, a start of their own, and the first one untouched
  await tapAt('#mwho'); await sleep(100); eq([await on(), await page.evaluate(() => [document.querySelectorAll('.sv').length, document.querySelectorAll('[data-do=ask]').length])], ['saves', [1, 0]], 'the only save cannot be deleted');
  await tapAt('#more'); await sleep(100);
  eq(await page.evaluate(() => [document.activeElement.id, getComputedStyle(document.activeElement).userSelect, parseFloat(getComputedStyle(document.activeElement).fontSize) >= 16]), ['nm', 'text', true], 'the name field has the keyboard, and its letters are large enough for Safari not to zoom');
  await page.keyboard.type('=1<b>'); eq(await page.evaluate(() => [document.querySelector('#nm').value, document.body.classList.contains('picking')]), ['=1<b>', false], 'what is typed goes into the name, not into the game');
  await page.evaluate(() => { document.querySelector('#nm').value = ''; }); await page.keyboard.type('Ann'); await tapAt('#namer .yes'); await sleep(150);
  eq([await on(), await sv(), await page.evaluate(() => [NOIDMATH.save.coins, document.querySelector('#mwho b').textContent])], ['map', [0, 0, true, 'play'], [0, 'Ann']], 'a new player begins at round 1 with nothing');
  eq([(await store('noid_math')).rd[4].best, (await store('noid_math_1')).n, (await store('noid_math_saves')).list.map(a => a.id)], [3, 0, [0, 1]], 'the first save lies where it lay');
  await tapAt('.rc[data-t="1"]'); await sleep(80); await tapAt('.rc[data-r="2"]'); await sleep(450); await solve(); await dealt(); await tapAt('#lvl'); await sleep(100); await tapAt('#mback'); await sleep(60); await tapAt('#mwho'); await sleep(100);
  await shot('math-13-saves');
  await tapAt('.sv[data-id="0"] [data-do=pen]'); await sleep(80); await page.keyboard.type('Bob'); await page.keyboard.press('Enter'); await sleep(80);
  await tapAt('.sv[data-id="0"] .main'); await sleep(150);
  eq([await on(), (await sv())[0], await page.evaluate(() => [NOIDMATH.save.rd[4].best, NOIDMATH.save.coins, document.querySelector('#mwho b').textContent])], ['map', 5, [3, 0, 'Bob']], 'back to the first player: their round, stars, coins and new name');
  eq(await page.evaluate(() => { const o = JSON.parse(localStorage.getItem('noid_math_1')); return [Math.floor(o.s), o.n]; }), [2, 1], 'the second one kept their own');
  await tapAt('#mwho'); await sleep(100); await tapAt('.sv[data-id="1"] [data-do=ask]'); await sleep(60); await tapAt('[data-do=no]'); await sleep(60); eq(await page.evaluate(() => document.querySelectorAll('.sv').length), 2, 'deleting asks first');
  await tapAt('.sv[data-id="1"] [data-do=ask]'); await sleep(60); await tapAt('[data-do=kill]'); await sleep(80); eq([await page.evaluate(() => document.querySelectorAll('.sv').length), await store('noid_math_1')], [1, null], 'the second tap deletes');
}), part(async ({ page, sleep, shot, tapAt }) => {
  // the locks: the first round of a topic is free, the others cost coins. One tap asks, the next one pays; what is paid is remembered with the round
  const texts = q => page.evaluate(q => [...document.querySelectorAll(q)].map(b => b.textContent).join(), q), purse = () => page.evaluate(() => [document.querySelector('#bagn').textContent, document.querySelector('#mcoins b').textContent, NOIDMATH.save.coins, JSON.stringify(NOIDMATH.save.own)]), prices = () => page.evaluate(() => NOIDMATH.model.TOPICS[0].rounds.map(NOIDMATH.model.price).slice(1).join());
  const solve = () => page.evaluate(() => { const { S, model: M } = NOIDMATH; for (const o of M.solve(S.layers, S.cfg)) NOIDMATH.op(o.v < 0 ? '-' : '+', Math.abs(o.v)); NOIDMATH.flush(); }), dealt = async () => { await page.waitForFunction(() => NOIDMATH.S.phase == 'play', { timeout: 8000 }); await sleep(60); };
  await tapAt('#lvl'); await sleep(150); eq([await texts('.rc.lkd .price b'), await page.evaluate(() => [document.querySelectorAll('.rc').length, document.querySelectorAll('.rc.can').length])], [await prices(), [7, 0]], 'a new player: one round is open, the others show what they cost');
  await tapAt('.rc[data-r="1"]'); await sleep(200); eq([await texts('.rc.lkd small'), await page.evaluate(() => [NOIDMATH.S.screen, NOIDMATH.save.s])], ['more: 10', ['map', 0]], 'without the coins it says how many are missing'); await shot('math-14-locks');
  await page.evaluate(() => NOIDMATH.screen('')); for (let i = 0; i < 3; i++) { await solve(); await dealt(); } await sleep(900);
  eq(await page.evaluate(() => [NOIDMATH.S.screen, Math.floor(NOIDMATH.save.s), NOIDMATH.save.rd[0].best, document.querySelector('.rc.cur').dataset.r]), ['map', 0, 3, '0'], 'a round is finished and the next one is locked: the player stays'); eq(await page.evaluate(() => [...document.querySelectorAll('#mnext button')].map(b => b.dataset.r + b.querySelector('small').textContent).join()), await page.evaluate(() => { const l = NOIDMATH.model.price(1) > NOIDMATH.save.coins; return l ? '0once more,1Build a number' : '1Build a number'; }), 'the button offers the next thought, or, short of coins, the round once more'); await tapAt('.rc.cur'); await sleep(150); eq(await page.evaluate(() => [NOIDMATH.S.screen, NOIDMATH.S.phase]), ['', 'play'], 'and may play it again');
  await page.evaluate(() => { NOIDMATH.save.coins = NOIDMATH.save.won = 27; NOIDMATH.screen('map'); }); await sleep(100); eq(await page.evaluate(() => document.querySelectorAll('.rc.can').length), 4, 'four of them can be bought with 27 coins'); await tapAt('.rc[data-r="1"]'); await sleep(150); eq([await texts('.rc.ask u'), (await purse())[3]], ['Open', '{}'], 'the first tap asks'); await shot('math-15-buy');
  await tapAt('.rc[data-r="30"]'); await sleep(100); eq(await page.evaluate(() => [...document.querySelectorAll('.rc.ask')].map(e => e.dataset.r).join()), '30', 'a tap on another one asks about that'); await tapAt('.rc[data-r="1"]'); await sleep(80); await tapAt('.rc[data-r="1"]'); await sleep(900); await shot('math-16-opened'); await sleep(1100);
  eq([await purse(), await page.evaluate(() => [document.querySelector('.rc[data-r="1"]').classList.contains('lkd'), document.querySelectorAll('.rc.can').length, NOIDMATH.S.screen])], [['17', '17', 27, '{"1":10}'], [false, 1, 'map']], 'the second tap pays: ten coins less, and the round is open');
  await tapAt('.rc[data-r="1"]'); await sleep(500); eq(await page.evaluate(() => [NOIDMATH.S.screen, NOIDMATH.S.cfg.level]), ['', 1], 'and it is played'); await page.reload(); await sleep(500); eq(await page.evaluate(() => [document.querySelector('#bagn').textContent, NOIDMATH.save.own[1], NOIDMATH.S.cfg.level]), ['17', 10, 1], 'a reload keeps it');
  await page.evaluate(() => { const o = JSON.parse(localStorage.getItem('noid_math')); delete o.own; o.n++; localStorage.setItem('noid_math', JSON.stringify(o)); }); await page.reload(); await sleep(500); eq(await page.evaluate(() => NOIDMATH.save.own[1]), 10, 'a tab of an older version cannot take it away');
}), (async () => {      // a save of 1.33: the player stands in the last topics of the old map; nothing is lost, nobody is sent back
  const rd = Array.from({ length: 78 }, (_, k) => ({ p: 0, sum: 0, n: 0, best: [0, 3, 40].includes(k) ? 2 : 0 })), g = await open('math/index.html', { w: 390, h: 664, dsf: 1, seed: { noid_math: { s: 10.4, n: 60, heat: 5, coins: 400, won: 400, last: [], own: { 40: 10, 58: 130, 9: 0, 59: 0, 10: 70 }, rd }, noid_math_saves: { cur: 0, mute: 0, list: [{ id: 0, name: 'Old' }] } } }), p = g.page; await new Promise(r => setTimeout(r, 500));
  const all = () => p.evaluate(() => { const s = NOIDMATH.save; return [Math.floor(s.s), s.own, s.coins, s.rd.length, s.rd.filter(d => d.best).length, document.querySelector('#bagn').textContent, document.querySelector('#lvn').textContent]; }), want = [10, { 40: 10, 58: 130, 9: 0, 59: 0, 10: 70, 11: 0, 15: 0 }, 400, 80, 3, '190', '7.3.3'];
  eq(await all(), want, 'a save of 1.33 keeps its round, coins, stars and all that was open'); await p.evaluate(() => NOIDMATH.screen('map')); eq(await p.evaluate(() => [document.querySelector('.unit.here h3').textContent, document.querySelector('#mnext button').dataset.r, document.querySelectorAll('.rc.cur').length]), ['7.3To the top', '10', 1], 'and the map opens where they are'); eq(await p.evaluate(() => { NOIDMATH.save.rd[60].best = 1; NOIDMATH.save.s = 60; NOIDMATH.screen('map'); return document.querySelector('#mnext button').dataset.r; }), '4', 'the way back from the tower leads past what is passed, not to the start'); eq(g.errors, [], 'no errors with an old save'); await g.browser.close();
})(), part(async ({ page, sleep, shot, tapAt }) => {
  // day and night: with the phone by default, live; by hand on the pause screen; everything legible in both
  const now = () => page.evaluate(() => [THEME.mode, document.documentElement.dataset.theme]), phone = async v => { await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: v }]); await sleep(120); };
  const wood = () => page.evaluate(() => { const c = document.querySelector('#wood'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let s = 0; for (let i = 0; i < d.length; i += 4000) s += d[i]; return s / (d.length / 4000); });
  await phone('light'); eq(await now(), ['auto', 'day'], 'a light phone: day'); const day = await wood();
  // the weakest contrast among the letters on their own ground (3 is enough for large bold ones)
  const weak = () => page.evaluate(() => {
    const rgb = c => c.match(/[\d.]+/g).map(Number), lum = c => { const f = v => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; return .2126 * f(c[0]) + .7152 * f(c[1]) + .0722 * f(c[2]); };
    const ground = e => { let c = [0, 0, 0, 0], a = 0; for (; e && a < .99; e = e.parentElement) { const b = rgb(getComputedStyle(e).backgroundColor), k = (b[3] == null ? 1 : b[3]) * (1 - a); c = c.map((v, i) => v + (b[i] || 0) * k); a += k; } return c; };
    let low = [99, ''];
    for (const s of ['.sh.a>.chip', '.sh.m>.chip', '.sh.d>.chip', '.sh.n>.chip', '.rhs', '#bet>span', '#stack b', '#noteN', '#keys [data-k="1"]', '#mwho b', '#msum', '.rc .pe .rhs', '.sv b', '.sv small', '#nv', '#nlist', '#ver']) for (const e of [...document.querySelectorAll(s)].slice(0, 12)) {
      const x = lum(rgb(getComputedStyle(e).color)), y = lum(ground(e)), k = (Math.max(x, y) + .05) / (Math.min(x, y) + .05); if (k < low[0]) low = [+k.toFixed(2), s];
    }
    return low;
  });
  const fill = () => page.evaluate(() => { NOIDMATH.level(8.2); NOIDMATH.set([['n', -1], ['a', 14], ['m', 5], ['a', -15], ['d', 2]], 5); NOIDMATH.screen('saves'); NOIDMATH.screen('map'); NOIDMATH.screen(''); });
  await fill(); const a = await weak(); ok(a[0] >= 4.5, 'by day the letters stand out: ' + a);
  await phone('dark'); eq(await now(), ['auto', 'night'], 'the phone goes dark and the game with it, at once');
  const b = await weak(); ok(b[0] >= 4.5, 'at night the letters stand out: ' + b); ok(await wood() < day * .4, 'the table is repainted'); await shot('math-16-night');
  await tapAt('#pause'); await sleep(150); eq(await page.evaluate(() => document.querySelector('#mode .on').dataset.mode), 'auto', 'the pause screen shows what is chosen');
  await tapAt('[data-mode=day]'); await sleep(80); eq([await now(), await page.evaluate(() => [NOIDMATH.S.paused, localStorage.getItem('noid_math_theme'), document.querySelector('meta[name=theme-color]').content])], [['day', 'day'], [true, 'day', '#b98a57']], 'day by hand on a dark phone; the pause stays');
  await phone('light'); await tapAt('[data-mode=night]'); await sleep(80); eq(await now(), ['night', 'night'], 'night by hand on a light phone');
  await page.setViewport({ width: 844, height: 340, deviceScaleFactor: 1, hasTouch: true, isMobile: true }); await sleep(200);
  ok(await page.evaluate(() => [...document.querySelectorAll('#veil>*')].every(e => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; })), 'the pause screen fits a phone on its side');
  await tapAt('[data-mode=auto]'); await sleep(80); eq(await now(), ['auto', 'day'], 'back to the phone');
}), (async () => {
  // a visit after the update: the progress from before the saves is the first save, and two saves ask who plays
  const old = { s: 4.6, n: 30, mute: 1, frac: 1, pace: 6, coins: 512, caps: [3, 1, 0, 0, 0, 0, 0, 0, 0] };
  for (const [i, [seed, want]] of [[{ noid_math: old }, ['map', 4, 512, 1, 1, [1, 1, 1, 1, ...Array(M.MAXL - 3).fill(0)], true]], [{ noid_math: old, noid_math_saves: { cur: 0, mute: 0, list: [{ id: 0, name: 'A' }, { id: 1, name: 'B' }] } }, ['saves', 4, 512, 1, 2, [1, 1, 1, 1, ...Array(M.MAXL - 3).fill(0)], false]]].entries()) {
    const g = await open('math/index.html', { w: 390, h: 844, dsf: 1, seed }); await g.sleep(300);
    eq(await g.page.evaluate(() => { const on = document.querySelector('.over.on').id; NOIDMATH.screen('saves'); return [on, Math.floor(NOIDMATH.save.s), NOIDMATH.save.coins, NOIDMATH.save.frac, document.querySelectorAll('.sv').length, NOIDMATH.save.rd.map(d => d.best), document.querySelector('#snd').classList.contains('off')]; }), want, 'an old save, visit ' + i);
    ok(!g.errors.length, 'page errors:\n' + g.errors.join('\n')); await g.browser.close();
  }
  const g = await open('math/index.html', { w: 390, h: 844, dsf: 1, seed: { noid_math: { s: 12.4, n: 40, coins: 700, won: 700, rd: [0, 1, 2, 3, 4].map(() => ({ p: 0, sum: 0, n: 0, best: 2 })) } } }); await g.sleep(300);
  eq(await g.page.evaluate(() => { const own = NOIDMATH.save.own; return [Object.keys(own).join(), Object.values(own).every(v => v === 0), document.querySelector('#bagn').textContent]; }), ['1,4,11,12,15,20,40', true, '700'], 'a save from before the locks: what was played is open with all that stood before it, what was free then too, and the coins are there'); await g.browser.close();
})()]);
console.log(fails ? `${fails} FAILED` : 'math: all ok');
process.exit(fails ? 1 : 0);
