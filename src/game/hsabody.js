// ---------- HSA mathematical bodies, 3 goal archetypes, target lock keyhole & 2 door locks ----------
// Built on Product-Mind Fit (History -> State -> Actions, own/other axis, 9-cell gap elimination):
//   State   : visual body of cubes (2x5 ten-frame, golden 10-bars, rows*cols rectangle, or core+shell)
//   History : 1.2s fading ghost sockets on the body for the player's own moves + compact LTR step tape
//   Actions : magnetic target lock above the ship projects exact door states onto the right-hand cross:
//               0 = open, 1 = boundary wall (future negatives/ceiling), 2 = indivisible remainder (future fractions)

let hsaLocked = null;   // the single math enemy currently in the ship's target-lock keyhole

function hsaFactors(v) {
  const a = Math.abs(v), out = [];
  for (let r = 2; r <= 6; r++) if (a % r === 0 && a / r >= 2 && a / r <= 10) out.push([r, a / r]);
  return out;
}

function hsaMake(v, opts = {}) {
  const goal = opts.goal || 'drain0';
  const target = goal === 'fill10' ? (opts.target || 10) : goal === 'core' ? (opts.target ?? 7) : 0;
  const pairs = opts.form === 'rect' ? hsaFactors(v) : [];
  const [rows, cols] = opts.rows && opts.cols ? [opts.rows, opts.cols] : pairs.length ? pairs[0] : [0, 0];
  return {
    v0: v,
    v,
    goal,                                  // 'fill10' | 'drain0' | 'core'
    target,                                // 10 (or 20), 0, or inner crystal (e.g. 7)
    form: rows && cols ? 'rect' : (opts.form || 'tenframe'),
    rows,
    cols,
    unpacked: !!opts.unpacked,             // true when 1 ten-bar was unpacked into 10 unit pips
    steps: [],                             // [{ op, n, from, to, own }]
    ghost: null,                           // { from, to, op, n, own, t, dur }
    wallFlash: 0,                          // flashes when player taps a locked door
    wallKind: 0,                           // 1 = boundary, 2 = remainder
  };
}

// Evaluates whether gun q = { op, n } can act on HSA body h right now, or which physical door blocks it.
// Returns { code: 0, next } | { code: 1, reason: 'boundary' } | { code: 2, reason: 'remainder' }
function hsaDoorState(h, q, mod = 0, dn = 1) {
  if (!h || !q) return { code: 0, next: null };
  if (mod > 0 || dn > 1) {
    if (q.op === '÷' && (!h.v || h.v % q.n !== 0)) return { code: 2, reason: 'remainder' };
    return { code: 0, next: mod > 0 ? ((q.op === '÷' ? h.v / q.n : q.op === '×' ? h.v * q.n : q.op === '+' ? h.v + q.n : h.v - q.n) % mod + mod) % mod : null };
  }
  const v = h.v, n = q.n;
  if (q.op === '×' && n < 0) {
    if (h.goal === 'fill10' || h.goal === 'core') return { code: 1, reason: 'boundary' };
    return { code: 0, next: -v };
  }
  if (q.op === '÷') {
    if (v === 0 || v % n !== 0) return { code: 2, reason: 'remainder' };
    const nx = v / n;
    if (h.goal === 'core' && nx < h.target) return { code: 1, reason: 'boundary' };
    if (h.goal === 'fill10' && nx < 1) return { code: 1, reason: 'boundary' };
    return { code: 0, next: nx };
  }
  if (q.op === '×') {
    const nx = v * n;
    if (Math.abs(nx) > 999) return { code: 1, reason: 'boundary' };
    if (h.goal === 'fill10' && nx > h.target) return { code: 1, reason: 'boundary' };
    if (h.goal === 'core' && nx > h.target + 30) return { code: 1, reason: 'boundary' };
    return { code: 0, next: nx };
  }
  const nx = q.op === '+' ? v + n : v - n;
  if (Math.abs(nx) > 999) return { code: 1, reason: 'boundary' };
  if (h.goal === 'fill10') {
    if (nx < 0 || nx > h.target) return { code: 1, reason: 'boundary' };
    return { code: 0, next: nx };
  }
  if (h.goal === 'core') {
    if (nx < h.target || nx > h.target + 30) return { code: 1, reason: 'boundary' };
    return { code: 0, next: nx };
  }
  // 'drain0': never jump across zero while negative door is locked
  if (nx !== 0 && v !== 0 && (nx > 0) !== (v > 0)) return { code: 1, reason: 'boundary' };
  if (v === 0 && nx < 0) return { code: 1, reason: 'boundary' };
  return { code: 0, next: nx };
}

