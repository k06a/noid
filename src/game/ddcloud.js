// ---------- 2D Diagonal Dynamics (I, We, tide) cloud, Role Projection & Non-Punitive Overdrive ----------
// Implements Anton Bukov's Diagonal Dynamics (DD) + Product-Mind Fit (PMF) Role Projection:
//   - I-axis  (0..12): survival -> strength (Red) -> achievement (Orange) -> clarity (Yellow) [fluency & speed]
//   - We-axis (0..12): tribe -> order (Blue) -> warmth (Green) -> wholeness (Turquoise) [canonical structure & par]
//   - tide   (-1..+1): live session breathing cloud (hesitation/damage -> warm ebb cushion without docking I/We)
//   - Tilt protection: |I - We| > 0.8 schedules the lagging axis next so neither brute-spam nor rule-freeze wins
//   - Role projection: 'arcade' preserves 100% classic NOID for veterans; 'cadet' wakes up space hazards gradually

const DD_MAX = 12;
const DD_SRS_DAYS = [1, 3, 7, 21, 60];

let ddState = null;

function ddDefault(role = 'cadet') {
  return {
    role,                 // 'cadet' | 'arcade'
    I: 1.4,               // Agency / Fluency coordinate
    We: 1.4,              // Structure / Order-Warmth coordinate
    tide: 0,              // Live session tide [-1..+1] (transient, never punished permanently)
    idleT: 0,             // Seconds since last deliberate action on an active math target
    overPips: 0,          // 0..3 pips toward Red/Gold Overdrive
    overT: 0,             // Remaining seconds of active Overdrive (6.0s)
    stars: 0,             // Non-punitive par mastery stars earned this session
    impulsesUsed: 0,      // Structural impulses triggered recently
    srs: {                // Spaced-repetition Rescue Capsule boxes per topic
      fill10: { box: 0, dueAt: 0 },
      track: { box: 0, dueAt: 0 },
      equalize: { box: 0, dueAt: 0 },
      roundup: { box: 0, dueAt: 0 },
      grow: { box: 0, dueAt: 0 },
      fold1: { box: 0, dueAt: 0 },
      bridge10: { box: 0, dueAt: 0 },
      core: { box: 0, dueAt: 0 },
      rect: { box: 0, dueAt: 0 },
    },
  };
}

function ddInit(metaObj, forcedRole) {
  const isVeteran = metaObj && (metaObj.cleared > 0 || (metaObj.zeroed | 0) > 25);
  const role = forcedRole || (metaObj && metaObj.dd && metaObj.dd.role) || (isVeteran ? 'arcade' : 'cadet');
  const saved = metaObj && metaObj.dd;
  ddState = ddDefault(role);
  if (saved && typeof saved === 'object') {
    ddState.I = Math.max(0, Math.min(DD_MAX, +saved.I || 1.4));
    ddState.We = Math.max(0, Math.min(DD_MAX, +saved.We || 1.4));
    ddState.stars = saved.stars | 0;
    if (saved.srs && typeof saved.srs === 'object') {
      for (const k of Object.keys(ddState.srs)) {
        if (saved.srs[k]) ddState.srs[k] = { box: saved.srs[k].box | 0, dueAt: +saved.srs[k].dueAt || 0 };
      }
    }
  }
  return ddState;
}

function ddZoneName(st = ddState) {
  if (!st) return 'Cadet';
  const diag = (st.I + st.We) / 2;
  const tilt = st.I - st.We;
  if (tilt > 0.8) return 'I>We · Need Structure';
  if (tilt < -0.8) return 'We>I · Build Fluency';
  if (diag < 2.5) return 'Beige-Purple · Safe Orbit';
  if (diag < 5.0) return 'Red-Blue · Action & Form';
  if (diag < 8.2) return 'Orange-Green · Flow & Care';
  return 'Yellow · Systemic Clarity';
}

