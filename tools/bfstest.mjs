import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

vm.runInThisContext(fs.readFileSync(new URL('../src/game/bfsimpulse.js', import.meta.url), 'utf8'));
const { bfsFormatSeed, bfsParseSeed, bfsShortestTime, bfsSynth } = globalThis;

test('zero-softlock invariant across 140 seeded tasks spanning all 7 symmetric Grade 1-3 stages', () => {
  for (let stage = 1; stage <= 7; stage++) {
    for (let seed = 1; seed <= 20; seed++) {
      const syn = bfsSynth(stage, seed);
      const solved = bfsShortestTime(syn, true);
      assert.equal(solved.solvable, true, `Stage ${stage} seed ${seed} must be solvable`);
      assert.ok(solved.time >= 0.4 && solved.time <= 12.6, `Stage ${stage} seed ${seed} time=${solved.time}s out of bounds`);
    }
  }
});

test('Stage 3 Equalize (6>4>2 -> 4=4=4) wins via pure sum-conserving ⇄ transfers with 0 cube-gun shots', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const eq = bfsSynth(3, seed);
    const solved = bfsShortestTime(eq, true);
    assert.equal(solved.shots, 0, 'Equalize optimal path destroys 0 cubes and fires 0 subtraction shots');
    assert.ok(solved.impulses >= 1 && solved.impulses <= 2);
    assert.ok(eq.bruteTime - eq.structTime >= 3.0, `Equalize impulse saves >= 3.0s (got ${eq.bruteTime}s vs ${eq.structTime}s)`);
  }
});

test('Stage 4 Round-Up (9+1-10) & Stage 5 Multiplicative Grow (×2, ×3) strictly beat downward/additive brute paths', () => {
  for (let seed = 1; seed <= 10; seed++) {
    const ru = bfsSynth(4, seed);
    assert.ok(ru.bruteTime - ru.structTime >= 7.0, `Round-up +1/-10 saves >= 7.0s over pure subtraction (got ${ru.savedSec}s)`);
    assert.ok(ru.path.some(a => a.startsWith('+')), 'Round-up optimal path steps UP with +1/+2 first');

    const gw = bfsSynth(5, seed);
    assert.ok(gw.bruteTime - gw.structTime >= 5.0, `Multiplicative grow saves >= 5.0s over addition (got ${gw.savedSec}s)`);
    assert.ok(gw.path.some(a => a.startsWith('×')), 'Grow optimal path uses × strip cloning');
  }
});

test('Stage 6 Fold-to-1 (⟳ + ÷ -> 1) and Stage 7 Bridge-10 (⇄ -> 10+r) strictly beat brute force by >= 3.0s', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const s6 = bfsSynth(6, seed);
    assert.equal(s6.nodes[0].target, 1, 'Multiplicative rectangle folds to neutral element 1, not 0');
    assert.ok(s6.bruteTime - s6.structTime >= 6.0);
    assert.ok(s6.path[0].startsWith('⟳'));

    const s7 = bfsSynth(7, seed);
    assert.ok(s7.bruteTime - s7.structTime >= 3.0);
    assert.equal(s7.path[0], '⇄');
  }
});

test('shareable task seed round-trips deterministically (#NOID-S3-42 and #NOID-S7-42)', () => {
  const code = bfsFormatSeed(7, 42);
  assert.equal(code, '#NOID-S7-42');
  const parsed = bfsParseSeed(code);
  assert.deepEqual(parsed, { stage: 7, seed: 42 });
  assert.deepEqual(bfsSynth(parsed.stage, parsed.seed).nodes, bfsSynth(7, 42).nodes);
});