// Applies gun q to HSA body h, recording own/other History and updating canonical shape.
function hsaApply(h, q, own = true) {
  const st = hsaDoorState(h, q);
  if (st.code !== 0) {
    h.wallFlash = 0.4;
    h.wallKind = st.code;
    return { ok: false, door: st.code, reason: st.reason, next: null, done: false };
  }
  const from = h.v, to = st.next;
  h.v = to;
  h.steps.push({ op: q.op, n: q.n, from, to, own: !!own });
  if (h.steps.length > 6) h.steps.shift();
  h.ghost = { from, to, op: q.op, n: q.n, own: !!own, t: 1.2, dur: 1.2 };
  if (h.form === 'rect') {
    if (to === 0) { h.rows = 0; h.cols = 0; }
    else if (q.op === '÷' && h.rows === q.n) { h.rows = 1; }
    else if (q.op === '÷' && h.cols === q.n) { h.cols = 1; }
    else if (h.cols > 0 && to % h.cols === 0) { h.rows = Math.abs(to) / h.cols; }
    else {
      const pf = hsaFactors(to);
      if (pf.length) { h.rows = pf[0][0]; h.cols = pf[0][1]; }
      else { h.form = 'tenframe'; h.rows = 0; h.cols = 0; }
    }
  }
  if (h.unpacked && to <= 10) h.unpacked = false;
  return { ok: true, door: 0, from, next: to, done: to === h.target };
}

// Formats the live LTR notation tape; compresses >=2 repeated identical +n / -n steps into multiplication!
function hsaTapeText(h, compressReady = false) {
  if (!h || !h.steps.length) return '';
  const ownSteps = h.steps.filter(s => s.own);
  if (!ownSteps.length) return '';
  const s0 = ownSteps[0].from;
  // Check if all steps are identical +n or -n for visual compression (e.g. 12 - 4 - 4 - 4 -> 12 - 4×3 = 0)
  if (compressReady && ownSteps.length >= 2) {
    const first = ownSteps[0];
    if ((first.op === '+' || first.op === '-') && ownSteps.every(s => s.op === first.op && s.n === first.n)) {
      return `${s0} ${first.op} ${first.n}×${ownSteps.length} = ${h.v}`;
    }
  }
  const tail = ownSteps.slice(-3);
  const startV = tail[0].from;
  const expr = tail.map(s => `${s.op === '×' && s.n < 0 ? '× -1' : s.op + ' ' + s.n}`).join(' ');
  return `${startV} ${expr} = ${h.v}`;
}

function hsaStep(e, dt) {
  const h = e && e.hsa;
  if (!h) return;
  if (h.ghost) {
    h.ghost.t -= dt;
    if (h.ghost.t <= 0) h.ghost = null;
  }
  if (h.wallFlash > 0) h.wallFlash = Math.max(0, h.wallFlash - dt);
}

// ---- Runtime integration on the 2D field (guarded so pure Node unit tests import this file directly) ----
function hsaAttachFoe(e, opts) {
  if (!e) return e;
  e.hsa = hsaMake(e.v, opts);
  return e;
}

