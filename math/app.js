// NOID Math: the screen. A wooden table, a sheet of squared paper with the equation, a bomb where x stands, and a
// round joystick: sums up and down (powers of two), products right and left (primes). The rules are in model.js.
(function () {
  'use strict';
  const M = NoidMath, $ = s => document.querySelector(s);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const fmt = n => (n < 0 ? '−' : '') + Math.abs(n);
  const SIGN = { '+': '+', '-': '−', '*': '×', '/': '÷' };

  // ---- what is kept between visits ----
  const KEY = 'noid_math';
  let save = { s: 0, n: 0, mute: 0, frac: 0 };      // frac: 1 writes division as a fraction bar, 0 in the line with ÷
  try { Object.assign(save, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { }
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) { } };

  // ---- the state of the table ----
  // phase: 'play' the fuse burns, 'won' the bomb is open, 'boom', 'demo' the answer is shown move by move
  const S = { phase: 'play', layers: [], rhs: 0, shown: 0, moves: 0, hist: [], T: 1, t: 1, started: false, hinted: false, idle: 0, task: null, cfg: M.cfg(0), paused: false };
  const eq = $('#eq'), sheet = $('#sheet'), dial = $('#dial'), fx = $('#fx'), body = document.body;

  // ---- sound: a few synthesised blips ----
  let ac = null;
  function wake() { if (!ac) try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { } if (ac && ac.state == 'suspended') ac.resume(); }
  function tone(f, d, type, v, to, at) {
    if (!ac || save.mute) return;
    const t = ac.currentTime + (at || 0), o = ac.createOscillator(), g = ac.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(f, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + d);
    g.gain.setValueAtTime(v || .12, t); g.gain.exponentialRampToValueAtTime(.001, t + d);
    o.connect(g).connect(ac.destination); o.start(t); o.stop(t + d + .02);
  }
  function noise(d, v) {
    if (!ac || save.mute) return;
    const n = ac.sampleRate * d | 0, b = ac.createBuffer(1, n, ac.sampleRate), a = b.getChannelData(0);
    for (let i = 0; i < n; i++) a[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2);
    const s = ac.createBufferSource(), g = ac.createGain(), f = ac.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = 900; g.gain.value = v;
    s.buffer = b; s.connect(f).connect(g).connect(ac.destination); s.start();
  }
  const SND = {
    cancel() { tone(520, .09, 'triangle', .14); tone(780, .14, 'triangle', .14, 0, .07); },
    share() { tone(520, .09, 'triangle', .14); tone(660, .1, 'triangle', .12, 0, .06); tone(780, .14, 'triangle', .12, 0, .12); },
    merge() { tone(440, .1, 'triangle', .12); },
    wrap() { tone(200, .16, 'sine', .2, 120); },
    no() { tone(140, .14, 'sawtooth', .08); },
    tick() { tone(1200, .04, 'square', .05); },
    key() { tone(900, .03, 'square', .03); },
    win() { [523, 659, 784, 1047].forEach((f, i) => tone(f, .16, 'triangle', .13, 0, i * .08)); },
    boom() { noise(.9, .7); tone(110, .7, 'sine', .4, 35); },
  };
  const buzz = ms => { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) { } };

  // ---- the wooden table, painted once ----
  function paintWood() {
    const c = $('#wood'), dpr = Math.min(2, window.devicePixelRatio || 1), w = innerWidth, h = innerHeight, g = c.getContext('2d');
    c.width = w * dpr; c.height = h * dpr; g.scale(dpr, dpr);
    let s = 20261227; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647;
    const ph = clamp(h / 7, 84, 128);
    for (let y = -ph * rnd() * .6; y < h; y += ph) {
      g.fillStyle = `hsl(${25 + rnd() * 6},${46 + rnd() * 10}%,${35 + rnd() * 9}%)`; g.fillRect(0, y, w, ph + 1);
      for (let k = 0; k < 44; k++) {      // the grain: long lazy waves, most of them dark, a few light
        const gy = y + rnd() * ph, amp = 1 + rnd() * 3, wl = 140 + rnd() * 300, p0 = rnd() * 6.28;
        g.strokeStyle = rnd() < .72 ? `rgba(58,28,8,${.05 + rnd() * .11})` : `rgba(255,222,170,${.04 + rnd() * .07})`;
        g.lineWidth = .6 + rnd() * 1.5; g.beginPath();
        for (let x = 0; x <= w + 16; x += 16) { const yy = gy + Math.sin(x / wl * 6.28 + p0) * amp; x ? g.lineTo(x, yy) : g.moveTo(x, yy); }
        g.stroke();
      }
      if (rnd() < .55) {      // a knot
        const kx = rnd() * w, ky = y + ph * (.25 + rnd() * .5), kr = 5 + rnd() * 8;
        for (let r = kr * 2.4; r > 1; r -= 2.2) { g.strokeStyle = `rgba(52,24,6,${.1 + (1 - r / (kr * 2.4)) * .3})`; g.lineWidth = 1.1; g.beginPath(); g.ellipse(kx, ky, r * 1.9, r, 0, 0, 6.29); g.stroke(); }
        g.fillStyle = 'rgba(40,18,4,.6)'; g.beginPath(); g.ellipse(kx, ky, kr * .8, kr * .45, 0, 0, 6.29); g.fill();
      }
      g.fillStyle = 'rgba(28,12,2,.5)'; g.fillRect(rnd() * w, y, 1.5, ph);                                         // where two boards meet end to end
      g.fillStyle = 'rgba(24,10,2,.6)'; g.fillRect(0, y + ph - 2, w, 2);                                           // the seam below
      g.fillStyle = 'rgba(255,226,180,.13)'; g.fillRect(0, y, w, 1);                                               // and its lit edge
    }
    const L = g.createRadialGradient(w / 2, h * .32, 0, w / 2, h * .42, Math.hypot(w, h) * .62);      // a lamp over the sheet
    L.addColorStop(0, 'rgba(255,220,160,.26)'); L.addColorStop(.42, 'rgba(255,200,130,0)'); L.addColorStop(1, 'rgba(18,7,0,.62)');
    g.fillStyle = L; g.fillRect(0, 0, w, h);
  }

  // ---- the equation as it is written on the sheet ----
  const bomb = mini => `<span class="bomb"><svg viewBox="0 0 100 112"><path d="M50 18C50 5 63 1 73 8" fill="none" stroke="#a8875a" stroke-width="4.5" stroke-linecap="round"/>`
    + `<g class="sp"><circle cx="75" cy="8" r="7.5" fill="#ff9b1a"/><circle cx="75" cy="8" r="3.6" fill="#fff4c0"/></g>`
    + `<rect x="38" y="13" width="24" height="15" rx="3" fill="#3d414d"/><circle cx="50" cy="67" r="42" fill="url(#bombBody)"/>`
    + `<ellipse cx="31" cy="43" rx="12" ry="6" fill="rgba(255,255,255,.2)" transform="rotate(-38 31 43)"/>`
    + (mini ? '' : `<rect class="scr" x="19" y="52" width="62" height="32" rx="7" fill="#170707" stroke="#5c606b" stroke-width="2.5"/><text class="tm" x="50" y="68.5"></text>`) + `</svg></span>`;
  function lhsHtml(L, mini) {
    let h = bomb(mini);
    L.forEach((l, i) => {
      const t = i == L.length - 1 && !mini ? ' top' : '';
      if (l.k == 'a') h = `<span class="sh a${t}">${h}<span class="chip"><i>${l.v < 0 ? '−' : '+'}</i><b>${Math.abs(l.v)}</b></span></span>`;
      else if (l.k == 'm') h = `<span class="sh m${t}"><span class="chip"><b>${l.v}</b><i>·</i></span>${i && L[i - 1].k == 'a' ? `<span class="par">${h}</span>` : h}</span>`;
      else if (save.frac) h = `<span class="sh d${t}"><span class="num">${h}</span><span class="bar"></span><span class="chip"><b>${l.v}</b></span></span>`;
      else h = `<span class="sh d row${t}">${i && L[i - 1].k == 'a' ? `<span class="par">${h}</span>` : h}<span class="chip"><i>÷</i><b>${l.v}</b></span></span>`;
    });
    return `<span class="lhs">${h}</span>`;
  }
  const eqHtml = (L, n, mini) => lhsHtml(L, mini) + `<span class="eqs">=</span><span class="rhs">${fmt(n)}</span>`;

  function render() {
    eq.innerHTML = eqHtml(S.layers, S.shown);
    const hl = S.hist.slice(-4).map(h => `<div>${h.html}<em style="color:${h.op.k == 'a' ? 'var(--add)' : 'var(--mul)'}">${M.opText(h.op)}</em></div>`).join('');
    if ($('#hist').dataset.n != S.hist.length) { $('#hist').innerHTML = hl; $('#hist').dataset.n = S.hist.length; }
    fit(); clockText(true); dims();
  }
  // the equation takes as much of the sheet as it can
  const BASE = 54;
  function fit() {
    const box = $('#box'), w = box.clientWidth - 22, h = box.clientHeight - 20;
    eq.style.transition = 'none'; eq.style.fontSize = BASE + 'px';
    const k = Math.min(1, w / eq.offsetWidth, h / eq.offsetHeight);
    eq.style.fontSize = Math.max(11, BASE * k).toFixed(1) + 'px';
    void eq.offsetWidth; eq.style.transition = '';
  }

  // ---- the joystick ----
  // Four arms round a hub: '+' up, '-' down, '*' right, '/' left. Each arm is cut into rings, the smallest number
  // next to the hub. It is built from the level: an arm with no numbers yet is an empty quarter of the dial.
  const ARMS = [['+', -90, 'add'], ['-', 90, 'add'], ['*', 0, 'mul'], ['/', 180, 'mul']];
  const D = { R0: 21, t: 30, n: 2, R: 81 };
  const nums = arm => arm == '+' || arm == '-' ? S.cfg.segs : S.cfg.primes;
  const toOp = (arm, v) => arm == '+' ? { k: 'a', v } : arm == '-' ? { k: 'a', v: -v } : { k: arm == '*' ? 'm' : 'd', v };
  const armOf = op => op.k == 'a' ? (op.v < 0 ? '-' : '+') : op.k == 'm' ? '*' : '/';
  const segEl = (arm, v) => dial.querySelector(`.arm[data-arm="${arm}"] .seg[data-v="${Math.abs(v)}"]`);
  const pt = (r, a) => (r * Math.cos(a)).toFixed(2) + ' ' + (r * Math.sin(a)).toFixed(2);
  function sector(deg, r0, r1) {
    const a0 = (deg - 45) * Math.PI / 180, a1 = (deg + 45) * Math.PI / 180, g = 1.1, i0 = Math.asin(g / r0), i1 = Math.asin(g / r1);
    return `M${pt(r0, a0 + i0)}A${r0} ${r0} 0 0 1 ${pt(r0, a1 - i0)}L${pt(r1, a1 - i1)}A${r1} ${r1} 0 0 0 ${pt(r1, a0 + i1)}Z`;
  }
  function buildDial(fresh) {
    const c = S.cfg, n = Math.max(c.segs.length, c.primes.length, 2), t = Math.min(30, (100 - D.R0) / n), R = D.R0 + t * n;
    Object.assign(D, { t, n, R });
    // every number wears its sign. Where the rings are thin, the side arms have no room for "÷13" in one line:
    // there the sign stands over the number
    const stack = t < 19, fs = Math.min(13, t * (stack ? .58 : .5));
    let h = `<circle class="bezel" r="${R + 3}"/>`;
    for (const [arm, deg, cls] of ARMS) {
      h += `<g class="arm ${cls}" data-arm="${arm}">`;
      nums(arm).forEach((v, j) => {
        const r0 = D.R0 + j * t + 1, r1 = r0 + t - 1.4, rm = (r0 + r1) / 2, a = deg * Math.PI / 180;
        const x = (rm * Math.cos(a)).toFixed(1), y = rm * Math.sin(a), f = fs.toFixed(1);
        h += `<g class="seg${fresh && fresh.includes(arm + v) ? ' new' : ''}" data-v="${v}"><path d="${sector(deg, r0, r1)}"/>`
          + (stack && cls == 'mul' ? `<text x="${x}" y="${(y - fs * .52).toFixed(1)}" font-size="${f}">${SIGN[arm]}</text><text x="${x}" y="${(y + fs * .5).toFixed(1)}" font-size="${f}">${v}</text>`
            : `<text x="${x}" y="${y.toFixed(1)}" font-size="${f}">${SIGN[arm] + v}</text>`) + '</g>';
      });
      h += '</g>';
    }
    h += `<g class="hub"><circle r="${D.R0 - 1.5}"/>` + ARMS.map(([arm, deg]) => `<text data-arm="${arm}" class="${nums(arm).length ? '' : 'off'}" x="${(11.5 * Math.cos(deg * Math.PI / 180)).toFixed(1)}" y="${(11.5 * Math.sin(deg * Math.PI / 180)).toFixed(1)}">${SIGN[arm]}</text>`).join('') + '</g><circle class="knob" r="9"/>';
    dial.setAttribute('viewBox', `${-R - 5} ${-R - 5} ${2 * R + 10} ${2 * R + 10}`);
    dial.innerHTML = h;
    kbShow();
  }
  // a number that cannot be used now is dimmed: the right side would not divide, or would leave the range
  function dims() {
    const live = S.phase == 'play' || S.phase == 'demo';
    for (const [arm] of ARMS) for (const v of nums(arm)) {
      const el = segEl(arm, v);
      if (el) el.classList.toggle('dim', live && !M.apply(S, toOp(arm, v), S.cfg).ok);
    }
  }
  // which number is under the finger: [arm, value], 'hub', or null
  function segAt(e) {
    const r = dial.getBoundingClientRect(), u = (2 * D.R + 10) / r.width, x = (e.clientX - r.left - r.width / 2) * u, y = (e.clientY - r.top - r.height / 2) * u, d = Math.hypot(x, y);
    if (d < D.R0) return ['hub', x, y];
    const a = Math.atan2(y, x) * 180 / Math.PI, arm = a > -45 && a <= 45 ? '*' : a > 45 && a <= 135 ? '-' : a > -135 && a <= -45 ? '+' : '/', list = nums(arm);
    let j = Math.floor((d - D.R0) / D.t);
    if (j >= list.length) j = d <= D.R0 + D.t * list.length + 12 ? list.length - 1 : -1;      // a finger just past the rim still means the last ring
    return j < 0 ? [null, x, y] : [arm, x, y, list[j]];
  }
  let hot = null;
  function setHot(el) { if (hot != el) { hot && hot.classList.remove('hot'); hot = el; hot && hot.classList.add('hot'); } }
  function track(e) {
    const [arm, x, y, v] = segAt(e), k = Math.min(1, (D.R - 6) / (Math.hypot(x, y) || 1));
    dial.querySelector('.knob').style.transform = `translate(${(x * k).toFixed(1)}px,${(y * k).toFixed(1)}px)`;
    setHot(v ? segEl(arm, v) : null);
    return v ? [arm, v] : null;
  }
  dial.addEventListener('pointerdown', e => {
    wake(); e.preventDefault();
    try { dial.setPointerCapture(e.pointerId); } catch (x) { }
    dial.classList.add('drag'); kbArm(null); track(e);
  });
  dial.addEventListener('pointermove', e => { if (dial.classList.contains('drag')) track(e); });
  const lift = (e, go) => {
    if (!dial.classList.contains('drag')) return;
    const at = go && track(e);
    dial.classList.remove('drag'); dial.querySelector('.knob').style.transform = ''; setHot(null);
    if (at) press(at[0], at[1]);
  };
  dial.addEventListener('pointerup', e => lift(e, true));
  dial.addEventListener('pointercancel', e => lift(e, false));
  function press(arm, v) { if (S.phase == 'play' && !S.paused) doOp(toOp(arm, v)); }

  // ---- the keyboard: a sign half-selects its arm, digits pick the number ----
  // "1" may be 1 or the start of 16: a pause decides. The pause is tuned to the hands at the keys: it is a little
  // over twice the gap this player leaves between the digits of one number.
  const kb = { arm: null, buf: '', timer: 0, at: 0, gap: 170 };
  const kbWait = () => clamp(kb.gap * 2.3, 260, 650);
  function kbShow() {
    for (const g of dial.querySelectorAll('.arm')) {
      const on = g.dataset.arm == kb.arm; g.classList.toggle('half', on);
      for (const s of g.children) { const c = on && kb.buf && s.dataset.v.startsWith(kb.buf); s.classList.toggle('cand', !!c); s.classList.toggle('out', on && !!kb.buf && !c); }
    }
    for (const t of dial.querySelectorAll('.hub text')) t.classList.toggle('on', t.dataset.arm == kb.arm);
  }
  function nope(el) { if (!el) return; el.classList.remove('no'); void el.getBoundingClientRect(); el.classList.add('no'); SND.no(); }
  function kbArm(arm) {
    clearTimeout(kb.timer); kb.buf = '';
    if (arm && !nums(arm).length) { nope(dial.querySelector('.hub')); arm = null; }
    kb.arm = arm; kbShow();
  }
  function kbCommit() {
    clearTimeout(kb.timer);
    const r = M.typed(kb.buf, nums(kb.arm)); kb.buf = ''; kbShow();
    if (r.hit) press(kb.arm, r.hit);
  }
  function kbDigit(d) {
    if (!kb.arm) return nope(dial.querySelector('.hub'));
    const now = performance.now();
    if (kb.buf) kb.gap = kb.gap * .6 + clamp(now - kb.at, 60, 500) * .4;
    kb.at = now; clearTimeout(kb.timer); kb.buf += d;
    const r = M.typed(kb.buf, nums(kb.arm));
    if (!r.hit && !r.more) { kb.buf = ''; kbShow(); return nope(dial.querySelector(`.arm[data-arm="${kb.arm}"]`)); }      // no such number on this arm at this level
    SND.key(); kbShow();
    if (r.hit && !r.more) kbCommit();
    else kb.timer = setTimeout(r.hit ? kbCommit : () => { kb.buf = ''; kbShow(); }, r.hit ? kbWait() : 1500);
  }
  const KEYS = { '+': '+', '=': '+', '-': '-', '_': '-', '−': '-', '*': '*', 'x': '*', 'X': '*', 'х': '*', 'Х': '*', '×': '*', '/': '/', ':': '/', '÷': '/', ArrowUp: '+', ArrowDown: '-', ArrowRight: '*', ArrowLeft: '/' };
  const CODES = { NumpadAdd: '+', NumpadSubtract: '-', NumpadMultiply: '*', NumpadDivide: '/', Slash: '/', Minus: '-', Equal: '+' };
  addEventListener('keydown', e => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    wake();
    if (S.paused) { if (e.key == ' ' || e.key == 'Enter' || e.key == 'Escape') pause(false); return; }
    if (S.phase == 'demo') { if (e.key == ' ' || e.key == 'Enter' || e.key == 'Escape') skipDemo(); return; }
    const arm = KEYS[e.key] || CODES[e.code];
    if (arm) { e.preventDefault(); if (kb.buf && M.typed(kb.buf, nums(kb.arm)).hit) kbCommit(); return kbArm(arm); }
    if (/^[0-9]$/.test(e.key)) { e.preventDefault(); return kbDigit(e.key); }
    if (e.key == 'Enter' || e.key == ' ') { e.preventDefault(); if (kb.buf) kbCommit(); }
    else if (e.key == 'Backspace') { clearTimeout(kb.timer); kb.buf = ''; kbShow(); }
    else if (e.key == 'Escape') kb.arm || kb.buf ? kbArm(null) : pause(true);
    else if (e.key == 'p' || e.key == 'P' || e.key == 'з' || e.key == 'З') pause(true);
  });

  // ---- things in flight ----
  const mid = el => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
  function fly(html, cls, col, from, to, ms, keepIt) {
    const el = document.createElement('div');
    el.className = cls; el.style.setProperty('--c', col); el.innerHTML = html; fx.appendChild(el);
    const a = el.animate([{ transform: `translate(${from[0]}px,${from[1]}px) scale(.7)` }, { transform: `translate(${to[0]}px,${to[1]}px) scale(1)` }], { duration: ms, easing: 'cubic-bezier(.3,.6,.3,1)', fill: 'forwards' });
    if (!keepIt) a.onfinish = () => el.remove();
    return el;
  }
  function puff(at, col, n, far, sq) {
    for (let i = 0; i < n; i++) {
      const el = document.createElement('div'), a = Math.random() * 6.28, d = far * (.4 + Math.random() * .6);
      el.className = 'dot' + (sq ? ' sq' : ''); el.style.setProperty('--c', Array.isArray(col) ? col[i % col.length] : col); fx.appendChild(el);
      el.animate([{ transform: `translate(${at[0]}px,${at[1]}px) scale(1)`, opacity: 1 }, { transform: `translate(${at[0] + Math.cos(a) * d}px,${at[1] + Math.sin(a) * d + (sq ? far * .5 : 0)}px) scale(.3) rotate(${Math.random() * 500}deg)`, opacity: 0 }],
        { duration: 380 + Math.random() * (sq ? 700 : 240), easing: 'cubic-bezier(.2,.7,.4,1)' }).onfinish = () => el.remove();
    }
  }
  // the little card under the right side where the sum is done: "÷2 = 5"
  function card(col, label, value, bad) {
    const n = eq.querySelector('.rhs').getBoundingClientRect(), el = document.createElement('div');
    el.className = 'calc' + (bad ? ' bad' : ''); el.style.setProperty('--c', col);
    el.innerHTML = `<u>${label}</u><span>=</span><b>${value}</b>`; fx.appendChild(el);
    el.style.left = clamp(n.right - el.offsetWidth + 8, 6, innerWidth - el.offsetWidth - 6) + 'px'; el.style.top = n.bottom + 4 + 'px';
    return el;
  }
  const clearFx = () => { for (const el of [...fx.children]) if (el.id != 'flash') el.remove(); };

  // A move plays as a few steps in time. A new move does not wait for them: the steps still due are run at once
  // (fast), so a quick hand is never slowed by the pictures.
  let steps = [], stepTimer = 0;
  function play(list) { steps = list; next(); }
  function next() {
    clearTimeout(stepTimer);
    if (!steps.length) return;
    const [ms, fn] = steps[0];
    stepTimer = setTimeout(() => { steps.shift(); fn(false); next(); }, ms);
  }
  function flush() {
    clearTimeout(stepTimer);
    const due = steps; steps = [];
    for (const [, fn] of due) fn(true);
    clearFx();
  }

  // ---- one move ----
  function doOp(op, auto) {
    flush();
    if (S.phase != (auto ? 'demo' : 'play')) return;
    const arm = armOf(op), seg = segEl(arm, op.v), col = op.k == 'a' ? 'var(--add)' : 'var(--mul)', r = M.apply(S, op, S.cfg);
    for (const el of dial.querySelectorAll('.hint,.new')) el.classList.remove('hint', 'new');
    if (!r.ok) {      // the move cannot be made: say where it breaks
      nope(seg); buzz(30);
      const n = eq.querySelector(r.why == 'deep' ? '.lhs' : '.rhs'); n.classList.remove('no'); void n.offsetWidth; n.classList.add('no');
      if (r.why != 'deep') {      // what the right side would have become, in red: 5 ÷ 2 is not whole, 3 − 8 is below zero
        const v = op.k == 'a' ? S.rhs + op.v : op.k == 'm' ? S.rhs * op.v : S.rhs / op.v, bad = card(col, M.opText(op), (v < 0 ? '−' : '') + Math.abs(v).toLocaleString(undefined, { maximumFractionDigits: 2 }), true);
        setTimeout(() => bad.remove(), 800);
      }
      return;
    }
    S.hist.push({ html: eqHtml(S.layers, S.rhs, true), op });
    S.layers = r.layers; S.rhs = r.rhs; S.moves++; S.idle = 0;
    if (!auto) { S.started = true; body.classList.remove('idle'); }
    const done = !S.layers.length;
    if (done && !auto) S.phase = 'won';      // the clock stops with the move, not with its picture
    const from = seg ? mid(seg) : mid(dial), topChip = eq.querySelector('.sh.top>.chip') || eq.querySelector('.bomb'), num = eq.querySelector('.rhs');
    const lt = mid(topChip), nr = num.getBoundingClientRect(), label = M.opText(op);
    let calc = null;
    play([
      [0, fast => { if (fast) return; fly(label, 'tok', col, from, lt, 240); fly(label, 'tok', col, from, [nr.right + 26, nr.top + nr.height / 2], 240); }],
      [240, fast => {      // the operation lands: the left side changes its shape, the right side shows the sum being done
        if (fast) return;
        render(); SND[r.fx](); buzz(8);
        const top = eq.querySelector('.sh.top');
        if (r.fx == 'wrap') top && top.classList.add('born');
        else if (r.fx == 'merge') top && top.querySelector(':scope>.chip').classList.add('bump');
        else { puff(lt, col, 9, 46); eq.querySelector('.lhs').classList.add('settle'); }
        calc = card(col, label, fmt(r.rhs));
      }],
      [460, fast => {      // "= 13" flies into the number
        if (fast || !calc) return;
        const b = calc.querySelector('b'), p = mid(b), q = mid(eq.querySelector('.rhs'));
        b.animate([{ transform: 'none' }, { transform: `translate(${q[0] - p[0]}px,${q[1] - p[1]}px) scale(1.5)` }], { duration: 190, easing: 'ease-in', fill: 'forwards' });
        calc.animate([{ background: '#fff', boxShadow: '0 3px 10px rgba(20,8,0,.35)' }, { background: 'rgba(255,255,255,0)', boxShadow: '0 0 0 rgba(0,0,0,0)' }], { duration: 190, fill: 'forwards' });
        for (const el of calc.querySelectorAll('u,span')) el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 150, fill: 'forwards' });
      }],
      [190, fast => {
        S.shown = S.rhs;
        if (calc) calc.remove();
        if (fast) render(); else { const n = eq.querySelector('.rhs'); n.textContent = fmt(S.rhs); n.classList.add('bump'); fit(); }
        if (done) auto ? endDemo() : win();
        else if (auto) demoTimer = setTimeout(demoNext, 520);
      }],
    ]);
  }

  // ---- the bomb is open: x = the code ----
  function win() {
    const g = M.grade(S.task.par, S.moves, S.t / S.T, S.hinted), was = Math.floor(save.s);
    save.s = clamp(save.s + g.gain, 0, M.MAXL + .99); save.n++; keep();
    body.classList.remove('hurry'); body.classList.add('safe');
    const num = eq.querySelector('.rhs'), b = eq.querySelector('.bomb'), code = fmt(S.rhs);
    play([
      [120, fast => { if (!fast) fly(code, 'tok', '#1f9d49', mid(num), mid(b), 300); }],
      [300, fast => {
        const t = eq.querySelector('.tm'); if (t) { t.textContent = code; t.setAttribute('font-size', code.length > 2 ? 19 : 25); }
        if (fast) return;
        SND.win(); buzz([20, 40, 20]);
        puff(mid(b), ['#f5b400', '#2f7fe0', '#f0861f', '#35c46a', '#e2563a'], 22, 150, true);
        $('#stars').innerHTML = [0, 1, 2].map(i => `<b class="${i < g.stars ? '' : 'no'}" style="animation-delay:${i * .12}s">★</b>`).join('');
        hud();
        if (Math.floor(save.s) > was) { const l = $('#lvl'); l.classList.remove('up'); void l.offsetWidth; l.classList.add('up'); }
      }],
      [1000, () => deal()],
    ]);
  }

  // ---- the fuse ran out ----
  function boom() {
    flush();
    S.phase = 'boom'; S.t = 0;
    save.s = clamp(save.s + M.BLAST, 0, M.MAXL + .99); keep();
    const b = eq.querySelector('.bomb'), at = mid(b), fl = $('#flash');
    fl.style.setProperty('--x', at[0] + 'px'); fl.style.setProperty('--y', at[1] + 'px');
    fl.classList.remove('on'); void fl.offsetWidth; fl.classList.add('on');
    body.classList.remove('hurry'); body.classList.add('shake'); b.classList.add('gone');
    SND.boom(); buzz([60, 30, 120]);
    puff(at, ['#ff6a1a', '#ffd24a', '#3a3a3a', '#1c1c1c'], 34, Math.max(innerWidth, 320) * .6, true);
    hud();
    play([[1100, () => { body.classList.remove('shake'); demo(); }]]);
  }
  // then the same task opens by itself, move by move, the way it is done
  let demoQ = [], demoTimer = 0;
  function demo() {
    S.phase = 'demo'; S.layers = M.clone(S.task.layers); S.rhs = S.shown = S.task.rhs; S.hist = [];
    sheet.classList.add('demo'); body.classList.add('demo-on', 'idle'); kbArm(null);
    render();
    demoQ = M.solve(S.layers, S.cfg);
    demoTimer = setTimeout(demoNext, 900);
  }
  function demoNext() {
    const op = demoQ.shift();
    if (S.phase != 'demo' || !op) return;
    const seg = segEl(armOf(op), op.v);
    if (seg) { seg.classList.add('hot'); setTimeout(() => seg.classList.remove('hot'), 320); }
    doOp(op, true);
  }
  function endDemo() {
    body.classList.add('safe');
    const t = eq.querySelector('.tm'); if (t) t.textContent = fmt(S.rhs);
    SND.cancel();
    demoTimer = setTimeout(deal, 1300);
  }
  function skipDemo() { if (S.phase == 'demo') { clearTimeout(demoTimer); steps = []; clearTimeout(stepTimer); clearFx(); deal(); } }
  sheet.addEventListener('pointerdown', () => { wake(); skipDemo(); });

  // ---- the next bomb ----
  let lastText = '';
  function deal(first) {
    flush();
    const level = Math.floor(save.s), old = S.cfg, c = M.cfg(level);
    let task;
    for (let i = 0; i < 6; i++) { task = M.make(level); if (M.text(task.layers) + task.rhs != lastText) break; }
    lastText = M.text(task.layers) + task.rhs;
    const set = () => {
      Object.assign(S, { phase: 'play', task, cfg: c, layers: M.clone(task.layers), rhs: task.rhs, shown: task.rhs, moves: 0, hist: [], hinted: false, idle: 0 });
      // the fuse: some seconds to look, then so many per move. A newcomer gets half as much again and the fuse is
      // not lit until the first move.
      S.T = Math.min(99, Math.round((8 + task.par * c.sec) * (save.n < 3 ? 1.5 : 1))); S.t = S.T; S.started = save.n >= 2;
      body.classList.remove('safe', 'hurry', 'demo-on'); body.classList.toggle('idle', !S.started); sheet.classList.remove('demo');
      $('#stars').innerHTML = '';
      if (first || c.level != old.level) {
        const fresh = first ? null : c.segs.filter(v => !old.segs.includes(v)).flatMap(v => ['+' + v, '-' + v]).concat(c.primes.filter(v => !old.primes.includes(v)).flatMap(v => ['*' + v, '/' + v]));
        kb.arm = null; kb.buf = ''; buildDial(fresh);
      }
      hud(); render();
    };
    if (first) return set();
    sheet.classList.add('out');
    setTimeout(() => {
      set(); sheet.classList.remove('out'); sheet.classList.add('in'); void sheet.offsetWidth; sheet.classList.remove('in');
    }, 270);
  }

  // ---- the clock, the fuse, the nudges ----
  let lastSec = -1;
  function clockText(force) {
    const sec = Math.ceil(S.t);
    if (!force && sec == lastSec) return;
    const t = eq.querySelector('.tm');
    if (t && S.phase == 'play') t.textContent = sec;
    if (!force && S.phase == 'play' && S.started && sec <= 5 && sec > 0) SND.tick();
    lastSec = sec;
  }
  function hud() {
    $('#lvn').textContent = Math.floor(save.s) + 1;
    $('#lvp').style.width = ((save.s % 1) * 100).toFixed(0) + '%';
    $('#snd').classList.toggle('off', !!save.mute);
  }
  let last = 0;
  function frame(now) {
    const dt = Math.min(.1, (now - last) / 1000 || 0); last = now;
    if (S.phase == 'play' && !S.paused) {
      if (S.started) { S.t -= dt; if (S.t <= 0) boom(); }
      S.idle += dt;
      // stuck: first the outer layer stirs, then the number that takes it off lights up (and the stars are fewer)
      const fresh = save.n < 2, a = fresh ? 4 : Math.max(9, S.T * .3), b = fresh ? 8 : Math.max(16, S.T * .5);
      if (S.phase == 'play' && S.idle > a) { const top = eq.querySelector('.sh.top'); top && top.classList.add('nudge'); }
      if (S.phase == 'play' && S.idle > b && !dial.querySelector('.hint')) {
        const op = M.solve(S.layers, S.cfg)[0], el = op && segEl(armOf(op), op.v);
        if (el) { el.classList.add('hint'); S.hinted = true; }
      }
    }
    const k = S.phase == 'demo' ? 1 : clamp(S.t / S.T, 0, 1), fuse = $('#fuse').clientWidth - 14;
    $('#rope').style.transform = `scaleX(${k.toFixed(4)})`; $('#spark').style.transform = `translateX(${(4 + fuse * k).toFixed(1)}px)`;
    body.classList.toggle('hurry', S.phase == 'play' && S.started && S.t <= 5);
    clockText(false);
    requestAnimationFrame(frame);
  }

  function pause(on) {
    if (on && S.phase != 'play') return;
    S.paused = on; $('#veil').classList.toggle('on', on); last = performance.now();
  }
  $('#pause').addEventListener('click', () => pause(true));
  $('#veil').addEventListener('pointerdown', () => { wake(); pause(false); });
  // the one setting, on the pause screen: division in the line (x ÷ 2) or as a fraction bar
  const optShow = () => { for (const b of document.querySelectorAll('#opt button')) b.classList.toggle('on', +b.dataset.frac == (save.frac ? 1 : 0)); };
  for (const b of document.querySelectorAll('#opt button')) b.addEventListener('pointerdown', e => {
    e.stopPropagation(); save.frac = +b.dataset.frac; keep(); optShow(); $('#hist').dataset.n = -1;
    for (const h of S.hist) h.html = '';      // lines written the other way are dropped, the next ones follow the new way
    S.hist = []; render();
  });
  optShow();
  $('#snd').addEventListener('click', () => { save.mute = save.mute ? 0 : 1; keep(); hud(); wake(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && S.started) pause(true); });
  addEventListener('contextmenu', e => e.preventDefault());
  addEventListener('pointerup', wake, { passive: true });
  let rz = 0;
  addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { paintWood(); fit(); }, 120); });

  // hooks for tests and for staging a picture: NOIDMATH.set([['m', 3], ['a', 4]], 2) puts 3·x + 4 = 10 on the table
  window.NOIDMATH = {
    S, save, model: M,
    frac(on) { save.frac = on ? 1 : 0; optShow(); $('#hist').dataset.n = -1; render(); },
    level(n) { save.s = n; S.cfg = M.cfg(-1); deal(true); },
    set(layers, x, started) {
      flush();
      const L = layers.map(([k, v]) => ({ k, v })), rhs = M.value(L, x);
      Object.assign(S, { phase: 'play', task: { layers: L, x, rhs, par: M.par(L, S.cfg) }, layers: M.clone(L), rhs, shown: rhs, moves: 0, hist: [], hinted: false, idle: 0, started: !!started });
      S.T = S.t = Math.min(99, Math.round(8 + S.task.par * S.cfg.sec));
      body.classList.remove('safe', 'hurry', 'demo-on'); body.classList.toggle('idle', !started); sheet.classList.remove('demo'); $('#stars').innerHTML = ''; render();
    },
    op(arm, v) { press(arm, v); },
    flush, text: () => M.text(S.layers) + ' = ' + S.rhs,
  };

  paintWood(); deal(true); requestAnimationFrame(frame);
})();