// Updates (I, We, tide, Overdrive) when a math task finishes
// outcome: { shots, par, bad, usedImpulse, solveSec, topic, nowMs }
function ddRecordTask(st, outcome) {
  const shots = Math.max(1, outcome.shots | 0);
  const par = Math.max(1, outcome.par | 0);
  const bad = outcome.bad | 0;
  const solveSec = outcome.solveSec ?? 4.0;
  const usedImpulse = !!outcome.usedImpulse;

  // Fluency signal -> I-axis (fast, clean execution without door-banging)
  const acc = shots / (shots + bad);
  const brisk = solveSec <= par * 2.6 ? 1 : solveSec <= par * 4.2 ? 0.55 : 0.2;
  const iSignal = acc * (0.55 + 0.45 * brisk);
  const dI = iSignal >= 0.62 ? 0.24 * (iSignal - 0.62) / 0.38 : -0.10 * (0.62 - iSignal) / 0.62;

  // Structural elegance signal -> We-axis (par economy + structural impulses)
  const econ = Math.min(1, par / shots);
  const weSignal = Math.min(1, econ * 0.82 + (usedImpulse ? 0.28 : 0) - (shots >= par + 3 ? 0.25 : 0));
  const dWe = weSignal >= 0.65 ? 0.28 * (weSignal - 0.65) / 0.35 : -0.11 * (0.65 - weSignal) / 0.65;

  st.I = +Math.max(0.4, Math.min(DD_MAX, st.I + dI)).toFixed(3);
  st.We = +Math.max(0.4, Math.min(DD_MAX, st.We + dWe)).toFixed(3);
  st.idleT = 0;

  const isPar = shots <= par && bad === 0;
  let overdriveTriggered = false;
  if (isPar) {
    st.stars++;
    st.tide = +Math.max(-1, Math.min(1, st.tide + 0.22)).toFixed(3);
    if (st.overT <= 0) {
      st.overPips++;
      if (st.overPips >= 3) {
        st.overPips = 0;
        st.overT = 6.0;
        overdriveTriggered = true;
      }
    }
  } else if (bad > 0 || solveSec > par * 4.5) {
    // Ebb tide softens pace without punishing permanent I/We harshly
    st.tide = +Math.max(-1, Math.min(1, st.tide - 0.24)).toFixed(3);
  }

  // SRS Rescue Capsule update
  const tp = outcome.topic;
  if (tp && st.srs[tp]) {
    const nowMs = outcome.nowMs ?? Date.now();
    const rec = st.srs[tp];
    rec.box = isPar ? Math.min(DD_SRS_DAYS.length - 1, rec.box + 1) : Math.max(0, rec.box - 1);
    rec.dueAt = nowMs + DD_SRS_DAYS[rec.box] * 86400_000;
  }

  return { isPar, overdriveTriggered, I: st.I, We: st.We, tide: st.tide };
}

function ddStepSession(st, dt, hasActiveNums = false) {
  if (!st) return;
  if (st.overT > 0) st.overT = Math.max(0, st.overT - dt);
  if (hasActiveNums) {
    const prevIdle = st.idleT;
    st.idleT += dt;
    if (st.idleT > 5.5) {
      // Gentle ebb tide when child pauses to count or think -> slows field pressure automatically
      st.tide = Math.max(-1, st.tide - dt * 0.08);
    }
    // Progressive Rescue step-down at 8s, 16s, 24s of hesitation until solved
    if (
      typeof bfsRescueStepDown === 'function' &&
      ((prevIdle < 8 && st.idleT >= 8) ||
        (prevIdle < 16 && st.idleT >= 16) ||
        (prevIdle < 24 && st.idleT >= 24))
    ) {
      bfsRescueStepDown();
    }
  } else {
    st.idleT = 0;
    st.tide += (0 - st.tide) * Math.min(1, dt * 0.15);
  }
}

function ddOnHurt(st) {
  if (!st) return;
  st.tide = +Math.max(-1, st.tide - 0.32).toFixed(3);
}

function ddOnImpulse(kind) {
  if (!ddState) return;
  ddState.impulsesUsed++;
  ddState.idleT = 0;
  ddState.We = +Math.min(DD_MAX, ddState.We + 0.08).toFixed(3);
}

