import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

vm.runInThisContext(fs.readFileSync(new URL('../src/game/ddcloud.js', import.meta.url), 'utf8'));
const { ddDefault, ddInit, ddRecordTask, ddStepSession, ddNextFocus } = globalThis;

test('Tilt balancer detects I > We (impulsive spammer) and schedules structural stage (bridge10 / core / rect)', () => {
  const st = ddDefault('cadet');
  st.I = 4.2;
  st.We = 2.0; // I - We = +2.2 > 0.8
  const focus = ddNextFocus(st, 1000);
  assert.equal(focus.reason, 'balance-We');
  assert.equal(focus.stage, 3, 'Low We impulsive player gets Bridge-10 structural stage');
});

test('Tilt balancer detects We > I (cautious thinker) and schedules brisk fluency stage', () => {
  const st = ddDefault('cadet');
  st.I = 1.6;
  st.We = 3.1; // We - I = +1.5 > 0.8
  const focus = ddNextFocus(st, 1000);
  assert.equal(focus.reason, 'balance-I');
  assert.equal(focus.stage, 1, 'Low I cautious player gets brisk Fill-10 confidence stage');
});

test('Ebb tide softens speed and fire rate during hesitation without docking permanent (I, We)', () => {
  const st = ddDefault('cadet');
  st.I = 3.2;
  st.We = 3.2;
  ddStepSession(st, 10.0, true); // 10s hesitation on active task
  assert.ok(st.tide < -0.25, `Expected ebb tide < -0.25, got ${st.tide}`);
  assert.equal(st.I, 3.2, 'Permanent I coordinate is untouched by hesitation');
  assert.equal(st.We, 3.2, 'Permanent We coordinate is untouched by hesitation');
  const focus = ddNextFocus(st, 1000);
  assert.ok(focus.speedMul <= 0.72);
  assert.ok(focus.fireMul <= 0.55);
});

test('3 par tasks ignite non-punitive Red/Gold Overdrive, and veteran profiles default to classic Arcade role', () => {
  const st = ddDefault('cadet');
  for (let i = 0; i < 2; i++) {
    const r = ddRecordTask(st, { shots: 2, par: 2, bad: 0, usedImpulse: true, solveSec: 3.5, topic: 'bridge10', nowMs: 5000 });
    assert.equal(r.isPar, true);
    assert.equal(r.overdriveTriggered, false);
  }
  const r3 = ddRecordTask(st, { shots: 2, par: 2, bad: 0, usedImpulse: true, solveSec: 3.2, topic: 'bridge10', nowMs: 9000 });
  assert.equal(r3.overdriveTriggered, true);
  assert.equal(st.overT, 6.0);

  const vet = ddInit({ cleared: 4, zeroed: 60 });
  assert.equal(vet.role, 'arcade', 'Habits fade, comfort stays: veteran save defaults to classic arcade');
});