function hsaPickLock() {
  if (typeof foes === 'undefined' || typeof P === 'undefined') return (hsaLocked = null);
  let best = null, bestScore = 1e9;
  const py = typeof padY === 'function' ? padY() : P.y;
  for (const e of foes) {
    if (!e.num || e.dead || e.ey > 24 || (e.hull && !e.hull.open)) continue;
    const dx = Math.abs(e.x - P.x), dy = Math.max(8, py - e.y);
    if (e.y > py - 4) continue;
    // Horizontal alignment dominates so steering the ship cleanly slices across targets in the sky
    const sc = dx * 3.1 + dy * 0.35 - (e === hsaLocked ? 9 : 0);
    if (sc < bestScore) { bestScore = sc; best = e; }
  }
  hsaLocked = best;
  return best;
}

// Draws a single 2x5 ten-frame at top-left (x0, y0) with total capacity cap (up to 10), filled count, ghost count
function drawTenFrameBox(x0, y0, filled, ghostTo, ghostFrom, mode, pulse, wallFlash) {
  const cw = 3, gap = 1, step = cw + gap, fw = 5 * step + 3, fh = 2 * step + 3;
  const borderCol = wallFlash > 0 ? K.i : mode === 'fill10' ? K.a : mode === 'core' ? K.v : K['4'];
  g.fillStyle = K['0']; g.fillRect(x0, y0, fw, fh);
  g.fillStyle = borderCol;
  g.fillRect(x0 + 1, y0, fw - 2, 1); g.fillRect(x0 + 1, y0 + fh - 1, fw - 2, 1);
  g.fillRect(x0, y0 + 1, 1, fh - 2); g.fillRect(x0 + fw - 1, y0 + 1, 1, fh - 2);
  for (let i = 0; i < 10; i++) {
    const col = i % 5, row = (i / 5) | 0;
    const px0 = x0 + 2 + col * step, py0 = y0 + 2 + row * step;
    if (i < filled) {
      const addedGhost = ghostFrom !== null && i >= ghostFrom && i < ghostTo;
      g.fillStyle = addedGhost ? K['7'] : mode === 'fill10' ? (pulse > 0.5 ? K.b : K.r) : mode === 'core' ? K.b : K.n;
      g.fillRect(px0, py0, cw, cw);
      if (addedGhost) glow(px0 + 1, py0 + 1, 3, K.b, 0.65);
    } else if (ghostFrom !== null && i < ghostFrom && i >= ghostTo) {
      // History ghost: hollow outline of a cube our own shot just removed
      g.fillStyle = K['6'];
      g.fillRect(px0, py0, cw, 1); g.fillRect(px0, py0 + cw - 1, cw, 1);
      g.fillRect(px0, py0, 1, cw); g.fillRect(px0 + cw - 1, py0, 1, cw);
    } else if (mode === 'fill10') {
      // Empty beacon socket inviting '+' cubes
      g.fillStyle = pulse > 0.55 ? K['9'] : K['8'];
      g.fillRect(px0, py0, cw, 1); g.fillRect(px0, py0 + cw - 1, cw, 1);
      g.fillRect(px0, py0, 1, cw); g.fillRect(px0 + cw - 1, py0, 1, cw);
    } else {
      g.fillStyle = K['2'];
      g.fillRect(px0 + 1, py0 + 1, 1, 1);
    }
  }
  return { w: fw, h: fh };
}

// Draws a golden 10-bar ingot (compact 5px x 11px vertical bar with 5+5 tick marks)
function drawTenIngot(x0, y0, ghosted) {
  const w = 5, h = 11;
  if (ghosted) {
    g.fillStyle = K['6'];
    g.fillRect(x0, y0, w, 1); g.fillRect(x0, y0 + h - 1, w, 1);
    g.fillRect(x0, y0, 1, h); g.fillRect(x0 + w - 1, y0, 1, h);
    return w;
  }
  g.fillStyle = K.l; g.fillRect(x0, y0, w, h);
  g.fillStyle = K.n; g.fillRect(x0 + 1, y0 + 1, w - 2, h - 2);
  g.fillStyle = K.o; g.fillRect(x0 + 1, y0 + 1, w - 2, 2);
  g.fillStyle = K.k; g.fillRect(x0 + 1, y0 + 5, w - 2, 1); // 5+5 waist
  glow(x0 + 2, y0 + 5, 4, K.n, 0.3);
  return w;
}

