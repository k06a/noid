import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.dirname(fileURLToPath(import.meta.url));
vm.runInThisContext(fs.readFileSync(path.join(dir, '../src/game/hsabody.js'), 'utf8'));
const { hsaMake, hsaDoorState, hsaApply, hsaTapeText } = globalThis;

test('fill10 beacon accepts additions up to 10 and blocks overflow with boundary door (code 1)', () => {
  const h = hsaMake(7, { goal: 'fill10', target: 10 });
  assert.equal(hsaDoorState(h, { op: '+', n: 4 }).code, 1);
  assert.equal(hsaDoorState(h, { op: '+', n: 2 }).code, 0);

  const r1 = hsaApply(h, { op: '+', n: 2 });
  assert.equal(r1.ok, true);
  assert.equal(r1.done, false);
  assert.equal(h.v, 9);
  assert.equal(h.ghost.from, 7);
  assert.equal(h.ghost.to, 9);

  const r2 = hsaApply(h, { op: '+', n: 1 });
  assert.equal(r2.ok, true);
  assert.equal(r2.done, true);
  assert.equal(hsaTapeText(h), '7 + 2 + 1 = 10');
});

test('number track [0..10] supports overshoot and step-back (0 + 4 + 4 - 1 = 7) while guarding [0, 10]', () => {
  const h = hsaMake(0, { goal: 'track', target: 7, trackMax: 10 });
  assert.equal(hsaDoorState(h, { op: '-', n: 1 }).code, 1); // < 0 blocked
  assert.equal(hsaApply(h, { op: '+', n: 4 }).ok, true);
  assert.equal(hsaApply(h, { op: '+', n: 4 }).ok, true);
  assert.equal(hsaDoorState(h, { op: '+', n: 4 }).code, 1); // 8 + 4 > 10 blocked
  const fin = hsaApply(h, { op: '-', n: 1 });
  assert.equal(fin.done, true);
  assert.equal(h.v, 7);
  assert.equal(hsaTapeText(h), '0 + 4 + 4 - 1 = 7');
});

test('multiplicative grow clones strips upward to target contour (3 -> ×2 -> 6 -> ×2 -> 12) and blocks overflow', () => {
  const h = hsaMake(3, { goal: 'grow', target: 12, targetRows: 4, targetCols: 3 });
  const r1 = hsaApply(h, { op: '×', n: 2 });
  assert.equal(r1.ok, true);
  assert.equal(h.v, 6);
  assert.equal(h.rows, 2);
  assert.equal(h.cols, 3);
  assert.equal(hsaDoorState(h, { op: '×', n: 3 }).code, 1); // 18 > 12 blocked
  const r2 = hsaApply(h, { op: '×', n: 2 });
  assert.equal(r2.done, true);
  assert.equal(h.v, 12);
  assert.equal(h.rows, 4);
});

test('fold1 composite rectangle folds down to multiplicative identity 1 and blocks dropping to 0', () => {
  const h = hsaMake(12, { goal: 'fold1', target: 1, form: 'rect', rows: 2, cols: 6 });
  assert.equal(hsaApply(h, { op: '÷', n: 6 }).ok, true);
  assert.equal(h.v, 2);
  assert.equal(hsaDoorState(h, { op: '-', n: 2 }).code, 1); // 0 < 1 blocked!
  const fin = hsaApply(h, { op: '÷', n: 2 });
  assert.equal(fin.done, true);
  assert.equal(h.v, 1);
});

test('drain0 & core distinguish boundary door (code 1) from indivisible remainder door (code 2), and tape compresses', () => {
  const h = hsaMake(7, { goal: 'drain0' });
  assert.equal(hsaDoorState(h, { op: '-', n: 8 }).code, 1);
  assert.equal(hsaDoorState(h, { op: '÷', n: 3 }).code, 2);

  const c = hsaMake(13, { goal: 'core', target: 7 });
  assert.equal(hsaDoorState(c, { op: '-', n: 8 }).code, 1);
  hsaApply(c, { op: '-', n: 4 });
  assert.equal(hsaApply(c, { op: '-', n: 2 }).done, true);

  const r = hsaMake(12, { goal: 'drain0', form: 'rect', rows: 3, cols: 4 });
  hsaApply(r, { op: '-', n: 4 });
  hsaApply(r, { op: '-', n: 4 });
  hsaApply(r, { op: '-', n: 4 });
  assert.equal(hsaTapeText(r, true), '12 - 4×3 = 0');
});
