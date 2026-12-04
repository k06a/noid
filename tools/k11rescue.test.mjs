import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const ctx = vm.createContext({ globalThis: null });
ctx.globalThis = ctx;
vm.runInContext(fs.readFileSync(new URL('../src/game/bfsimpulse.js', import.meta.url), 'utf8'), ctx);
vm.runInContext(fs.readFileSync(new URL('../src/game/ddcloud.js', import.meta.url), 'utf8'), ctx);

test('NOID dev Stages 1..11 synthesize with 0% softlocks across seeds', () => {
  for (let stage = 1; stage <= 11; stage++) {
    for (const seed of [7, 42, 99]) {
      const syn = ctx.bfsSynth(stage, seed);
      assert.equal(syn.stage, stage);
      assert.ok(Number.isFinite(syn.structTime) && syn.structTime > 0, `Stage ${stage} seed ${seed} must be solvable`);
      assert.ok(syn.structTime <= syn.bruteTime + 1e-4, `Stage ${stage} structure must not be slower than brute force`);
    }
  }
});

test('Gradual Rescue step-down (Rung 1 -> 2 -> 3) lowers target distance and carrier speed monotonically', () => {
  const syn = ctx.bfsSynth(10, 42); // Power/log fold (e.g. 32 -> 1)
  const r1 = ctx.bfsStepDownSpecNodes(syn.nodes, 1);
  const r2 = ctx.bfsStepDownSpecNodes(syn.nodes, 2);
  const r3 = ctx.bfsStepDownSpecNodes(syn.nodes, 3);

  assert.equal(r1[0].speedMul, 0.55);
  assert.equal(r2[0].speedMul, 0.3);
  assert.equal(r3[0].speedMul, 0.05);
  assert.ok(r2[0].v <= r1[0].v);
  assert.equal(r3[0].v, 2);
});

test('2D Diagonal Dynamics scales focus from Stage 1 up to Stage 11', () => {
  const st = ctx.ddDefault('cadet');
  st.I = 11.2;
  st.We = 11.0;
  const focus = ctx.ddNextFocus(st);
  assert.equal(focus.stage, 11);
});