function drawHsaBody(e) {
  if (!e || e.mod || e.rings || e.iq || e.eq || e.dn) return;
  if (!e.hsa) hsaAttachFoe(e);
  const h = e.hsa, av = Math.abs(e.v);
  if (av > 60 && h.goal === 'drain0') return;
  const cx = Math.round(e.x), topY = Math.round(e.y - e.hh - 15);
  const pulse = 0.5 + 0.5 * Math.sin((typeof timeNow !== 'undefined' ? timeNow : 0) * 5);
  const gh = h.ghost && h.ghost.own ? h.ghost : null;

  if (h.form === 'rect' && h.rows >= 1 && h.cols >= 1 && av <= 48) {
    const cw = 3, gap = 1, step = cw + gap;
    const oldRows = gh && gh.from > av && h.cols > 0 && gh.from % h.cols === 0 ? Math.min(8, gh.from / h.cols) : h.rows;
    const rw = h.cols * step + 3, rh = oldRows * step + 3;
    const x0 = Math.round(cx - rw / 2), y0 = Math.round(e.y - e.hh - rh - 3);
    g.fillStyle = K['0']; g.fillRect(x0, y0, rw, rh);
    g.fillStyle = h.wallFlash > 0 ? K.i : K.e;
    g.fillRect(x0 + 1, y0, rw - 2, 1); g.fillRect(x0 + 1, y0 + rh - 1, rw - 2, 1);
    g.fillRect(x0, y0 + 1, 1, rh - 2); g.fillRect(x0 + rw - 1, y0 + 1, 1, rh - 2);
    for (let r = 0; r < oldRows; r++) {
      for (let c = 0; c < h.cols; c++) {
        const px0 = x0 + 2 + c * step, py0 = y0 + 2 + r * step;
        if (r < h.rows) {
          g.fillStyle = (r + c) % 2 ? K.e : K.f;
          g.fillRect(px0, py0, cw, cw);
        } else {
          g.fillStyle = K['5'];
          g.fillRect(px0, py0, cw, 1); g.fillRect(px0, py0 + cw - 1, cw, 1);
          g.fillRect(px0, py0, 1, cw); g.fillRect(px0 + cw - 1, py0, 1, cw);
        }
      }
    }
  } else if (h.goal === 'fill10') {
    const frames = Math.max(1, Math.ceil(h.target / 10));
    const fw = 23, totalW = frames * fw + (frames - 1) * 2;
    let x0 = Math.round(cx - totalW / 2);
    for (let f = 0; f < frames; f++) {
      const fv = Math.max(0, Math.min(10, av - f * 10));
      const gFrom = gh ? Math.max(0, Math.min(10, gh.from - f * 10)) : null;
      const gTo = gh ? Math.max(0, Math.min(10, gh.to - f * 10)) : null;
      drawTenFrameBox(x0, topY, fv, gTo, gFrom, 'fill10', pulse, h.wallFlash);
      x0 += fw + 2;
    }
    // Beacon emerald/teal halo on the enemy hull itself so fill-10 never looks like a red threat
    glow(cx, Math.round(e.y), e.hw + 4, K.a, 0.28 + 0.14 * pulse);
  } else if (h.goal === 'core') {
    // Protected crystal core (target) inside steel-white armor + excess outer cubes beside it
    const excess = Math.max(0, av - h.target);
    const ghostExcess = gh ? Math.max(0, gh.from - h.target) : null;
    const fw = 23, ew = Math.max(11, Math.min(5, Math.max(excess, ghostExcess || 0)) * 4 + 3);
    const totalW = fw + 3 + ew, x0 = Math.round(cx - totalW / 2);
    drawTenFrameBox(x0, topY, Math.min(10, h.target), Math.min(10, h.target), null, 'core', pulse, 0);
    // Excess shell strip to strip down to 0 excess
    const ex0 = x0 + fw + 3, rows = Math.ceil(Math.max(1, excess, ghostExcess || 0) / 5), eh = rows * 4 + 3;
    g.fillStyle = K['0']; g.fillRect(ex0, topY, ew, eh);
    g.fillStyle = h.wallFlash > 0 ? K.i : K.j;
    g.fillRect(ex0, topY, ew, 1); g.fillRect(ex0, topY + eh - 1, ew, 1);
    for (let i = 0; i < Math.max(excess, ghostExcess || 0); i++) {
      const px0 = ex0 + 2 + (i % 5) * 4, py0 = topY + 2 + ((i / 5) | 0) * 4;
      if (i < excess) { g.fillStyle = K.i; g.fillRect(px0, py0, 3, 3); }
      else { g.fillStyle = K['6']; g.fillRect(px0, py0, 3, 1); g.fillRect(px0, py0 + 2, 3, 1); }
    }
    text('►' + h.target, cx, Math.round(e.y + e.hh + 2), K.b, 1);
  } else {
    // 'drain0': golden 10-bars + 2x5 unit frame (or 2 ten-frames when unpacked!)
    let tens = h.unpacked && av >= 10 ? Math.floor((av - 10) / 10) : Math.floor(av / 10);
    const ones = av - tens * 10;
    const oldTens = gh && !h.unpacked ? Math.floor(Math.abs(gh.from) / 10) : tens;
    const barCount = Math.max(tens, oldTens);
    const needTwoFrames = ones > 10;
    const framesW = needTwoFrames ? 48 : (ones > 0 || barCount === 0 || (gh && Math.abs(gh.from) % 10 > 0) ? 23 : 0);
    const barsW = barCount > 0 ? barCount * 6 - 1 : 0;
    const gapW = barsW && framesW ? 3 : 0;
    let x0 = Math.round(cx - (barsW + gapW + framesW) / 2);
    for (let b = 0; b < barCount; b++) {
      drawTenIngot(x0, topY, b >= tens);
      x0 += 6;
    }
    if (framesW) {
      x0 += gapW ? 2 : 0;
      if (needTwoFrames) {
        drawTenFrameBox(x0, topY, 10, 10, null, 'drain0', pulse, h.wallFlash);
        drawTenFrameBox(x0 + 25, topY, ones - 10, ones - 10, null, 'drain0', pulse, h.wallFlash);
      } else {
        const gFrom = gh && oldTens === tens ? Math.min(10, Math.abs(gh.from) - tens * 10) : null;
        drawTenFrameBox(x0, topY, ones, ones, gFrom, 'drain0', pulse, h.wallFlash);
      }
    }
  }

  // Live LTR notation tape above the locked target
  if (e === hsaLocked && h.steps.length > 0) {
    const compressReady = !h.ghost || h.ghost.t < 0.75;
    const tp = hsaTapeText(h, compressReady);
    if (tp) {
      const tw = textW(tp) + 6, tx = Math.max(2, Math.min(W - tw - 2, Math.round(cx - tw / 2))), ty = Math.max(14, topY - 11);
      g.fillStyle = K['0']; g.fillRect(tx, ty, tw, 9);
      g.fillStyle = K['4']; g.fillRect(tx, ty + 8, tw, 1);
      text(tp, tx + Math.round(tw / 2), ty + 1, K.o, 1);
    }
  }
}

