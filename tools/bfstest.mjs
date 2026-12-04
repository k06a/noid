import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

vm.runInThisContext(fs.readFileSync(new URL('../src/game/bfsimpulse.js', import.meta.url), 'utf8'));
const { bfsFormatSeed, bfsParseSeed, bfsShortestTime, bfsSynth } = globalThis;

test('zero-softlock invariant across 120 seeded tasks spanning all 6 Grade 1-3 stages', () => {
  for (let stage = 1; stage <= 6; stage++) {
    for (let seed = 1; seed <= 20; seed++) {
      const syn = bfsSynth(stage, seed);
      const solved = bfsShortestTime(syn, true);
      assert.equal(solved.solvable, true, `Stage ${stage} seed ${seed} must be solvable`);
      assert.ok(solved.shots >= 1 && solved.shots <= 6, `Stage ${stage} seed ${seed} parShots=${solved.shots} out of bounds`);
    }
  }
});

test('structural Bridge-10 impulse (0.4s) strictly beats brute-force 1.8s cannon spam by >= 3.0s', () => {
  for (let seed = 1; seed <= 15; seed++) {
    const s3 = bfsSynth(3, seed);
    assert.ok(s3.structTime <= 4.1, `Bridge-10 structural time (${s3.structTime}s) should be ~4.0s (0.4s + 2*1.8s)`);
    assert.ok(s3.bruteTime - s3.structTime >= 3.0, `Expected >= 3.0s savings on seed ${seed}, got brute=${s3.bruteTime}s vs struct=${s3.structTime}s`);
    assert.equal(s3.path[0], '⇄', 'Optimal path begins with 0.4s Bridge-10 impulse');
  }
});

test('Grade 3 composite rectangle repack (3x4 -> 2x6) unlocks row divisor and beats brute chipping', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const s6 = bfsSynth(6, seed);
    assert.ok(s6.bruteTime - s6.structTime >= 3.0, `Rect stage seed ${seed}: brute=${s6.bruteTime}s vs struct=${s6.structTime}s`);
    assert.ok(s6.path[0].startsWith('⟳'), `Expected optimal path to start with ⟳ repack, got ${s6.path[0]}`);
  }
});

test('shareable task seed round-trips deterministically (#NOID-S3-42)', () => {
  const code = bfsFormatSeed(3, 42);
  assert.equal(code, '#NOID-S3-42');
  const parsed = bfsParseSeed(code);
  assert.deepEqual(parsed, { stage: 3, seed: 42 });
  const a = bfsSynth(parsed.stage, parsed.seed);
  const b = bfsSynth(3, 42);
  assert.deepEqual(a.nodes, b.nodes);
  assert.deepEqual(a.path, b.path);
});