// Selects the next pedagogical stage (1..6) and pace multipliers from (I, We, tide) + SRS capsules
function ddNextFocus(st = ddState, nowMs = Date.now()) {
  if (!st) return { stage: 1, reason: 'default', speedMul: 0.75, fireMul: 0.5, softFloor: true };

  // 1. Check SRS Rescue Capsule due items first
  for (const [topic, rec] of Object.entries(st.srs)) {
    if (rec.dueAt > 0 && nowMs >= rec.dueAt) {
      const map = { fill10: 1, track: 2, equalize: 3, roundup: 4, grow: 5, fold1: 6, bridge10: 7, core: 4, rect: 6 };
      return {
        stage: map[topic] || 3,
        reason: 'srs-capsule',
        topic,
        speedMul: st.tide < -0.2 ? 0.72 : 0.9,
        fireMul: st.I < 2.2 ? 0 : st.tide < -0.2 ? 0.55 : 0.85,
        softFloor: st.I < 3.0,
      };
    }
  }

  const tilt = st.I - st.We;
  const effDiag = Math.max(1, (st.I + st.We) / 2 + st.tide * 0.6);
  let stage = 1, reason = 'diagonal';

  if (tilt > 0.8) {
    // I > We: high speed/spam, low structure -> give structural stage where 0.4s impulse / round-up beats brute spam
    stage = st.We < 2.4 ? 3 : st.We < 3.8 ? 7 : st.We < 5.2 ? 4 : st.We < 7.5 ? 6 : 9;
    reason = 'balance-We';
  } else if (tilt < -0.8) {
    // We > I: understands structure, hesitant speed -> give brisk upward fluency stage
    stage = st.I < 2.3 ? 1 : st.I < 4.0 ? 2 : st.I < 7.0 ? 5 : 10;
    reason = 'balance-I';
  } else {
    stage =
      effDiag < 1.8 ? 1 :
      effDiag < 2.6 ? 2 :
      effDiag < 3.5 ? 7 :
      effDiag < 4.5 ? 3 :
      effDiag < 5.6 ? 4 :
      effDiag < 6.6 ? 5 :
      effDiag < 7.6 ? 6 :
      effDiag < 8.6 ? 8 :
      effDiag < 9.6 ? 9 :
      effDiag < 10.6 ? 10 : 11;
    reason = 'diagonal';
  }

  return {
    stage,
    reason,
    speedMul: +(st.tide < -0.25 ? 0.7 : st.tide > 0.35 ? 1.05 : 0.86).toFixed(2),
    fireMul: +(st.I < 2.2 ? 0 : st.tide < -0.25 ? 0.5 : 0.82).toFixed(2),
    softFloor: st.I < 3.0 && st.role === 'cadet',
  };
}

// ---- Runtime hooks for NOID Cadet vs Classic Arcade ----
const ddIsCadet = () => !!ddState && ddState.role === 'cadet';
const ddSoftFloor = () => ddIsCadet() && ddState.I < 3.0;
const ddAllowNumFire = () => !ddIsCadet() || ddState.I >= 2.2;
const ddNonPunitivePay = () => ddIsCadet();

function ddSyncMeta() {
  if (typeof meta !== 'undefined' && ddState) {
    meta.dd = { role: ddState.role, I: ddState.I, We: ddState.We, stars: ddState.stars, srs: ddState.srs };
    if (typeof saveMeta === 'function') saveMeta();
  }
}

// Renders compact 2D (I, We) + Overdrive pips in the HUD top-left under score (zero text clutter)
function drawDdHud() {
  if (!ddState || !ddIsCadet() || typeof g === 'undefined') return;
  const x0 = 3, y0 = 14;
  // I (coral/orange) and We (teal/blue) micro-bars showing live diagonal balance
  text('I', x0, y0, K.m);
  bar(x0 + 6, y0 + 2, 18, 2, ddState.I / 8, K.m, K['2']);
  text('W', x0, y0 + 7, K.b);
  bar(x0 + 6, y0 + 9, 18, 2, ddState.We / 8, K.b, K['2']);

  // 3 Overdrive pips (or pulsing golden Overdrive bar while active)
  const ox = x0 + 28;
  if (ddState.overT > 0) {
    const col = Math.floor((typeof timeNow !== 'undefined' ? timeNow : 0) * 10) % 2 ? K['7'] : K.n;
    bar(ox, y0 + 2, 20, 4, ddState.overT / 6.0, col, K['2']);
    text('★', ox + 23, y0, K.n);
  } else {
    for (let i = 0; i < 3; i++) {
      g.fillStyle = i < ddState.overPips ? K.n : K['3'];
      g.fillRect(ox + i * 5, y0 + 2, 4, 3);
    }
  }

  // Soft plasma cushion line at lossY() during early Cadet onboarding (I < 3.0)
  if (ddSoftFloor() && typeof lossY === 'function') {
    const ly = lossY() + 1;
    for (let x = 2; x < W - 2; x += 6) {
      g.fillStyle = K['9'];
      g.fillRect(x, ly, 3, 1);
    }
  }
}

if (typeof globalThis !== 'undefined') {
  Object.assign(globalThis, {
    DD_MAX, DD_SRS_DAYS,
    ddDefault, ddInit, ddZoneName, ddRecordTask, ddStepSession,
    ddOnHurt, ddOnImpulse, ddNextFocus,
    ddIsCadet, ddSoftFloor, ddAllowNumFire, ddNonPunitivePay,
    ddSyncMeta, drawDdHud,
    getDdState: () => ddState,
    setDdRole: r => { if (!ddState) ddState = ddDefault(r); else ddState.role = r; ddSyncMeta(); return ddState; },
  });
}