// Draws crisp magnetic Target Lock brackets around hsaLocked + subtle sight line from ship nose
function drawHsaTargetLock() {
  const e = hsaLocked;
  if (!e || e.dead || typeof P === 'undefined' || P.dead) return;
  const x = Math.round(e.x), y = Math.round(e.y), hw = (e.rings ? e.r + 6 : e.hw) + 5, hh = (e.rings ? e.r + 6 : e.hh) + 4;
  const col = e.hsa && e.hsa.goal === 'fill10' ? K.b : e.hsa && e.hsa.goal === 'core' ? K.f : K.o;
  const py = typeof padY === 'function' ? padY() : P.y;
  // Subtle dotted sight-rail from ship nose up toward locked target column
  g.fillStyle = K['3'];
  for (let sy = py - 10; sy > y + hh + 6; sy -= 6) {
    const u = (py - sy) / Math.max(1, py - y);
    const sx = Math.round(P.x + (x - P.x) * u);
    g.fillRect(sx, sy, 1, 2);
  }
  // 4 corner brackets
  g.fillStyle = col;
  const L = 4;
  for (const dx of [-1, 1]) for (const dy of [-1, 1]) {
    const bx = x + dx * hw, by = y + dy * hh;
    g.fillRect(dx < 0 ? bx : bx - L + 1, by, L, 1);
    g.fillRect(bx, dy < 0 ? by : by - L + 1, 1, L);
  }
  glow(x, y, Math.max(hw, hh) + 2, col, 0.16);
}

