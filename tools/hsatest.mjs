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

test('drain0 distinguishes boundary door (code 1) from indivisible remainder door (code 2)', () => {
  const h = hsaMake(7, { goal: 'drain0' });
  const belowZero = hsaDoorState(h, { op: '-', n: 8 });
  assert.equal(belowZero.code, 1);
  assert.equal(belowZero.reason, 'boundary');

  const inexactDiv = hsaDoorState(h, { op: '÷', n: 3 });
  assert.equal(inexactDiv.code, 2);
  assert.equal(inexactDiv.reason, 'remainder');

  const blocked = hsaApply(h, { op: '-', n: 8 });
  assert.equal(blocked.ok, false);
  assert.equal(h.v, 7);
  assert.equal(h.steps.length, 0);
});

test('core target (13 -> 7) strips outer excess and protects inner crystal from over-subtraction', () => {
  const h = hsaMake(13, { goal: 'core', target: 7 });
  assert.equal(hsaDoorState(h, { op: '-', n: 8 }).code, 1);
  const s1 = hsaApply(h, { op: '-', n: 4 });
  assert.equal(s1.ok, true);
  assert.equal(h.v, 9);
  const s2 = hsaApply(h, { op: '-', n: 2 });
  assert.equal(s2.done, true);
  assert.equal(h.v, 7);
});

test('live notation tape compresses repeated equal additions/subtractions into multiplication', () => {
  const h = hsaMake(12, { goal: 'drain0', form: 'rect', rows: 3, cols: 4 });
  hsaApply(h, { op: '-', n: 4 });
  hsaApply(h, { op: '-', n: 4 });
  hsaApply(h, { op: '-', n: 4 });
  assert.equal(h.v, 0);
  assert.equal(hsaTapeText(h, false), '12 - 4 - 4 - 4 = 0');
  assert.equal(hsaTapeText(h, true), '12 - 4×3 = 0');
});