// Draws quantity scaffolding pips + distinct locked-door glyphs (1 = boundary wall, 2 = remainder) on a cross button
function drawHsaCellOverlay(s, x0, y0, c) {
  const q = s.q;
  const lockedFoe = hsaLocked;
  let door = 0;
  if (lockedFoe && !lockedFoe.eq && !lockedFoe.iq) {
    if (!lockedFoe.hsa) hsaAttachFoe(lockedFoe);
    door = hsaDoorState(lockedFoe.hsa, q, lockedFoe.mod | 0, lockedFoe.dn || 1).code;
    if (door === 0 && s.rectLock && typeof bfsStepGun === 'function' && !bfsStepGun(lockedFoe.hsa, q, true)) door = 2;
  }
  s.door = door;
  if (s.doorFlash > 0) s.doorFlash = Math.max(0, s.doorFlash - (typeof frameDt !== 'undefined' ? frameDt : 0.016));

  // Quantity pips under small calibers while player is still building fluency
  const showPips = (typeof skAll === 'function' ? skAll() : 1) < 5.5 && Math.abs(q.n) >= 1 && Math.abs(q.n) <= 5 && c >= 18;
  if (showPips && door === 0) {
    const n = Math.abs(q.n), pw = 2, tot = n * 3 - 1, px0 = x0 + ((c - tot) >> 1), py0 = y0 + c - 8;
    const col = door ? K['4'] : K[q.c];
    for (let k = 0; k < n; k++) {
      const kx = px0 + k * 3;
      if (q.op === '-') {
        g.fillStyle = col; g.fillRect(kx, py0, 2, 1); g.fillRect(kx, py0 + 1, 1, 1);
      } else {
        g.fillStyle = col; g.fillRect(kx, py0, pw, pw);
      }
    }
  }

  if (door > 0) {
    // Dim interior slightly and draw the exact physical reason lock in bottom-right / top-left
    const flash = s.doorFlash > 0;
    const col = flash ? K['7'] : door === 1 ? K.n : K['6'];
    panel(x0, y0, c - 1, c - 1, flash ? K.i : K['3'], K['0']);
    const lab = q.op + q.n;
    text(lab, x0 + (c - 1) / 2, y0 + (c - 6) / 2 - 3, K['4'], 1, 1);
    const gx = x0 + (c >> 1) - 4, gy = y0 + c - 6;
    g.fillStyle = col;
    if (door === 1) {
      // Boundary Wall glyph: |▪ (hits hard wall of 0 or target ceiling -> future Grade 6 negative door)
      g.fillRect(gx, gy - 1, 1, 4);
      g.fillRect(gx + 2, gy, 3, 2);
      g.fillRect(gx + 6, gy, 2, 2);
    } else {
      // Indivisible Remainder glyph: ▪|· (leaves remainder -> future Grade 5 fraction knife door)
      g.fillRect(gx, gy, 2, 2);
      g.fillRect(gx + 3, gy - 1, 1, 4);
      g.fillRect(gx + 6, gy + 1, 1, 1);
    }
  }
  return door;
}

if (typeof globalThis !== 'undefined') {
  Object.assign(globalThis, { hsaFactors, hsaMake, hsaDoorState, hsaApply, hsaTapeText, hsaAttachFoe, hsaPickLock, drawHsaBody, drawHsaTargetLock, drawHsaCellOverlay, hsaStep });
}
