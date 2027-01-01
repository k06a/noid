// NOID Math: the screen. A wooden table, a sheet of squared paper with the equation, a lock where x stands, and a
// round joystick: sums up and down (powers of two), products right and left (primes). The rules are in model.js.
(function () {
  'use strict';
  const M = NoidMath, $ = s => document.querySelector(s);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const fmt = n => (n < 0 ? '−' : '') + (Number.isInteger(n) ? Math.abs(n) : part(M.ratio(Math.abs(n)) || [Math.abs(n).toFixed(2), 1]));
  const part = ([a, b]) => `<span class="q"><b>${a}</b><u></u><b>${b}</b></span>`;      // a fraction, one number over the other
  const SIGN = { '+': '+', '-': '−', '*': '×', '/': '÷' };

  // ---- what is kept between visits ----
  // Several saves, each a whole player of its own. The list of them, the one in use and what belongs to the device
  // (the sound) lie under noid_math_saves. The first save stays under the key the game had before there was a list.
  const KEY = 'noid_math', MANY = 6;
  const read = k => { try { return JSON.parse(localStorage.getItem(k)) || null; } catch (e) { return null; } };
  const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } };
  const keyOf = id => id ? KEY + '_' + id : KEY, RU = /^(ru|uk|be)/.test(navigator.language || ''), PLAYER = RU ? 'Игрок ' : 'Player ';
  // s: the round and how far through it; frac: 1 writes division as a fraction bar, 0 in the line with ÷; mul: 1 writes multiplication as ×, 2 leaves it out, 0 as a dot; lost: times in a row that the clock ran out
  // in a row; caps: capsules opened, by tier; rd: the rounds, see step() in model.js (p of the round in play is in s)
  // rev: how many times it was written. Every write goes to two places, and what is read is the two together, see blend()
  const spare = id => KEY + '_spare_' + id;
  // A tab of an older version does not know the rounds added since and deals a lock of its own over the one there is. So a
  // lock of a newer round is kept in one more place, and taken from there when the one in the save is by such a tab
  const table = id => KEY + '_table_' + id;
  // the topics as they stood before 1.34, each with its rounds in order; the first of them was free
  const WAS = [[0, 1, 30, 16, 31, 32, 33, 34], [2, 35, 36, 17, 37, 18, 38, 39], [3, 40, 4, 41, 5, 42, 43, 44], [19, 45, 46, 47, 48, 6, 8, 49, 50], [11, 20, 12, 21, 51, 52, 53, 54], [15, 22, 23, 55, 56, 57], [13, 14, 24, 25, 26, 27, 70, 28, 71, 29], [7, 58, 9, 59, 10, 60], [61, 63, 62, 64, 65, 66, 67, 68, 69], [72, 73, 74, 75, 76, 77]];
  function open(id) {
    const o = Object.assign({ s: 0, n: 0, frac: 0, pace: 0, coins: 0, lost: 0, rev: 0 }, blend(read(keyOf(id)), read(spare(id)))), had = Array.isArray(o.rd) ? o.rd : null;
    if (!Array.isArray(o.caps) || o.caps.length != 9) o.caps = Array(9).fill(0);
    // won: coins earned ever, whatever becomes of them; last: the prizes of the last locks; g, gok: guesses written and
    // right ones; deep: the layers that were still on at the right ones, added up. From before they were counted: coins
    // had nowhere to go, so all that is there was earned
    if (o.heat == null) o.heat = Math.min(2, o.n / 8);      // how hard the locks are made, see model.js; from before it was kept: a calm start
    if (o.won == null) o.won = o.coins;
    if (!Array.isArray(o.last)) o.last = [];
    const past = !o.own; if (past) o.own = {};
    for (const k of ['g', 'gok', 'deep']) o[k] = +o[k] || 0;
    o.s = clamp(+o.s || 0, 0, M.MAXL + .99);
    const t = read(table(id)); if (t && t.run && t.n == o.n && t.run.lv == Math.floor(o.s) && !(o.run && o.run.v > t.run.lv)) o.run = t.run;
    o.rd = M.LEVELS.map((_, k) => Object.assign({ p: 0, sum: 0, n: 0, best: !had && k < Math.floor(o.s) ? 1 : 0 }, had && had[k]));      // from before the map: what lies below is passed
    // own: the rounds that were bought, each with what was paid for it. The coins are not taken off o.coins, for two copies of
    // a save are joined by the larger number and would bring them back: what is left is counted, see purse(). In a save
    // from before the locks a round that was played stays open, and so does all that stands before it in its topic
    if (past) for (const R of WAS) { const far = R.reduce((a, k, i) => o.rd[k].best || o.rd[k].n || o.rd[k].p || k == Math.floor(o.s) && (o.n || o.s) ? i : a, -1); for (const k of R.slice(0, far + 1)) if (M.price(k)) o.own[k] = 0; }
    // the map of 1.34 has other topics: what was free to enter before it stays open to those who played then
    if ((had || o.n) && !o.tree) for (const [k] of WAS) if (M.price(k) && !(k in o.own)) o.own[k] = 0; o.tree = 1;
    const at = Math.floor(o.s); if (M.price(at) && !(at in o.own)) o.own[at] = 0;      // the round that is being played is never locked
    return o;
  }
  // The same save can be open in several tabs, and a tab left behind knows only what there was when it was opened. So a
  // save is never written over one that has gone further: the two are joined. What is earned (locks, coins, capsules,
  // stars) never goes down; the rest is taken from the one with more locks opened, then from the one written more times.
  // Versions before 1.14 write without looking: the spare copy, which they do not know, is what their write is joined to.
  const ahead = (a, b) => (a.n || 0) - (b.n || 0) || (a.rev || 0) - (b.rev || 0);
  function blend(a, b) {
    if (!a || !b) return a || b || null;
    const [hi, lo] = ahead(a, b) >= 0 ? [a, b] : [b, a], o = Object.assign({}, lo, hi), most = (x, y) => Math.max(+x || 0, +y || 0);
    o.coins = most(a.coins, b.coins); if (a.won != null || b.won != null) o.won = most(most(a.won, b.won), o.coins); o.rev = most(a.rev, b.rev);
    if (a.own || b.own) { o.own = Object.assign({}, lo.own, hi.own); for (const k in o.own) if (lo.own && lo.own[k] < o.own[k]) o.own[k] = lo.own[k]; }
    if (Array.isArray(a.caps) && Array.isArray(b.caps)) o.caps = hi.caps.map((v, i) => most(v, lo.caps[i]));
    if (Array.isArray(a.rd) && Array.isArray(b.rd)) o.rd = (lo.rd.length > hi.rd.length ? lo : hi).rd.map((_, i) => Object.assign({}, lo.rd[i], hi.rd[i], { best: most(hi.rd[i] && hi.rd[i].best, lo.rd[i] && lo.rd[i].best) }));
    return o;
  }
  let all = read(KEY + '_saves');
  if (!all || !Array.isArray(all.list) || !all.list.length) all = { cur: 0, mute: (read(KEY) || {}).mute || 0, list: [{ id: 0, name: PLAYER + 1 }] };
  if (!all.list.some(a => a.id == all.cur)) all.cur = all.list[0].id;
  try {      // a save that a tab left behind has dropped from the list is put back into it
    for (let i = 0; i < localStorage.length; i++) {
      const m = /^noid_math_(\d+)$/.exec(localStorage.key(i)), id = m && +m[1], o = m && read(m[0]);
      if (o && o.n > 0 && !all.list.some(a => a.id == id)) { all.list.push({ id, name: o.name || PLAYER + (id + 1) }); write(KEY + '_saves', all); }
    }
  } catch (e) { }
  const raw = () => { try { return localStorage.getItem(keyOf(all.cur)); } catch (e) { return null; } };
  const save = open(all.cur); let seen = raw(), behind = false;
  const keepAll = () => write(KEY + '_saves', all);
  // the list as it is now: another tab may have added, renamed or deleted a player
  function listNow() { const o = read(KEY + '_saves'); if (o && Array.isArray(o.list) && o.list.length) { all.list = o.list; all.mute = o.mute; } return all.list.some(a => a.id == all.cur); }
  // joins what another tab has written since; true when that tab has gone further, so the lock on this table is an old one
  function look() {
    const now = raw(); if (now == seen) return behind;
    seen = now; const o = now && read(keyOf(all.cur)); if (!o) return behind;
    if (ahead(o, save) > 0) behind = true;
    Object.assign(save, blend(save, o)); return behind;
  }
  const round = () => Math.floor(save.s);
  const purse = o => Math.max(0, o.coins - Object.values(o.own).reduce((a, b) => a + b, 0));      // the coins that are left
  const mine = k => !M.price(k) || k in save.own;      // is the round open: free, or bought
  const keep = () => {
    if (look()) setTimeout(catchUp, 0);
    else { save.rd[round()].p = save.s % 1; if (S.phase == 'play' && S.task) save.run = runOf(); }
    if (!listNow()) return;      // this player was deleted in another tab
    if (M.ROAD.includes(round())) save.way = round();      // the place on the road: from a summit or a branch one comes back to it
    save.rev++; save.name = nameOf(all.cur); write(spare(all.cur), save); write(keyOf(all.cur), save); if (save.run && save.run.v && save.run.lv > 15) write(table(all.cur), { n: save.n, run: save.run }); seen = raw();
  };
  // a tab that comes back takes over whatever was played elsewhere meanwhile
  function catchUp(rest) {      // rest: the other tab is the one being played, this one waits
    if (!listNow()) { useSave(all.list[0].id); return pause(true, 'saves'); }
    if (!look()) return;
    if (rest || document.hidden) return pause(true, S.screen || 'veil');      // the other tab is being played: this one waits and writes nothing, or it would push out the lock over there
    behind = false; const at = S.screen, on = S.paused;
    S.passed = null; optShow(); if (!resume()) deal(true);
    hud(); if (on) pause(true, at || 'veil');
  }
  // The lock on the table is kept too, with every move and every second, so a reload or an update puts it back as it
  // was. What is written is the task and the moves done on it; the rest is worked out again by the rules.
  const runOf = () => ({ v: M.LEVELS.length, lv: S.cfg.level, L: S.task.layers.map(l => [l.k, l.v]), rx: S.task.rx, x: S.task.x, sys: S.task.sys && S.task.sys.pair ? { pair: S.task.sys.pair, y: S.task.y, z: S.task.z } : S.task.sys && { L: S.task.sys.layers.map(l => [l.k, l.v]), rx: S.task.sys.rx, y: S.task.y }, on: S.on, ops: S.ops, t: S.t, T: S.T, used: S.used, hinted: S.hinted, guess: S.guess, ahead: S.ahead, left: S.left, bet: S.bet, at0: S.at0, over: S.over, was: S.was, g: S.g.slice(1), draft: pick.draft ? [pick.neg, pick.s, pick.k] : null, screen: S.screen || '', at: Date.now() });
  const keepRun = () => { if (S.phase == 'play' && S.task) keep(); };
  function resume() {      // puts the kept lock back; false when there is none, or it does not fit the rules any more
    const r = save.run;
    try {
      if (!r || r.lv != round() || !(r.t > 0) || !(r.T >= r.t)) return false;
      const c = M.cfg(r.lv), seen = new Set(), layers = r.L.map(([k, v]) => ({ k, v })), task = r.sys && r.sys.pair ? M.twin(r.x, r.sys.y, r.sys.pair, r.sys.z) : M.task(layers, r.x, r.rx, r.sys && { layers: r.sys.L.map(([k, v]) => ({ k, v })), y: r.sys.y, rx: r.sys.rx }), hist = [];
      task.par = M.par(layers, c, task.rx, task.sys);
      let st = { layers: M.clone(layers), rhs: task.rhs, rx: task.rx, sys: M.copySys(task.sys) };
      for (const op of r.ops) { hist.push({ html: past(st, op), op, name: callOf(st, op) }); st = M.apply(st, op, c); if (!st.ok) return false; found(st).forEach(k => seen.add(k)); }
      if (st.sys && !st.sys.pair) st.sys.shown = st.sys.rhs;
      if (!depth(st) || !M.ratio(st.rhs)) return false;
      deal(true, { task, more: { layers: st.layers, sys: st.sys, on: st.sys && !M.ready(st.sys) && r.on || 0, rx: st.rx, rhs: st.rhs, shown: st.rhs, moves: hist.length, hist, ops: r.ops, used: r.used, hinted: r.hinted, guess: r.guess, ahead: r.ahead, left: r.left, bet: r.bet, at0: r.at0 == null ? hist.length : r.at0, over: r.over || 0, was: r.was || null, t: r.t, T: r.T }, others: S => { S.g.forEach((g, k) => { if (k) Object.assign(g, (r.g || [])[k - 1]); g.open = k > 0 && seen.has(k); g.shown = g.open; }); } });
      if (Array.isArray(r.draft)) { pick.draft = true; pick.neg = !!r.draft[0]; pick.s = '' + r.draft[1]; pick.k = Math.min(+r.draft[2] || 0, S.g.length - 1); }
      noteShow(); stackShow(true);
      return true;
    } catch (e) { return false; }
  }

  // ---- the state of the table ----
  // phase: 'play' the clock runs, 'won' the lock is open, 'late' it opened by itself, 'demo' the answer is shown move by move
  // sys: the second equation of a system, or null; on: 1 while the dial works on it
  const S = { phase: 'play', layers: [], sys: null, on: 0, rx: 0, rhs: 0, shown: 0, moves: 0, hist: [], T: 1, t: 1, started: false, hinted: false, idle: 0, used: 0, full: 0, pot: 0, need: 0, left: 1, due: 0, task: null, cfg: M.cfg(0), paused: false };
  // Every unknown has a guess of its own (S.g): the number, the stake (bet) for it, fixed after at0 moves and followed by
  // over wasted ones, how much was still on (ahead), a wiped guess with its price (was). open: the moves have found it.
  // The guess for the first unknown, the only one outside of systems, is also S.guess, S.bet and so on.
  const blank = () => ({ guess: null, bet: null, at0: 0, over: 0, ahead: 0, was: null, open: false });
  S.g = [blank()]; for (const f of ['guess', 'bet', 'at0', 'over', 'ahead', 'was']) Object.defineProperty(S, f, { get: () => S.g[0][f], set: v => { S.g[0][f] = v; } });
  const lots = t => t.z != null ? 3 : t.sys ? 2 : 1, afresh = t => { S.g = Array.from({ length: lots(t) }, blank); pick.k = 0; };
  const eq = $('#eq'), sheet = $('#sheet'), dial = $('#dial'), fx = $('#fx'), body = document.body;

  // ---- sound: a few synthesised blips ----
  let ac = null;
  function wake() { if (!ac) try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { } if (ac && ac.state == 'suspended') ac.resume(); }
  function tone(f, d, type, v, to, at) {
    if (!ac || all.mute) return;
    const t = ac.currentTime + (at || 0), o = ac.createOscillator(), g = ac.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(f, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + d);
    g.gain.setValueAtTime(v || .12, t); g.gain.exponentialRampToValueAtTime(.001, t + d);
    o.connect(g).connect(ac.destination); o.start(t); o.stop(t + d + .02);
  }
  function noise(d, v) {
    if (!ac || all.mute) return;
    const n = ac.sampleRate * d | 0, b = ac.createBuffer(1, n, ac.sampleRate), a = b.getChannelData(0);
    for (let i = 0; i < n; i++) a[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2);
    const s = ac.createBufferSource(), g = ac.createGain(), f = ac.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = 900; g.gain.value = v;
    s.buffer = b; s.connect(f).connect(g).connect(ac.destination); s.start();
  }
  function hiss(d, v, f0, f1) {      // a band of noise that sweeps: things in flight
    if (!ac || all.mute) return;
    const n = ac.sampleRate * d | 0, b = ac.createBuffer(1, n, ac.sampleRate), a = b.getChannelData(0);
    for (let i = 0; i < n; i++) a[i] = (Math.random() * 2 - 1) * Math.sin(Math.PI * i / n);
    const s = ac.createBufferSource(), g = ac.createGain(), f = ac.createBiquadFilter();
    f.type = 'bandpass'; f.Q.value = 1.6; f.frequency.setValueAtTime(f0, ac.currentTime); f.frequency.exponentialRampToValueAtTime(f1, ac.currentTime + d); g.gain.value = v;
    s.buffer = b; s.connect(f).connect(g).connect(ac.destination); s.start();
  }
  const SND = {
    cancel() { tone(520, .09, 'triangle', .14); tone(780, .14, 'triangle', .14, 0, .07); },
    fuse() { tone(392, .1, 'triangle', .13); tone(588, .16, 'triangle', .13, 0, .07); },
    takeaway() { this.cancel(); },
    put() { this.suck(); tone(392, .1, 'triangle', .13); tone(494, .1, 'triangle', .13, 0, .07); tone(740, .2, 'triangle', .13, 0, .14); },
    share() { tone(520, .09, 'triangle', .14); tone(660, .1, 'triangle', .12, 0, .06); tone(780, .14, 'triangle', .12, 0, .12); },
    flip() { tone(392, .1, 'triangle', .13); tone(588, .16, 'triangle', .13, 0, .16); },
    merge() { tone(440, .1, 'triangle', .12); },
    wrap() { tone(200, .16, 'sine', .2, 120); },
    no() { tone(140, .14, 'sawtooth', .08); },
    tick() { tone(1200, .04, 'square', .05); },
    tock() { tone(760, .022, 'square', .014); },
    drop() { tone(150, .18, 'sine', .25, 70); },
    step(k) { tone(392 * Math.pow(2, k / 6), .16, 'triangle', .13); tone(784 * Math.pow(2, k / 6), .1, 'sine', .06, 0, .04); },
    pop() { noise(.18, .22); tone(900, .08, 'triangle', .08, 1500); },
    // the fanfare is longer and fuller the higher the tier
    fan(k) {
      const n = [523, 659, 784, 1047, 1319, 1568, 2093].slice(0, 3 + Math.min(4, k)), end = n.length * .085;
      n.forEach((f, i) => tone(f, .14, 'triangle', .13, 0, i * .085));
      for (const f of [n[n.length - 1], n[n.length - 1] * 1.26, n[n.length - 1] * 1.5]) tone(f, .5 + k * .09, k > 2 ? 'sawtooth' : 'triangle', k > 2 ? .045 : .07, 0, end);
      if (k > 4) tone(n[0] / 2, .9, 'sine', .16, 0, end);
    },
    whoosh() { hiss(.22, .1, 500, 2600); },
    thud(k) { tone(120 + k * 30, .16 + k * .1, 'sine', .22 + k * .1, 42); noise(.08 + k * .06, .1 + k * .1); },
    crack(k) { hiss(.16, .16, 3800, 1500); tone(1400 + k * 200, .07, 'square', .025, 500); },
    clink(k) { tone(2100 + k * 120 + Math.random() * 180, .07, 'triangle', .045); tone(3300 + Math.random() * 300, .11, 'sine', .03, 0, .012); },
    lock() { tone(660, .09, 'triangle', .14); tone(990, .2, 'triangle', .14, 0, .08); tone(180, .12, 'sine', .2, 90); },
    suck() { hiss(.3, .16, 300, 3200); tone(90, .3, 'sine', .2, 420); },
    blade() { hiss(.3, .13, 700, 5200); tone(2600, .3, 'triangle', .035, 3400, .2); tone(3900, .22, 'sine', .02, 0, .22); },
    key() { tone(900, .03, 'square', .03); },
    win() { [523, 659, 784, 1047].forEach((f, i) => tone(f, .16, 'triangle', .13, 0, i * .08)); },
    key() { tone(900, .04, 'square', .05); tone(700, .04, 'square', .05, 0, .09); tone(520, .05, 'square', .06, 0, .18); },
    clack() { noise(.06, .3); tone(1500, .05, 'square', .06, 700); tone(210, .16, 'sine', .3, 120); tone(440, .25, 'triangle', .1, 330, .1); },
  };
  const buzz = ms => { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) { } };

  // ---- the wooden table, painted once ----
  function paintWood() {
    const c = $('#wood'), dpr = Math.min(2, window.devicePixelRatio || 1), w = innerWidth, h = innerHeight, g = c.getContext('2d');
    c.width = w * dpr; c.height = h * dpr; g.scale(dpr, dpr);
    const night = document.documentElement.dataset.theme == 'night', L0 = night ? 13 : 56, S0 = night ? 38 : 44, H0 = night ? 24 : 29;      // walnut in the dark, light oak by day
    let s = 20261227; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647;
    const ph = clamp(h / 7, 84, 128);
    for (let y = -ph * rnd() * .6; y < h; y += ph) {
      g.fillStyle = `hsl(${H0 + rnd() * 6},${S0 + rnd() * 10}%,${L0 + rnd() * (night ? 5 : 9)}%)`; g.fillRect(0, y, w, ph + 1);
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
      g.fillStyle = night ? 'rgba(6,2,0,.6)' : 'rgba(70,38,12,.5)'; g.fillRect(rnd() * w, y, 1.5, ph);                                         // where two boards meet end to end
      g.fillStyle = night ? 'rgba(5,2,0,.7)' : 'rgba(70,38,12,.6)'; g.fillRect(0, y + ph - 2, w, 2);                                           // the seam below
      g.fillStyle = `rgba(255,226,180,${night ? .06 : .3})`; g.fillRect(0, y, w, 1);                                               // and its lit edge
    }
    const L = g.createRadialGradient(w / 2, h * .32, 0, w / 2, h * .42, Math.hypot(w, h) * .62);      // a lamp over the sheet
    L.addColorStop(0, `rgba(255,${night ? '190,110,.13' : '240,205,.3'})`); L.addColorStop(.42, 'rgba(255,200,130,0)'); L.addColorStop(1, night ? 'rgba(4,2,0,.7)' : 'rgba(80,42,10,.34)');
    g.fillStyle = L; g.fillRect(0, 0, w, h);
  }

  // ---- the equation as it is written on the sheet ----
  // Every unknown is a padlock with a code, and this is the only place where one is drawn. kind: which unknown it is; the
  // body tells them apart by shape as well as by colour. It has as many wheels as its number has digits, and they say "?"
  // until something is known: the guess is dialled on them, and an open lock shows its code in green (see codes). A
  // minus is no digit: it comes in front of the wheels with the guess or with the answer, and not before.
  // The shackle is .arc: it springs up when the lock is open (body.told). mini: a small still one, in the text
  const BODY = ['<rect x="7" y="47" width="86" height="62" rx="14" fill="url(#lockBody)"/>',
    '<circle cx="50" cy="76" r="38" fill="#e2293f" stroke="#8f1626" stroke-width="4"/>',
    '<path d="M27 45H73L96 77L73 109H27L4 77Z" fill="#1f9d63" stroke="#0c5a37" stroke-width="4" stroke-linejoin="round"/>'];
  const FACE = [[74, 44, 78], [62, 36, 76], [66, 38, 77]];      // the room for the wheels on each of them: width, height, middle
  function wheels(kind, chars, neg, cls) {
    const [W, H, y] = FACE[kind], n = chars.length, g = 3, m = neg ? 13 : 0, w = Math.min(H * .84, (W - m - g * (n - 1)) / n), size = Math.min(H * .86, w * 1.32); let x = 50 - (m + w * n + g * (n - 1)) / 2;
    const sign = neg ? `<path class="mn" d="M${(x + 1).toFixed(1)} ${y}h${m - 4}"/>` : ''; x += m;
    return sign + chars.map((c, i) => { const at = x + i * (w + g); return `<g class="wh ${c == '?' ? '' : cls || ''}"><rect x="${at.toFixed(1)}" y="${y - H / 2}" width="${w.toFixed(1)}" height="${H}" rx="6"/><text x="${(at + w / 2).toFixed(1)}" y="${y}" font-size="${size.toFixed(1)}">${c}</text></g>`; }).join('');
  }
  let cardOf = null;      // the task of the picture that is being drawn, when it is not the one on the table
  const drawn = (t, f) => { cardOf = t; const h = f(); cardOf = null; return h; };
  const codeOf = kind => { const t = cardOf || S.task; return t ? [t.x, t.y, t.z][kind] : null; }, digits = v => v == null ? 1 : ('' + Math.abs(v)).length;
  const lock = (mini, kind = 0) => `<span class="lock u${kind = +kind}"><svg viewBox="0 0 100 112"><g class="arc"><path d="M27 84V31C27 0 73 0 73 31V60" fill="none" stroke="#5f6675" stroke-width="15"/><path d="M27 84V31C27 0 73 0 73 31V60" fill="none" stroke="#aab1c0" stroke-width="8"/></g>${BODY[kind]}`
    + `<g class="code"${mini ? '' : ` data-k="${kind}"`}>${wheels(kind, Array(digits(codeOf(kind))).fill('?'))}</g></svg></span>`;
  for (const e of document.querySelectorAll('#veil .x')) e.outerHTML = lock(true);
  // the sign of multiplication, as the player has chosen it. Two numbers side by side always need one: 2·3 is not 23
  const mul = digit => save.mul == 1 ? '×' : save.mul == 2 && !digit ? '' : '·';
  // some locks together, 3·x. They can be tapped: x is what the tap does, see the moves with locks in model.js
  const term = (n, x, mini, y) => `<span class="term${mini || x == null ? '' : ' tap'}"${mini || x == null ? '' : ` data-x="${x}"`}>${n == 1 ? '' : `<b>${n}</b><i>${mul()}</i>`}${lock(mini, y)}</span>`;
  // ---- how much it is ----
  // Under a number stands as much as it says, in dots: every ten is a frame of ten, and past
  // twenty the frames fold into bars. What is taken away is hollow. A product is a pile: as many cards as it
  // says, one behind the other. All this is for the rounds where numbers are still learned: it fades out with large numbers and in the
  // high rounds, and it can be switched off on the pause screen.
  const amounts = () => !save.plain && S.layers.length < 5 && (S.cfg.as < 7 || ['bunch', 'both', 'over'].includes(S.cfg.kinds));
  const DOT = .021;      // how large a dot is: letter heights for a unit of the drawing
  function dots(n, mini) {
    const a = Math.abs(n); if (mini || !a || a > 50 || !amounts()) return '';
    if (!Number.isInteger(a)) {      // a part of one: a cake cut in as many pieces as it says below the line
      const [m, d] = M.ratio(a); if (m > d || d > 16) return '';
      const at = i => { const w = i / d * 2 * Math.PI; return (16 + 14 * Math.sin(w)).toFixed(2) + ' ' + (16 - 14 * Math.cos(w)).toFixed(2); }; let h = `<circle class="ring" cx="16" cy="16" r="14"/>`;
      for (let i = 0; i < d; i++) h += `<path class="${i < m ? 'cut on' : 'cut'}" d="M16 16L${at(i)}A14 14 0 0 1 ${at(i + 1)}Z"/>`;
      return `<svg class="dots cake" viewBox="0 0 32 32" style="width:.85em">${h}</svg>`;
    }
    const tens = Math.floor(a / 10), rest = a % 10, bar = tens > 2 || tens == 2 && rest, c = n < 0 ? ' class="less"' : ''; let x = 0, h = '';
    const dot = (cx, cy) => `<circle cx="${cx}" cy="${cy}" r="3.6"/>`;
    for (let t = 0; t < tens; t++) {
      if (bar) { h += `<rect class="ten" x="${x + 1}" y="1" width="8" height="24" rx="4"/>`; x += 11; }
      else { h += `<rect class="fr" x="${x + 1}" y="1" width="52" height="24" rx="5"/>`; for (let i = 0; i < 10; i++) h += dot(x + 7 + i % 5 * 10, i < 5 ? 8 : 18); x += 56; }
    }
    for (let i = 0; i < rest; i++) h += dot(x + 6 + i % 5 * 10, rest < 6 ? 13 : i < 5 ? 8 : 18);
    x += rest ? Math.min(5, rest) * 10 + 2 : 0;
    return `<svg class="dots" viewBox="0 0 ${x} 26" style="width:${(x * DOT).toFixed(2)}em"><g${c}>${h}</g></svg>`;
  }
  // and the room they need
  const room = (n, mini) => { const m = /width:([\d.]+)em/.exec(dots(n, mini)); return m ? ` style="min-width:${m[1]}em"` : ''; };
  // the thing that is multiplied, with its copies peeking out from behind it
  function pile(n, h, mini) {
    if (mini || !amounts() || n > 24) return h;
    const s = Math.min(.12, .5 / (n - 1)); let b = '';
    for (let i = n - 1; i > 0; i--) b += `<i class="pc" style="transform:translate(${(i * s).toFixed(3)}em,${(-i * s * .55).toFixed(3)}em)"></i>`;
    return `<span class="pile" style="margin-right:${((n - 1) * s).toFixed(2)}em">${b}<span class="pf">${h}</span></span>`;
  }
  function lhsHtml(L, mini, y, core) {
    const figure = i => { let j = i - 1; while (j >= 0 && L[j].k == 'd' && !save.frac) j--; return j >= 0 && (L[j].k == 'm' || L[j].k == 'r'); };      // does what is multiplied begin with a number      // y: the lock of this side is the second one. core: what stands in the middle when it is not a lock but a sum of them
    let h = core ? core.h : lock(mini, y), under = '', deepIn = false; const over = i => i ? 'aby'.includes(L[i - 1].k) : !!core;      // a product over a sum needs brackets
    L.forEach((l, i) => {
      const t = i == L.length - 1 && !mini ? ' top' : '';
      if (l.k == 'b') return h = `<span class="sh b${mini ? '' : ' join'}${t}">${l.v.map((c, j) => (j || c < 0 ? `<i>${c < 0 ? '−' : '+'}</i>` : '') + term(Math.abs(c), 0, mini)).join('')}</span>`;
      if (l.k == 'y') return h = `<span class="sh y${t}">${h}<span class="chip"><i>${l.v < 0 ? '−' : '+'}</i>${term(Math.abs(l.v), null, mini, 1)}</span></span>`;
      if (l.k == 'a' && l.v > 0 && i && L[i - 1].k == 'n') h = `<span class="sh a${t}"><span class="chip"${room(l.v, mini)}><b>${l.v}</b>${dots(l.v, mini)}</span>${h}</span>`;      // 5 − x
      else if (l.k == 'r' || l.k == 'm' && i && L[i - 1].k == 'r') {      // 12 ÷ x: one layer over the other is one card
        if (l.k == 'r') { under = h; deepIn = i > 0; }
        const v = `<span class="chip"><b>${l.v}</b>${save.frac ? '' : '<i>÷</i>'}</span>`, w = deepIn && !save.frac ? `<span class="par">${under}</span>` : under;
        h = save.frac ? `<span class="sh r d${t}">${v}<span class="bar"></span><span class="num">${w}</span></span>` : `<span class="sh r${t}">${v}${w}</span>`;
      }
      else if (l.k == 'a') h = `<span class="sh a${t}">${h}<span class="chip"${room(l.v, mini)}><i>${l.v < 0 ? '−' : '+'}</i><b>${Math.abs(l.v)}</b>${dots(l.v, mini)}</span></span>`;
      else if (l.k == 'n') h = `<span class="sh n${t}"><span class="chip"><b>−</b></span>${over(i) ? `<span class="par">${h}</span>` : h}</span>`;
      else if (l.k == 'm') h = `<span class="sh m${t}"><span class="chip"><b>${l.v}</b><i>${mul(figure(i))}</i></span>${pile(l.v, over(i) ? `<span class="par">${h}</span>` : h, mini)}</span>`;
      else if (save.frac) h = `<span class="sh d${t}"><span class="num">${h}</span><span class="bar"></span><span class="chip"><b>${l.v}</b></span></span>`;
      else h = `<span class="sh d row${t}">${over(i) ? `<span class="par">${h}</span>` : h}<span class="chip"><i>÷</i><b>${l.v}</b></span></span>`;
    });
    return `<span class="lhs">${h}</span>`;
  }
  const colOf = op => op.k == 'r' ? 'var(--rec)' : op.k == 'y' ? 'var(--box)' : op.k == 'x' || op.k == 's' ? 'var(--good)' : op.k == 'a' ? 'var(--add)' : op.k == 'n' ? 'var(--neg)' : 'var(--mul)';
  const BRACE = '<svg class="brace" viewBox="0 0 12 100" preserveAspectRatio="none"><path d="M11 1C5 1 7 12 7 30 7 44 6 49 1 50 6 51 7 56 7 70 7 88 5 99 11 99" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/></svg>';
  // y: this is the second equation of a system
  const eqHtml = (L, n, mini, rx, y) => lhsHtml(L, mini, y) + '<span class="eqs">=</span>' + (rx < 0 && n > 0 ? `<span class="rhs">${n}</span><i class="sgn">−</i>` + term(-rx, y ? null : rx, mini) : (rx ? (rx < 0 ? '<i class="sgn">−</i>' : '') + term(Math.abs(rx), y ? null : rx, mini) + (n ? `<i class="sgn">${n < 0 ? '−' : '+'}</i>` : '') : '') + `<span class="rhs"${room(n, mini || y)}>${rx ? n ? Math.abs(n) : '' : fmt(n)}${dots(n, mini || y)}</span>`);
  const sysHtml = (s, n, mini) => eqHtml(s.layers, n, mini, s.rx, 1);
  // A line of a free system: the locks of every kind and a number at either side, what is not taken away first. Every lock
  // can be tapped (.mv): it goes over to the other side, unless something stands round them (l.w): that has to go first.
  // shown: the number that still stands there while the next one flies in
  function lineHtml(l, mini) {
    const wrapped = l.w && l.w.length, some = side => M.VARS.some(z => l[side[z]]);
    const side = (at, n, s) => {
      const T = M.VARS.map((z, k) => [z, l[at[z]], k]).concat([['', n]]).filter(t => t[1]), up = T.findIndex(t => t[1] > 0); if (up > 0) T.unshift(...T.splice(up, 1));
      return T.map(([z, v, k], i) => (i || v < 0 ? `<i class="sgn">${v < 0 ? '−' : '+'}</i>` : '') + (z ? `<span class="${mini || wrapped ? 'mvs' : 'mv'}" data-z="${z}" data-side="${s}">${term(Math.abs(v), null, mini, k)}</span>` : s == 'r' ? `<span class="rhs">${Math.abs(v)}</span>` : `<b class="nn">${Math.abs(v)}</b>`)).join('');
    };
    const r = l.shown == null || some(M.RS) ? l.r : l.shown, left = side(M.LS, l.n, 'l');
    return (wrapped ? lhsHtml(l.w, mini, 0, { h: `<span class="core">${left}</span>` }) : `<span class="lhs">${left}</span>`) + '<span class="eqs">=</span>' + (some(M.RS) ? side(M.RS, r, 'r') + (r ? '' : '<span class="rhs"></span>') : `<span class="rhs">${fmt(r)}</span>`);
  }
  // with three lines every line that is not lit has a plus and a minus: they add it to the lit one or take it away. With two of them #sums does
  const SUMS = '<span class="pm"><button data-v="1" aria-label="add this line">+</button><button data-v="-1" aria-label="subtract this line">−</button></span>';
  const pairOf = t => t.sys && t.sys.pair, pairHtml = (P, mini) => `<span class="lines two${P.length > 2 ? ' three' : ''}">${BRACE}${P.map((l, i) => `<span class="ln${!mini && M.goes(P, i) ? ' ready' : ''}" data-l="${i}">${lineHtml(l, mini)}${!mini && P.length > 2 && S.cfg.sum ? SUMS : ''}</span>`).join('')}</span>`;
  // a system is two lines, the second lock above: it is found first. The line the dial works on is lit
  const allHtml = (t, mini) => { if (pairOf(t)) return pairHtml(pairOf(t), mini); const one = eqHtml(t.layers, mini ? t.rhs : S.shown, mini, t.rx); return t.sys ? `<span class="lines">${BRACE}<span class="ln${M.ready(t.sys) ? ' ready' : ''}" data-l="1">${sysHtml(t.sys, mini ? t.sys.rhs : t.sys.shown, mini)}</span><span class="ln" data-l="0">${one}</span></span>` : one; };
  const past = (st, op) => pairOf(st) ? lineHtml(pairOf(st)[op.on || 0], true) : op.on || op.k == 'y' ? sysHtml(st.sys, st.sys.rhs, true) : eqHtml(st.layers, st.rhs, true, st.rx);      // the line a move was done to, as it was
  const row = l => S.sys && eq.querySelector(`.ln[data-l="${l}"]`) || eq;
  // what a move is called. In a free system it depends on where it is made: the locks that go over, the line that is added
  function callOf(st, op) {
    const P = pairOf(st), l = P && P[op.on || 0]; if (!P || !'xs'.includes(op.k)) return opHtml(op);
    if (op.k == 's') return (op.v < 0 ? '−' : '+') + ` (${lineHtml(P[M.fromOf(op, P)], true)})`;
    const v = l[(op.side == 'r' ? M.RS : M.LS)[op.z]]; return (v < 0 ? '+' : '−') + term(Math.abs(v), null, true, M.VARS.indexOf(op.z));
  }
  const opHtml = op => op.k == 's' ? (op.v < 0 ? '−' : '+') : op.k == 'r' ? '<span class="q"><b>1</b><u></u><b>a</b></span>' : op.k == 'y' ? lock(true, 1) : op.k != 'x' ? M.opText(op) : op.v ? '−' + (op.v == 1 ? '' : op.v + mul()) + lock(true) : lock(true) + '+' + lock(true);

  function render() {
    eq.innerHTML = allHtml(S); focus(S.on);
    const hl = S.hist.slice(-4).map(h => `<div>${h.html}<em style="color:${colOf(h.op)}">${h.name || opHtml(h.op)}</em></div>`).join('');
    if ($('#hist').dataset.n != S.hist.length) { $('#hist').innerHTML = hl; $('#hist').dataset.n = S.hist.length; }
    fit(); reveal(); codes(); clockText(true); dims();
  }
  // which line the dial works on
  function focus(l) {
    const P = pairOf(S); S.on = P ? Math.min(l || 0, P.length - 1) : l && S.sys && !M.ready(S.sys) ? 1 : 0; $('#sums').classList.toggle('on', !!(P && P.length < 3 && S.cfg.sum)); $('#sums').dataset.to = S.on;
    for (const e of eq.querySelectorAll('.ln')) e.classList.toggle('on', +e.dataset.l == S.on);
  }
  // the equation takes as much of the sheet as it can
  const BASE = 54;
  function fit(smooth) {      // smooth: the letters grow or shrink to their new size instead of jumping
    const box = $('#box'), off = $('#sums').classList.contains('on') ? 46 : 0, w = box.clientWidth - 22 - off, h = box.clientHeight - 20, was = eq.style.fontSize;
    eq.style.marginLeft = off + 'px'; eq.style.transition = 'none'; eq.style.fontSize = BASE + 'px';
    const k = Math.min(1, w / eq.offsetWidth, h / eq.offsetHeight), size = Math.max(11, BASE * k).toFixed(1) + 'px';
    eq.style.fontSize = smooth ? was : size;
    void eq.offsetWidth; eq.style.transition = ''; eq.style.fontSize = size;
  }

  // ---- the joystick ----
  // Four arms round a hub: '+' up, '-' down, '*' right, '/' left. An arm is cut into rings, the smallest number next to
  // the hub, and a ring far enough out is long enough to be cut again. So there are never more than three rings and
  // every number is as large as a fingertip, however many there are. It is built from the level: an arm with no
  // numbers yet is an empty quarter of the dial.
  const ARMS = [['+', -90, 'add'], ['-', 90, 'add'], ['*', 0, 'mul'], ['/', 180, 'mul']];
  const D = { R0: 17.5, t: 27.5, n: 3, R: 100 };
  const RINGS = [[], [1], [1, 1], [1, 1, 1], [1, 1, 2], [1, 2, 2], [1, 2, 3], [2, 2, 3], [2, 3, 3]];      // how many numbers lie in each ring, from the hub out
  const SPAN = { '+': [-135, 1], '-': [135, -1], '*': [-45, 1], '/': [-135, -1] };      // where an arm begins and which way it is read: from the left to the right, or from the top down
  const nums = arm => arm == '+' || arm == '-' ? S.cfg.segs : S.cfg.primes;
  const toOp = (arm, v) => arm == 'y' ? pairOf(S) ? { k: 'y', on: v || 0 } : { k: 'y' } : arm == 's' ? v.from == null ? { k: 's', v, on: S.on } : { k: 's', v: v.v, on: S.on, from: v.from } : arm == 'x' ? v.z ? Object.assign({ k: 'x' }, v) : { k: 'x', v } : S.on ? Object.assign(dialOp(arm, v), { on: S.on }) : dialOp(arm, v);
  const dialOp = (arm, v) => arm == 'r' ? { k: 'r', v: 1 } : arm == 'n' ? { k: 'n', v: -1 } : arm == '+' ? { k: 'a', v } : arm == '-' ? { k: 'a', v: -v } : { k: arm == '*' ? 'm' : 'd', v };
  const armOf = op => 'xyrs'.includes(op.k) ? op.k : op.k == 'n' ? 'n' : op.k == 'a' ? (op.v < 0 ? '-' : '+') : op.k == 'm' ? '*' : '/';
  const segEl = (arm, v, op) => arm == 's' ? op && op.from != null ? eq.querySelector(`.ln[data-l="${op.from}"] .pm [data-v="${op.v}"]`) : $(`#sums [data-v="${v}"]`) : op && pairOf(S) && (arm == 'x' || arm == 'y') ? eq.querySelector(`.ln[data-l="${op.on || 0}"]` + (arm == 'x' ? ` .mv[data-z="${op.z}"][data-side="${op.side}"]` : '')) : arm == 'y' ? eq.querySelector('.ln.ready') : arm == 'x' ? tapOf(v) : arm == 'n' || arm == 'r' ? dial.querySelector(arm == 'n' ? '.flip' : '.rec') : dial.querySelector(`.arm[data-arm="${arm}"] .seg[data-v="${Math.abs(v)}"]`);
  const tapOf = v => { const t = eq.querySelector(`.tap[data-x="${v}"]`); return t && (t.closest('.join') || t); };      // what is tapped: a bunch is one button
  const pt = (r, a) => (r * Math.cos(a)).toFixed(2) + ' ' + (r * Math.sin(a)).toFixed(2);
  function cells(arm) {      // the numbers of an arm with their places: ring, middle and half width in degrees
    const list = nums(arm), [from, way] = SPAN[arm], res = []; let i = 0;
    RINGS[list.length].forEach((m, j) => { for (let k = 0; k < m; k++) res.push({ v: list[i++], j, a: from + way * 90 * (k + .5) / m, w: 45 / m }); });
    return res;
  }
  function sector(deg, w, r0, r1) {
    const a0 = (deg - w) * Math.PI / 180, a1 = (deg + w) * Math.PI / 180, g = 1.1, i0 = Math.asin(g / r0), i1 = Math.asin(g / r1);
    return `M${pt(r0, a0 + i0)}A${r0} ${r0} 0 0 1 ${pt(r0, a1 - i0)}L${pt(r1, a1 - i1)}A${r1} ${r1} 0 0 0 ${pt(r1, a0 + i1)}Z`;
  }
  function buildDial(fresh) {
    D.R0 = S.cfg.recip ? 20.7 : 17.5;      // two buttons in the middle need more room than one
    const c = S.cfg, n = Math.max(RINGS[c.segs.length].length, RINGS[c.primes.length].length, 2), t = Math.min(33, (100 - D.R0) / n), R = D.R0 + t * n;
    Object.assign(D, { t, n, R });
    let h = `<circle class="bezel" r="${R + 2}"/>`;
    for (const [arm, , cls] of ARMS) {
      h += `<g class="arm ${cls}" data-arm="${arm}">`;
      for (const { v, j, a, w } of cells(arm)) {      // every number wears its sign
        const r0 = D.R0 + j * t + .7, r1 = r0 + t - 1.4, rm = (r0 + r1) / 2, q = a * Math.PI / 180;
        h += `<g class="seg${fresh && fresh.includes(arm + v) ? ' new' : ''}" data-v="${v}"><path d="${sector(a, w, r0, r1)}"/><text x="${(rm * Math.cos(q)).toFixed(1)}" y="${(rm * Math.sin(q)).toFixed(1)}" font-size="${v > 9 ? 13.5 : 15}">${SIGN[arm] + v}</text></g>`;
      }
      h += '</g>';
    }
    // the hub shows the four signs; once the tasks subtract the lock it is a button of its own: ±, both sides times −1
    const half = (w, cls, text) => `<g class="hub half2 ${cls}${fresh && fresh.includes(w) ? ' new' : ''}"><path d="M${w == 'n' ? -.7 : .7} ${1.5 - D.R0}A${D.R0 - 1.5} ${D.R0 - 1.5} 0 0 ${w == 'n' ? 0 : 1} ${w == 'n' ? -.7 : .7} ${D.R0 - 1.5}Z"/>${text}</g>`;
    h += c.recip ? half('n', 'flip', '<text x="-9.7" y=".5">±</text>') + half('r', 'rec', '<text x="9.7" y="-6.3">1</text><path class="ln1" d="M5 0H14.500"/><text x="9.7" y="7.6">a</text>') + '<circle class="knob" r="9"/>'
      : c.flip ? `<g class="hub flip${fresh && fresh.includes('n') ? ' new' : ''}"><circle r="${D.R0 - 1.5}"/><text y=".5">±</text></g><circle class="knob" r="9"/>`
      : `<g class="hub"><circle r="${D.R0 - 1.5}"/>` + ARMS.map(([arm, deg]) => `<text data-arm="${arm}" class="${nums(arm).length ? '' : 'off'}" x="${(10 * Math.cos(deg * Math.PI / 180)).toFixed(1)}" y="${(10 * Math.sin(deg * Math.PI / 180)).toFixed(1)}">${SIGN[arm]}</text>`).join('') + '</g><circle class="knob" r="9"/>';
    dial.setAttribute('viewBox', `${-R - 3} ${-R - 3} ${2 * R + 6} ${2 * R + 6}`);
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
    for (const el of eq.querySelectorAll('.tap')) el.classList.toggle('dim', live && !M.apply(S, toOp('x', +el.dataset.x), S.cfg).ok);
    lean(); coach();
    if (pairOf(S)) { for (const el of eq.querySelectorAll('.ln.ready')) if (!M.apply(S, { k: 'y', on: +el.dataset.l }, S.cfg).ok) el.classList.remove('ready'); for (const el of eq.querySelectorAll('.mv')) el.classList.toggle('dim', live && !M.apply(S, mvOp(el), S.cfg).ok); if (pairOf(S).length < 3) for (const v of [1, -1]) segEl('s', v).classList.toggle('dim', live && !M.apply(S, toOp('s', v), S.cfg).ok);
      for (const el of eq.querySelectorAll('.pm button')) { const v = pmOf(el); el.classList.toggle('dim', live && v.from != S.on && !M.apply(S, toOp('s', v), S.cfg).ok); } }
    for (const w of ['n', 'r']) { const hub = segEl(w); if (hub) hub.classList.toggle('dim', live && !M.apply(S, toOp(w), S.cfg).ok); }
  }
  // Locks that stand together, x + x, are one button with a green + in it, and they lean to each other: they want to be one.
  // Until the player has done it three times by hand (save.taps), and again whenever they are stuck, a hand shows the
  // tap and what comes of it: the locks slide into 2·x and part again. At the right the hand shows that the lock is taken from both sides
  const HAND = '<svg class="hand" viewBox="0 0 64 92"><path d="M17 72h32v20H17z" fill="#3f93ff" stroke="#173c78" stroke-width="4"/><rect x="12" y="64" width="42" height="13" rx="6" fill="#fff" stroke="#173c78" stroke-width="4"/><path d="M22 10a7 7 0 0114 0v22c10-3 22 0 22 12 0 12-4 20-10 22H20C12 62 6 52 5 44c0-7 8-9 12-3l5 5z" fill="#ffcf9e" stroke="#8a4a1d" stroke-width="4" stroke-linejoin="round"/><path d="M36 33v9M45 33v9" stroke="#8a4a1d" stroke-width="3.5" stroke-linecap="round"/></svg>';
  function lean() {
    for (const j of eq.querySelectorAll('.join')) {
      j.classList.toggle('off', !!j.querySelector('.tap.dim')); const b = j.getBoundingClientRect(), em = parseFloat(getComputedStyle(j).fontSize);
      for (const e of j.children) { const q = e.getBoundingClientRect(); e.style.setProperty('--dx', ((b.left + b.width / 2 - q.left - q.width / 2) / em).toFixed(2) + 'em'); }
    }
  }
  function coach(stuck) {
    if (S.phase != 'play' || S.sys || eq.querySelector('.hand')) return;
    const done = save.taps || [0, 0], j = eq.querySelector('.join:not(.off)'), t = !j && S.rx > 0 && tapOf(S.rx);
    if (j && (stuck || done[0] < 3)) {
      const sum = S.layers.find(l => l.k == 'b').v.reduce((a, b) => a + b, 0); j.classList.add('coach');
      j.insertAdjacentHTML('beforeend', `<span class="gh">${sum < 0 ? '−' : ''}${term(Math.abs(sum), null, true)}</span>${HAND}`);
      const b = j.getBoundingClientRect(), q = j.querySelector(':scope>.term~i').getBoundingClientRect(); j.style.setProperty('--at', ((q.left + q.width / 2 - b.left) / b.width * 100).toFixed(1) + '%');      // the finger is on the sign
    } else if (t && !t.classList.contains('dim') && (stuck || done[1] < 3)) {
      const less = `<span class="takes">${opHtml(toOp('x', S.rx))}</span>`; t.classList.add('coach');
      t.insertAdjacentHTML('beforeend', less + HAND); eq.querySelector('.sh.top, .lhs').insertAdjacentHTML('beforeend', less);
    } else return;
    for (const c of eq.querySelectorAll('.gh .code,.takes .code')) c.dataset.k = 0;      // the guess is dialled on them too
    codes();
  }
  const pmOf = el => ({ v: +el.dataset.v, from: +el.closest('.ln').dataset.l });
  const mvOp = el => ({ k: 'x', z: el.dataset.z, side: el.dataset.side, on: +el.closest('.ln').dataset.l });
  // which number is under the finger: [arm, value], 'hub', or null
  function segAt(e) {
    const r = dial.getBoundingClientRect(), u = (2 * D.R + 6) / r.width, x = (e.clientX - r.left - r.width / 2) * u, y = (e.clientY - r.top - r.height / 2) * u, d = Math.hypot(x, y);
    if (d < D.R0) return ['hub', x, y];
    const a = Math.atan2(y, x) * 180 / Math.PI, arm = a > -45 && a <= 45 ? '*' : a > 45 && a <= 135 ? '-' : a > -135 && a <= -45 ? '+' : '/', rings = RINGS[nums(arm).length];
    let j = Math.floor((d - D.R0) / D.t);
    if (j >= rings.length) j = d <= D.R0 + D.t * rings.length + 14 ? rings.length - 1 : -1;      // a finger just past the rim still means the last ring
    if (j < 0) return [null, x, y];
    const [from, way] = SPAN[arm], far = ((way * (a - from)) % 360 + 360) % 360, k = clamp(Math.floor(far / 90 * rings[j]), 0, rings[j] - 1);
    return [arm, x, y, nums(arm)[rings.slice(0, j).reduce((s, m) => s + m, 0) + k]];
  }
  let hot = null, inHub = false;
  function setHot(el) { if (hot != el) { hot && hot.classList.remove('hot'); hot = el; hot && hot.classList.add('hot'); } }
  function track(e) {
    const [arm, x, y, v] = segAt(e), k = Math.min(1, (D.R - 6) / (Math.hypot(x, y) || 1));
    dial.querySelector('.knob').style.transform = `translate(${(x * k).toFixed(1)}px,${(y * k).toFixed(1)}px)`;
    if (arm != 'hub') inHub = false;      // a finger that has left the hub is choosing a number: coming back means "none"
    const mid1 = S.cfg.recip && x >= 0 ? 'r' : 'n';
    setHot(v ? segEl(arm, v) : inHub ? segEl(mid1) : null);
    return v ? [arm, v] : inHub && S.cfg.flip ? [mid1, 1] : null;
  }
  dial.addEventListener('pointerdown', e => {
    wake(); e.preventDefault();
    try { dial.setPointerCapture(e.pointerId); } catch (x) { }
    dial.classList.add('drag'); kbArm(null); inHub = true; track(e);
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
  for (const b of document.querySelectorAll('#sums button')) b.addEventListener('pointerdown', e => { e.stopPropagation(); wake(); kbArm(null); press('s', +b.dataset.v); });
  function press(arm, v) { if (S.phase == 'play' && !S.paused && !S.held) { pickMove(); doOp(toOp(arm, v)); } }

  // locks are tapped where they stand: at the right they are taken from both sides, in a bunch they are put together
  eq.addEventListener('pointerdown', e => { const j = e.target.closest('.join'), t = j ? j.querySelector('.tap') : e.target.closest('.tap'); if (t) { wake(); kbArm(null); return press('x', +t.dataset.x); }
    // in a system a line is chosen for the dial by a tap; one that says what its lock is, or that lock itself where it
    // stands in the other line, is put in its place
    const l = e.target.closest('.ln'); if (!l || S.phase != 'play' || S.paused || S.held) return;
    wake(); kbArm(null);
    if (pairOf(S)) {      // a line that says what its lock is goes to where that lock stands. In any other the first tap is for the dial, and in the lit one a lock goes over
      const n = +l.dataset.l, P = pairOf(S), m = e.target.closest('[data-z]'), b = e.target.closest('.pm button'); if (b && S.on != n) return press('s', pmOf(b));
      if (l.classList.contains('ready')) return press('y', n);
      const from = m ? P.findIndex((q, i) => i != n && M.goes(P, i) == m.dataset.z) : -1; if (from >= 0) return press('y', from);
      if (m && S.on == n && m.classList.contains('mv')) { const { z, side, on } = mvOp(m); return press('x', { z, side, on }); }
      if (S.on != n) { flush(); focus(n); dims(); keepRun(); SND.key(); } return;
    }
    if (M.ready(S.sys)) { if (l.dataset.l == 1 || e.target.closest('.lock.u1')) press('y'); return; }
    if (S.on != +l.dataset.l) { flush(); focus(+l.dataset.l); dims(); keepRun(); SND.key(); }
  });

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
  const KEYS = { '+': '+', '-': '-', '_': '-', '−': '-', '*': '*', 'x': '*', 'X': '*', 'х': '*', 'Х': '*', '×': '*', '/': '/', ':': '/', '÷': '/', ArrowUp: '+', ArrowDown: '-', ArrowRight: '*', ArrowLeft: '/' };
  const CODES = { NumpadAdd: '+', NumpadSubtract: '-', NumpadMultiply: '*', NumpadDivide: '/', Slash: '/', Minus: '-' };
  addEventListener('keydown', e => {
    if (e.metaKey || e.ctrlKey || e.altKey || S.held) return;
    if (S.naming) { if (e.key == 'Escape') nameShow(null); return; }      // a name is being typed
    wake();
    if (S.screen == 'saves' || S.screen == 'map') { if (e.key == 'Escape') pause(false); return; }
    if (S.paused) { if (e.key == ' ' || e.key == 'Enter' || e.key == 'Escape') pause(false); return; }
    if (S.phase == 'demo') { if (e.key == ' ' || e.key == 'Enter' || e.key == 'Escape') skipDemo(); return; }
    if (pick.keys) { e.preventDefault(); return pickKey(e.key); }
    if (e.key == '=' || e.key == '?' || e.key == 'g' || e.key == 'G' || e.key == 'п' || e.key == 'П') { e.preventDefault(); return pickKeys(true); }
    const arm = KEYS[e.key] || CODES[e.code];
    if (arm) { e.preventDefault(); if (kb.buf && M.typed(kb.buf, nums(kb.arm)).hit) kbCommit(); return kbArm(arm); }
    if (S.cfg.flip && /^([±~nNтТ]|F9)$/.test(e.key)) { e.preventDefault(); kbArm(null); return press('n', 1); }
    if (/^[bBиИ]$/.test(e.key) && eq.querySelector('.tap')) { e.preventDefault(); kbArm(null); return press('x', S.rx); }
    if (S.cfg.recip && /^[rRкКiI]$/.test(e.key)) { e.preventDefault(); kbArm(null); return press('r', 1); }
    if (pairOf(S) && /^[yYнН]$/.test(e.key)) { const n = pairOf(S).findIndex((l, i, P) => M.goes(P, i)); e.preventDefault(); kbArm(null); return n < 0 ? nope(eq) : press('y', n); }
    if (pairOf(S) && /^[bBиИrRкКgGпП]$/.test(e.key)) {      // b, r, g: the dark, the red or the green lock of the lit line goes over
      const z = /[bBиИ]/.test(e.key) ? 'x' : /[rRкК]/.test(e.key) ? 'y' : 'z', el = eq.querySelector(`.ln.on .mv[data-side="r"][data-z="${z}"]`) || eq.querySelector(`.ln.on .mv[data-z="${z}"]`);
      e.preventDefault(); kbArm(null); return el ? press('x', { z, side: el.dataset.side, on: S.on }) : nope(eq);
    }
    if (pairOf(S) && S.cfg.sum && /^[sSыЫaAфФ]$/.test(e.key)) { e.preventDefault(); kbArm(null); const v = /[aAфФ]/.test(e.key) ? 1 : -1, n = pairOf(S).length; return press('s', n < 3 ? v : { v, from: (S.on + 1) % n }); }      // a: add the other line (of three the next one), s: subtract it
    if (S.sys && (/^[yYнН]$/.test(e.key) || M.ready(S.sys) && /^[bBиИ]$/.test(e.key))) { e.preventDefault(); kbArm(null); return press('y'); }
    if (S.sys && e.key == 'Tab') { e.preventDefault(); kbArm(null); focus(pairOf(S) ? (S.on + 1) % pairOf(S).length : 1 - S.on); return dims(); }
    if (/^[0-9]$/.test(e.key)) { e.preventDefault(); return kbDigit(e.key); }
    if (e.key == 'Enter' || e.key == ' ') { e.preventDefault(); if (kb.buf) kbCommit(); }
    else if (e.key == 'Backspace') { clearTimeout(kb.timer); kb.buf = ''; kbShow(); }
    else if (e.key == 'Escape') kb.arm || kb.buf ? kbArm(null) : pause(true);
    else if (e.key == 'p' || e.key == 'P' || e.key == 'з' || e.key == 'З') pause(true);
  });

  // ---- things in flight ----
  const mid = el => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
  function fly(html, cls, col, from, to, ms, hue) {
    const el = document.createElement('div');
    el.className = cls; el.style.setProperty('--c', col); el.innerHTML = html; fx.appendChild(el);
    if (hue) FX.follow(el, hue);
    const a = el.animate([{ transform: `translate(${from[0]}px,${from[1]}px) scale(.7)` }, { transform: `translate(${to[0]}px,${to[1]}px) scale(1)` }], { duration: ms, easing: 'cubic-bezier(.3,.6,.3,1)', fill: 'forwards' });
    a.onfinish = () => el.remove();
    return el;
  }
  // the colours of the operations as the light show knows them, and how deep into the task the player is: 0 .. 1
  const HUE = { r: '#19c2b0', y: '#ff4a5e', x: '#48e06c', s: '#48e06c', a: '#3f93ff', m: '#ff9a2e', d: '#ff9a2e', n: '#a56bff' };
  const depth = o => M.depth(o.layers, o.rx, o.sys), deep = () => 1 - depth(S) / Math.max(1, depth(S.task));
  const spot = (on, at) => { const d = $('#dim'); if (at) { d.style.setProperty('--x', at[0] + 'px'); d.style.setProperty('--y', at[1] + 'px'); } body.classList.toggle('dark', on); };
  // the little card under the right side where the sum is done: "÷2 = 5"
  function card(at, col, label, value, bad) {
    const n = at.querySelector('.rhs').getBoundingClientRect(), el = document.createElement('div');
    el.className = 'calc' + (bad ? ' bad' : ''); el.style.setProperty('--c', col);
    el.innerHTML = `<u>${label}</u><span>=</span><b>${value}</b>`; fx.appendChild(el);
    el.style.left = clamp(n.right - el.offsetWidth + 8, 6, innerWidth - el.offsetWidth - 6) + 'px'; el.style.top = n.bottom + 4 + 'px';
    return el;
  }
  // the same sum in the line itself, when the right side is a number alone: 10, then 10 ÷2, then 10 ÷2 = 5
  function runIn(at, col, label, value) {
    const el = document.createElement('span'); el.className = 'run'; el.style.setProperty('--c', col);
    el.innerHTML = `<u>${label}</u><span class="res"><i>=</i><b>${value}</b></span>`; at.appendChild(el); at.querySelector('.rhs').style.minWidth = 0; fit(true);
    return el;
  }
  // what the move does to the quantity at the right: ÷3 lays it out in three equal rows and two of them leave, ×3 brings
  // two more like it, + and − bring dots or take them
  function lay(at, op, was, now) {
    const old = at.querySelector('.rhs .dots'), top = Math.max(was, now); if (!old || 'nr'.includes(op.k) || !Number.isInteger(was) || !Number.isInteger(now) || was <= 0 || now <= 0 || top > 48) return;
    const rows = op.k == 'a' ? 0 : op.v, per = rows ? top / rows : 10, keepN = Math.min(was, now); if (per > 24) return;
    const el = document.createElement('div'), b = old.getBoundingClientRect(), d = Math.min(9, (innerWidth * .42) / per); el.className = 'arr'; el.style.setProperty('--c', colOf(op)); el.style.width = per * d + 'px';
    for (let i = 0; i < top; i++) el.innerHTML += `<i class="${i < keepN ? '' : now > was ? 'come' : 'go'}" style="width:${d - 2}px;height:${d - 2}px;animation-delay:${rows ? Math.floor(i / per) * 60 : 0}ms"></i>`;
    fx.appendChild(el); el.style.left = clamp(b.right - per * d, 8, innerWidth - per * d - 10) + 'px'; el.style.top = b.top + 'px'; old.style.visibility = 'hidden';
    later(700, () => el.remove());
  }
  // the cards of a pile that a division takes away
  function thin(cards) {
    for (const [i, r] of cards.entries()) {
      const el = document.createElement('i'); el.className = 'pc gone'; Object.assign(el.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' }); fx.appendChild(el);
      el.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${60 + i * 26}px,${-50 - i * 14}px) rotate(${8 + i * 5}deg)`, opacity: 0 }], { duration: 420, delay: i * 40, easing: 'cubic-bezier(.3,.2,.6,1)', fill: 'both' }).onfinish = () => el.remove();
    }
  }
  const clearFx = () => { for (const t of fxTimers) clearTimeout(t); fxTimers = []; fx.textContent = ''; };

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
    clearTimeout(stepTimer); cutAt = 0;
    const due = steps; steps = [];
    for (const [, fn] of due) fn(true);
    clearFx();
  }

  // ---- one move ----
  const toldIn = (P, i, j) => { const z = M.goes(P, i), v = Math.abs(P[j][M.LS[z]] || P[j][M.RS[z]]), h = lineHtml(P[i], true).split('<span class="eqs">=</span>')[1]; return v == 1 ? h : M.VARS.some(w => P[i][M.RS[w]]) ? `${v}${mul()}(${h})` : `${v}${mul(true)}${h}`; };      // what line i says, as many times as its lock stands in line j
  const times = h => { const v = Math.abs((S.layers.find(l => l.k == 'y') || { v: 1 }).v); return v == 1 ? h : S.sys.rx ? `${v}${mul()}(${h})` : `${v}${mul(true)}${h}`; };      // three red ones are three times all that a red one is
  // a line that says what its lock is needs the dial no more: the light goes to the first line that lock stands in
  const nextLine = (P, i) => { const z = M.goes(P, i); return z ? P.findIndex((o, j) => j != i && (o[M.LS[z]] || o[M.RS[z]])) : i; };
  function doOp(op, auto) {
    flush();
    if (S.phase != (auto ? 'demo' : 'play')) return;
    const P = pairOf(S); if (S.sys && (P || op.k != 'y') && S.on != (op.on || 0)) focus(op.on);
    const li = +op.on || 0, at = row(li), arm = armOf(op), seg = segEl(arm, op.v, op), name = callOf(S, op), col = colOf(op), r = M.apply(S, op, S.cfg);
    const told = P ? op.k == 'y' && r.ok && toldIn(P, li, r.line) : op.k == 'y' && M.ready(S.sys) && times(sysHtml(S.sys, S.sys.rhs, true).split('<span class="eqs">=</span>')[1]);
    for (const el of document.querySelectorAll('#dial .hint,#dial .new,#eq .hint,#sums .hint')) el.classList.remove('hint', 'new');
    if (!r.ok) {      // the move cannot be made: say where it breaks
      nope(seg); buzz(30); FX.kick(3); FX.sparks(seg ? mid(seg) : mid(dial), ['#ff4a36', '#ff9a7a'], 10, 200);
      const n = at.querySelector(r.why == 'deep' ? '.lhs' : '.rhs'); n.classList.remove('no'); void n.offsetWidth; n.classList.add('no');
      if (r.why != 'deep' && !'xys'.includes(op.k)) {      // what the right side would have become, in red: 5 ÷ 2 is not whole, 3 − 8 is below zero
        const u = P ? P[li].r : (li ? S.sys : S).rhs, v = op.k == 'a' ? u + op.v : op.k == 'n' ? -u : op.k == 'r' ? 1 / u : op.k == 'm' ? u * op.v : u / op.v, bad = card(at, col, opHtml(op), (v < 0 ? '−' : '') + Math.abs(v).toLocaleString(undefined, { maximumFractionDigits: 2 }), true);
        setTimeout(() => bad.remove(), 800);
      }
      return;
    }
    const hue = HUE[op.k];
    S.hist.push({ html: past(S, op), op, name }); if (!auto) S.ops.push(op);
    if (!auto && op.k == 'x' && !P) { const n = save.taps = save.taps || [0, 0]; n[r.fx == 'fuse' ? 0 : 1]++; }
    if (P) { const own = 'xys'.includes(op.k); if (r.sys) { if (!own) r.sys.pair[li].shown = r.was; } else S.shown = own ? r.rhs : r.was; }
    else if (r.sys) r.sys.shown = li ? S.sys.shown : r.sys.rhs;
    S.layers = r.layers; S.rhs = r.rhs; S.rx = r.rx; S.sys = r.sys; S.on = P ? r.sys ? nextLine(r.sys.pair, r.line) : 0 : r.sys && !M.ready(r.sys) ? li : 0; S.moves++; S.idle = 0;
    if (!auto) { S.started = true; body.classList.remove('idle'); S.left = Math.min(S.left, depth(S) / depth(S.task)); if (depth(S)) { priced(); if (S.g.some((g, k) => stackNow(k) < stackN[k])) sword(); } }
    const done = !depth(S);
    if (done && !auto) S.phase = 'won';      // the clock stops with the move, not with its picture
    if (!auto) keepRun();
    const putIn = op.k == 'y', far = P && op.k == 's' ? row(M.fromOf(op, P)) : null, from = far ? mid(far) : seg ? mid(seg) : mid(dial), main = P ? row(r.line) : putIn ? eq.querySelector('.ln[data-l="0"]') : at, topChip = P ? putIn ? main.querySelector(`[data-z="${M.tells(P[li])}"]`) : op.k == 'x' ? op.side == 'l' ? at.querySelector('.rhs') : at.querySelector('.lhs') : at.querySelector('.sh.top>.chip') || at.querySelector('.lhs') : putIn ? main.querySelector('.lock.u1') : at.querySelector('.sh.top>.chip') || at.querySelector('.lock'), num = main.querySelector('.rhs');
    const lt = mid(topChip), topBox = (main.querySelector('.sh.top') || topChip).getBoundingClientRect(), nr = num.getBoundingClientRect(), own = 'xs'.includes(op.k) || putIn, label = told || name;      // own: a move with locks, the number stays as it is
    const cards = op.k == 'd' && r.fx != 'wrap' ? [...at.querySelectorAll('.pile')].slice(0, 1).flatMap(p => [...p.querySelectorAll(':scope>.pc')]).map(c => c.getBoundingClientRect()) : [];
    let calc = null, run = null; const parts = L => [L.querySelector('.sh.top>.chip'), [...L.querySelectorAll('.sh.top>:not(.chip)')].map(e => e.matches('.sh.n') ? e.lastElementChild : e)[0]], sat = r.fx == 'flip' ? parts(at).map(e => e && mid(e)) : null;
    play([
      [0, fast => {
        if (fast) return;
        if (r.fx == 'fuse' && !far) for (const e of at.querySelectorAll('.join>:not(.hand,.gh)')) e.animate([{ transform: 'none', opacity: 1 }, { transform: `translateX(${e.style.getPropertyValue('--dx') || 0})`, opacity: e.matches('.term') ? 1 : 0 }], { duration: 240, easing: 'cubic-bezier(.5,0,.9,.5)', fill: 'forwards' });      // they run into each other
        if (r.fx != 'fuse') fly(label, 'tok', col, from, lt, 240, hue);
        if (P && putIn) for (const j of r.to.slice(1)) fly(toldIn(P, li, j), 'tok', col, from, mid(row(j).querySelector(`[data-z="${M.tells(P[li])}"]`)), 240, hue);      // it goes to every line that needs it, at once
        if (!own) fly(label, 'tok', col, from, [nr.right + 26, nr.top + nr.height / 2], 240, hue);
        SND.whoosh(); FX.glow(from, hue, 46, .3); FX.sparks(from, [hue, '#fff'], 12, 260, { g: 0 });
      }],
      [240, fast => {      // the operation lands: the left side changes its shape, the right side shows the sum being done
        if (fast) return;
        render(); SND[r.fx](); buzz(8);
        const at = P ? row(r.line) : row(li), top = at.querySelector('.sh.top');
        // the deeper into the lock, the harder every layer breaks
        const k = deep(), wide = Math.max(40, topBox.width / 2);
        if (r.fx == 'wrap') { top && top.classList.add('born'); FX.gather(lt, [hue, '#fff'], 22, 130, .3); FX.shock(lt[0], lt[1], -.5, 520, hue); }
        else if (r.fx == 'fuse') { const p = mid(eq.querySelector('.lock')); eq.querySelector('.lhs').classList.add('settle'); SND.thud(k); FX.gather(p, [hue, '#fff'], 40, 170, .3); FX.shock(p[0], p[1], .7, 560, hue); FX.sparks(p, [hue, '#fff'], 34, 420); FX.kick(4); }
        else if (putIn) { at.querySelector('.lhs').classList.add('settle'); SND.thud(k); FX.gather(lt, [hue, '#fff'], 40, 170, .3); FX.shock(lt[0], lt[1], .9, 600, hue); FX.sparks(lt, [hue, '#ffe27a', '#fff'], 60, 520); FX.kick(6); }
        else if (r.fx == 'flip') {      // the two of a difference change places, one over the other
          parts(at).forEach((e, i) => { if (!e || !sat[i]) return; const q = mid(e), x = sat[i][0] - q[0], y = sat[i][1] - q[1], h = i ? 26 : -46; e.animate([{ transform: `translate(${x}px,${y}px)` }, { transform: `translate(${x * .5}px,${y + h}px) scale(1.12)` }, { transform: 'none' }], { duration: 560, easing: 'ease-in-out' }); });
          FX.sparks(lt, [hue, '#fff'], 14, 240);      // no flash: it would hide what is to be seen
        }
        else if (r.fx == 'merge') { top && top.querySelector(':scope>.chip').classList.add('bump'); FX.sparks(lt, [hue, '#fff'], 16, 280); FX.glow(lt, hue, 44, .3); FX.shock(lt[0], lt[1], .3, 420, hue); }
        else {
          at.querySelector('.lhs').classList.add('settle'); SND.crack(k); SND.thud(k);
          const c = [topBox.left + topBox.width / 2, topBox.top + topBox.height / 2];
          FX.shards(c, [hue, '#ffffff', hue], 18 + k * 16, 420 + k * 260, { r: wide }); FX.sparks(lt, [hue, '#fff', '#ffe9b0'], 34 + k * 40, 520 + k * 320);
          FX.glow(lt, hue, 52 + k * 34, .3); FX.shock(lt[0], lt[1], .75 + k * .5, 640, hue); FX.kick(4 + k * 6); FX.punch(lt, .015 + k * .025);
        }
        if (own) return;
        const now = P ? r.sys ? { rhs: r.sys.pair[li].r, rx: M.VARS.some(z => r.sys.pair[li][M.RS[z]]) } : r : li ? r.sys : r; if (cards.length) { const n = cards.length + 1; thin(cards.slice(0, n - n / op.v)); }
        if (now.rx) calc = card(at, col, label, fmt(now.rhs)); else { run = runIn(at, col, label, fmt(now.rhs)); lay(at, op, r.was, now.rhs); }
      }],
      [own ? 0 : 200, fast => { if (!fast && run) { run.classList.add('done'); SND.key(); } }],      // "= 5" is written after it
      [own ? 200 : 330, fast => {      // "= 13" flies into the number and takes its place
        if (fast) return;
        if (run) {
          const b = run.querySelector('b'), n = row(li).querySelector('.rhs'), p = mid(b), q = mid(n);
          b.animate([{ transform: 'none' }, { transform: `translate(${(p[0] + q[0]) / 2 - p[0]}px,${q[1] - p[1] - b.offsetHeight * .7}px) scale(1.15)` }, { transform: `translate(${q[0] - p[0]}px,${q[1] - p[1]}px)` }], { duration: 230, easing: 'ease-in-out', fill: 'forwards' });
          for (const el of [n, run.querySelector('u'), run.querySelector('i')]) el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 170, fill: 'forwards' });
        }
        if (!calc) return;
        const b = calc.querySelector('b'), p = mid(b), q = mid(row(li).querySelector('.rhs'));
        b.animate([{ transform: 'none' }, { transform: `translate(${q[0] - p[0]}px,${q[1] - p[1]}px) scale(1.5)` }], { duration: 190, easing: 'ease-in', fill: 'forwards' });
        calc.animate([{ background: getComputedStyle(calc).backgroundColor, boxShadow: '0 3px 10px rgba(20,8,0,.35)' }, { background: 'rgba(255,255,255,0)', boxShadow: '0 0 0 rgba(0,0,0,0)' }], { duration: 190, fill: 'forwards' });
        for (const el of calc.querySelectorAll('u,span')) el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 150, fill: 'forwards' });
      }],
      [230, fast => {
        S.shown = S.rhs; if (pairOf(S)) for (const l of S.sys.pair) delete l.shown; else if (S.sys) S.sys.shown = S.sys.rhs;
        if (calc) calc.remove();
        if (fast || own) render(); else { render(); const n = row(li).querySelector('.rhs'); n.classList.add('bump'); const p = mid(n); FX.sparks(p, [hue, '#fff'], 14, 240); FX.glow(p, hue, 40, .3); }
        if (done) auto ? endDemo() : win();
        else if (auto) demoTimer = setTimeout(demoNext, 520);
      }],
    ]);
  }

  // What comes after a round: the next one on the road that is not passed yet. From the end of a summit or a branch back to where the road
  // was left; a save that does not know the place has it after the furthest round that is passed
  function road(k) {
    const got = k => save.rd[k].best, on = k => { while (k != null && got(k)) k = M.nextOf(k); return k; };
    const n = on(M.nextOf(k)); if (n != null) return n;
    const far = on(save.way != null ? save.way : M.ROAD.reduce((a, k) => got(k) ? k : a, M.ROAD[0])); return far != null ? far : on(M.ROAD.find(k => !got(k)));
  }
  // a unit is a new thought, so its first lock has the plainest numbers there are; when it goes well the heat is back where it was (hold)
  const onset = k => { const [t, u] = M.placeOf(k); return M.TOPICS[t].units[u].rounds.every(k => { const d = save.rd[k]; return !d.best && !d.n && !d.p; }); };
  function cool(k, feel) { if (onset(k)) { save.hold = save.hold != null ? save.hold : save.heat; save.heat = M.least(k); } else { save.heat = M.warm(save.hold != null ? save.hold : save.heat, feel, k); save.hold = null; } }
  // one more answer in the round; when it finishes the round the next one is set (the last one begins again)
  function progress(gain, stars, feel) {
    const r = round(), d = save.rd[r]; d.p = save.s % 1; S.did = Math.round((d.sum + stars) / (d.n + 1));      // the stars of this very play, if it ends here
    const done = M.step(d, gain, stars), on = done ? road(r) : null, to = on != null && mine(on) ? on : r;      // a round that is not bought yet waits on the map with its price
    save.heat = save.hold != null && feel > 0 ? M.warm(save.hold, feel, r) : M.heatOf(save.heat, feel, r); save.hold = null; if (to != r) cool(to, feel);
    save.s = to + Math.min(.99, save.rd[to].p);
    return done;
  }

  // ---- the lock is open: x = the code ----
  function win() {
    const spm = S.used / Math.max(1, S.task.par), g = M.grade(S.task.par, S.moves, spm, save.pace, S.hinted), at0 = round();
    const T = [S.task.x, S.task.y, S.task.z], hit = S.g.map((g, k) => g.guess == null ? null : g.guess === T[k]), told = hit.filter(h => h != null), good = told.filter(h => h).length;
    const said = told.length > 0, right = said && good == told.length;      // every guess is paid by itself; all of them count for how the round goes on
    const tier = !good ? -1 : hooks.tier != null ? hooks.tier : M.roll(M.luck(S.cfg.level)), gain = S.g.reduce((a, g, k) => a + (hit[k] ? g.bet : 0), 0);      // exactly the rolls that stood on the sheet when the right guesses were fixed
    const feel = M.feel({ layers: depth(S.task), par: S.task.par, moves: S.moves, used: S.used, hinted: S.hinted, said, right, ahead: Math.max(...S.g.map(g => g.ahead)) });
    S.passed = progress(M.gainOf(feel, save.heat, at0), g.stars, feel) ? at0 : null; save.n++; save.lost = 0;
    if (!S.hinted) save.pace = M.paceOf(save.pace, spm);
    if (good) save.caps[tier]++;
    save.won += gain; save.last = [...save.last, gain].slice(-20); save.g += told.length; save.gok += good; S.g.forEach((g, k) => { if (hit[k]) save.deep += Math.round(g.ahead * depth(S.task)); });
    save.coins += gain; S.due = gain;      // earned now, and counted in the bar when it gets there
    save.run = null; keep(); pickEnd();
    body.classList.remove('hurry'); body.classList.add('safe');
    const num = eq.querySelector('.rhs'), b = eq.querySelector('.lock.u0'), code = fmt(S.rhs), sr = sheet.getBoundingClientRect(), at = [sr.left + sr.width / 2, sr.top + sr.height * .5];
    play([
      [120, fast => { if (!fast) fly(code, 'tok', '#1f9d49', mid(num), mid(b), 300, '#48e06c'); }],
      [260, fast => {      // the light goes down and everything is drawn into the lock
        if (fast) return;
        const c = mid(b); spot(true, c); SND.suck(); FX.gather(c, ['#48e06c', '#ffe27a', '#fff'], 60, 210, .28); FX.shock(c[0], c[1], -1.1, 700, '#9dffb8');
      }],
      [270, fast => {      // and it is open
        const c = mid(b); body.classList.add('told'); codes();
        hit.forEach((h, k) => { if (h != null) NT[k].classList.add(h ? 'ok' : 'bad'); });
        const from = ST.map((e, k) => stackAt(k)); for (const e of ST) e.classList.add('gone');
        if (fast) return;
        SND.win(); SND.thud(1); buzz([20, 40, 20]);
        FX.blink(.4, '#eafff0'); FX.shock(c[0], c[1], 1.5, 760, '#9dffb8'); FX.shock(c[0], c[1], .8, 620, '#ffd23f', .14); FX.kick(11); FX.punch(c, .06);
        FX.shine(c, '#ffe27a', Math.max(innerWidth, 420) * .62, .85, 1.3, 40);
        FX.sparks(c, ['#48e06c', '#ffe27a', '#fff', '#8dffb0'], 130, 900); FX.shards(c, PARTY, 60, 760);
        $('#stars').innerHTML = [0, 1, 2].map(i => `<b class="${i < g.stars ? '' : 'no'}" style="animation-delay:${i * .12}s">★</b>`).join('');
        for (let i = 0; i < g.stars; i++) later(120 + i * 120, () => { const s = $('#stars').children[i]; if (s) FX.sparks(mid(s), ['#ffd23f', '#fff'], 14, 260); });
        S.g.forEach((g, k) => {
          const n = g.bet == null ? stackN[k] : g.bet; if (!(n > 0)) return;
          if (hit[k]) FX.coins(from[k], at, n, { life: .5, gap: Math.min(.02, .6 / n), r: 20, each: i => SND.clink(i % 6) });      // the stake goes under the capsule
          else FX.coins(from[k], [from[k][0] - 40, innerHeight + 40], n, { life: .8, wide: 160, gap: Math.min(.015, .5 / n) });      // what was not won falls off the table
        });
        hud();
        if (S.passed != null) { const l = $('#lvl'); l.classList.remove('up'); void l.offsetWidth; l.classList.add('up'); FX.rocket(mid(l)[0], mid(l)[1] + 10, '#ffd23f', 1); }
      }],
      [1000, () => gain ? capsule(tier, at, gain) : deal()],
    ]);
  }

  // ---- the capsule: the reward for a right guess ----
  // It lands on the stake sealed and grey. Then it climbs: it takes the colour of the lowest tier and, after a pause,
  // of the next one, up to its own, each step louder than the one before. The tier is for the collection and the
  // fireworks; the coins are the stake and stay as many as they were. Then it opens, they burst out and pour into the vault.
  const TIER = ['#a9a6c4', '#49b6ff', '#b388ff', '#ffd23f', '#ff2e7a', '#5ff2d6', '#9be04a', '#fff4b8', '#f4ecff'];
  const PARTY = ['#ff2e7a', '#ffd23f', '#49b6ff', '#9be04a', '#b388ff', '#ff8a1f', '#5ff2d6', '#ffffff'];
  let fxTimers = [];
  const later = (ms, fn) => fxTimers.push(setTimeout(fn, ms));
  function capsule(tier, at, gain) {
    const big = Math.max(innerWidth, innerHeight) * .6;
    let el = null, sum = null;
    const say = html => { sum.innerHTML = html; sum.classList.remove('up'); void sum.offsetWidth; sum.classList.add('up'); };
    const list = [[200, fast => {
      if (fast) return;
      spot(true, at);
      el = document.createElement('div'); el.className = 'cap sealed'; el.style.left = at[0] + 'px'; el.style.top = at[1] + 'px';
      el.innerHTML = '<div class="halo"></div><svg viewBox="0 0 60 84"><g class="top"><path d="M6 43V30a24 24 0 0148 0v13z"/><path class="gl" d="M14 30a16 16 0 0112-15" /></g><g class="bot"><path d="M6 41v13a24 24 0 0048 0V41z"/><path class="sh2" d="M6 41v13a24 24 0 0048 0V41z"/></g><rect class="band" x="3" y="37" width="54" height="10" rx="4"/><text x="30" y="43">?</text></svg><i class="gem"></i>';
      sum = document.createElement('div'); sum.className = 'sum'; sum.style.left = at[0] + 'px'; sum.style.top = at[1] + 82 + 'px';
      fx.append(el, sum); say(`<i class="coin"></i><b>${gain}</b>`);
      el.animate([{ transform: 'translateY(-70vh) rotate(-25deg)' }, { transform: 'translateY(0) rotate(0)', offset: .6 }, { transform: 'translateY(-26px) rotate(4deg)', offset: .78 }, { transform: 'none' }], { duration: 520, easing: 'ease-in' });
      later(300, () => { SND.drop(); SND.thud(.7); buzz(15); FX.kick(9); FX.shock(at[0], at[1] + 50, .8, 600, '#ffe9c0'); FX.smoke([at[0], at[1] + 66], 9, 190); FX.sparks([at[0], at[1] + 66], ['#ffe9c0', '#fff'], 24, 420); });
    }]];
    for (let k = 0; k <= tier; k++) list.push([k ? 420 + k * 45 : 760, fast => {      // one rung of the climb
      if (fast || !el) return;
      el.classList.remove('sealed'); el.style.setProperty('--c', TIER[k]); el.style.setProperty('--t', k); el.classList.toggle('prism', k >= 5);
      el.animate([{ transform: 'scale(1)' }, { transform: `scale(${1.2 + k * .04}) rotate(${k % 2 ? 6 : -6}deg)` }, { transform: 'scale(1)' }], { duration: 300, easing: 'ease-out' });
      SND.step(k); if (k > 1) SND.thud(k / 9); buzz(10 + k * 4);
      FX.shock(at[0], at[1], .4 + k * .14, 520 + k * 40, TIER[k]); FX.kick(2 + k * 1.6); FX.punch(at, .008 + k * .006);
      FX.sparks(at, [TIER[k], '#fff', TIER[Math.max(0, k - 1)]], 30 + k * 22, 420 + k * 70); FX.glow(at, TIER[k], 90 + k * 8, .3, .35);
      FX.shine(at, TIER[k], big * (.45 + k * .07), .35 + k * .08, 2.2, 74);
      if (k >= 2) FX.blink(.1 + k * .03, TIER[k]);
      if (k >= 3) FX.rocket(innerWidth * (k % 2 ? .22 : .78), innerHeight * .2, TIER[k], k - 2, () => SND.pop());
    }]);
    list.push([560 + tier * 50, fast => {      // a breath in
      if (fast || !el) return;
      SND.suck(); FX.gather(at, [TIER[tier], '#fff'], 40 + tier * 14, 240, .3); FX.shock(at[0], at[1], -.8 - tier * .1, 700, TIER[tier]);
      el.animate([{ transform: 'none' }, { transform: 'scale(.82)' }], { duration: 280, easing: 'ease-in' });
    }]);
    list.push([280, fast => {      // and it opens
      if (fast || !el) return;
      el.classList.add('open'); SND.fan(tier); SND.thud(1); buzz([30, 30, 30 + tier * 20]);
      say(`<i class="coin"></i><b>+${gain}</b>`);
      FX.blink(.3 + tier * .06, tier > 1 ? '#ffffff' : TIER[tier]); FX.kick(9 + tier * 2); FX.punch(at, .04 + tier * .012);
      FX.shock(at[0], at[1], 1.2 + tier * .13, 760, TIER[tier]); if (tier > 1) FX.shock(at[0], at[1], .9, 600, '#ffffff', .16); if (tier > 4) FX.shock(at[0], at[1], .9, 520, TIER[tier], .34);
      FX.shine(at, TIER[tier], big * (.7 + tier * .06), .75 + tier * .06, 1.6 + tier * .35, 34);
      FX.sparks(at, [TIER[tier], '#fff', '#ffe27a'], 90 + tier * 45, 820 + tier * 60); FX.shards(at, PARTY, 40 + tier * 22, 760 + tier * 40);
      FX.coins(at, [at[0], innerHeight + 60], gain, { life: 1.1, gap: Math.min(.03, 1 / gain), wide: innerWidth * .9, up: innerHeight * .55, s: 10 });
      if (tier) FX.confetti(30 + tier * 34, PARTY);
      for (let i = 0; i < (tier >= 2 ? tier * 2 - 2 : 0); i++) later(150 + i * 220, () => FX.rocket(innerWidth * (.12 + Math.random() * .76), innerHeight * (.1 + Math.random() * .3), i % 3 ? PARTY[i % PARTY.length] : TIER[tier], 2 + tier * .7, () => { SND.pop(); FX.kick(2); }));
    }]);
    list.push([1150 + tier * 330, fast => {      // everything goes to the vault
      if (fast) return;
      vaultShow(true);
    }]);
    list.push([fxPour(gain), () => { S.due = 0; hud(); vaultHide(); deal(); }]);
    play(list);
  }

  // a tap while the capsule is on the table shortens the wait: the next step comes at once
  addEventListener('pointerdown', () => { if (S.phase == 'won' && steps.length > 1 && fx.querySelector('.cap') && !VAULT.open) { clearTimeout(stepTimer); steps[0][0] = 0; next(); } });

  // ---- the stack of coins on the sheet: what a right guess is worth now ----
  // Columns of ten while there are few. It gets lower with every move until the guess is written down, and after that
  // with every move that the shortest way does without. pot: the stack for a guess written now; bet: the one for the
  // guess there is, written after at0 moves and followed by so many wasted ones (over). need: the shortest way from here.
  const potAt = moves => M.pot(M.worth(S.task, S.cfg), S.task.par, moves), needs = () => M.solve(S.layers, S.cfg, S.rx, S.sys).length;
  function priced() {
    const now = needs(); S.pot = potAt(S.moves);
    const cost = M.detour(S.need, now);
    S.g.forEach((g, k) => { if (g.bet != null) { g.over += cost; if (g.over) g.bet = Math.min(g.bet, share(k, potAt(g.at0 + g.over))); } });
    S.need = now; for (const k of found(S)) S.g[k].open = true;
  }
  // which unknowns the moves have found so far, the first one apart (it ends the task): a line says it is a number. Such a
  // lock springs open at once, its guess is checked, and without a guess its coins are gone
  const found = st => { const P = pairOf(st); return P ? P.flatMap(l => { const z = M.tells(l); return z && z != 'x' && !M.VARS.some(v => l[M.RS[v]]) ? [M.VARS.indexOf(z)] : []; }) : st.sys && M.ready(st.sys) && !st.sys.rx ? [1] : []; };
  // the stack of a system is shared out among its unknowns, a roll for each
  const share = (k, pot) => S.g.length < 2 ? pot : Math.max(1, Math.floor((pot + S.g.length - 1 - k) / S.g.length));
  const stackNow = (k = 0) => { const g = S.g[k]; return S.phase == 'demo' || S.phase == 'late' ? 0 : g.bet != null ? g.bet : g.open ? 0 : share(k, S.pot); };
  const ST = [...document.querySelectorAll('#bet .pot')], stackN = [-1, -1, -1];
  const stackAt = (k = 0) => { const l = ST[k].querySelectorAll('i'); return l.length ? mid(l[l.length - 1]) : mid(ST[k]); };
  // The coins lie on their side in a roll, from left to right, so what a guess is worth is seen as a length. We look at the
  // roll a little from its right end: of every coin its ribbed edge is seen, of the last one the face as well. There is a gap
  // after every ten; many coins lie closer together and in more rows. An edge is never drawn thinner than THICK: when
  // there is no room for that, 2, 5 or 10 coins are drawn as one thick one (no seam between them, class m), and the length
  // still tells them coin by coin. wide: the room there is, most: rows at the most. full: how many there were at first in the
  // largest roll of the lock: all rolls keep that scale, so they can be compared, and one that is cut gets shorter
  const THICK = 3;
  function roll(n, wide, most, full) {
    if (!n) return '';
    full = Math.max(full, n); let rows = 1; while (rows < most && wide * rows / full < 3.6) rows++;
    const per = Math.ceil(full / rows / 10) * 10, long = Math.min(per, full), h = most < 2 ? 13 : most < 3 ? [20, 11][rows - 1] : [28, 19, 13, 10][rows - 1], w = +(h * .42).toFixed(1), tens = Math.ceil(long / 10) - 1, gap = Math.min(3, wide / per * .8), p = Math.min(h * .3, (wide - w - tens * gap) / long), one = [1, 2, 5, 10].find(k => p * k >= THICK) || 10;
    let out = '';
    for (let i = 0; i < n; i += per) out += `<span>${Array.from({ length: Math.min(per, n - i) }, (_, k) => `<i${k % one ? ' class="m"' : k % 10 ? '' : ' class="t"'}></i>`).join('')}</span>`;
    return `<div class="cols" style="--h:${h}px;--w:${w}px;--t:${p.toFixed(2)}px;--g:${gap.toFixed(2)}px">${out}</div>`;
  }
  function stackShow(quiet) {      // quiet: nothing is cut, and the rolls are measured anew
    const full = share(0, S.full), b0 = ST[0].querySelector('b'); b0.textContent = '0'.repeat(String(full).length); const label = b0.offsetWidth;      // one room for all rolls, from the first move to the last
    S.g.forEach((g, k) => { const n = stackNow(k); if (n) ST[k].querySelector('b').textContent = n; });
    S.g.forEach((g, k) => {
      const n = stackNow(k), el = ST[k], many = S.g.length > 1; el.classList.toggle('set', g.bet != null); el.classList.toggle('gone', !n);
      if (n == stackN[k] && !quiet) return;
            if (!quiet && n < stackN[k]) cutOff([...el.querySelectorAll('i')].slice(n), k);      // what is cut off flies away, coin by coin
      stackN[k] = n; if (!n) return;
      const wide = many ? ($('#bet').clientWidth - 8 * (S.g.length - 1)) / S.g.length - label - 10 : Math.max(40, Math.min(190, $('#bet').clientWidth - el.offsetLeft - label - 10));
      el.querySelector('.cols').outerHTML = roll(n, wide, !many ? 4 : matchMedia('(orientation:portrait) and (max-height:600px)').matches ? 1 : 2, full);
    });
  }
  // A move that costs is seen: a hand reaches in from the side with a huge sword and cuts the
  // coins off at the right end. The roll keeps its old length until the blade is there (cutAt). It holds nothing up: a new move
  // comes at once and the coins are simply gone. Once the guess is written down only a wasted move is cut.
  let cutAt = 0;
  const SWORD = '<svg viewBox="0 0 420 130"><path d="M4 64L46 38H262V88H46Z" fill="#dfe8f2" stroke="#27384d" stroke-width="5" stroke-linejoin="round"/><path d="M12 64L48 43H260V62H12Z" fill="#fff"/><path d="M58 64H258" stroke="#9fb2c8" stroke-width="5" stroke-linecap="round"/>'
    + '<rect x="256" y="14" width="22" height="100" rx="11" fill="#ffc42e" stroke="#7a4a00" stroke-width="5"/><rect x="276" y="50" width="70" height="28" fill="#8a4a1d" stroke="#4a230a" stroke-width="5"/>'
    + '<path d="M352 28h70v74h-70z" fill="#3f93ff" stroke="#173c78" stroke-width="5"/><rect x="342" y="22" width="24" height="86" rx="10" fill="#fff" stroke="#173c78" stroke-width="5"/>'
    + '<rect x="288" y="30" width="60" height="70" rx="26" fill="#ffcf9e" stroke="#8a4a1d" stroke-width="5"/><path d="M290 53h34M290 68h36M292 83h32" stroke="#8a4a1d" stroke-width="4.5" stroke-linecap="round"/><path d="M302 36q24-16 36 6" fill="#ffcf9e" stroke="#8a4a1d" stroke-width="5" stroke-linecap="round"/></svg>';
  function sword() {
    if (matchMedia('(prefers-reduced-motion:reduce)').matches) return;
    const less = S.g.map((g, k) => k).filter(k => stackNow(k) < stackN[k]), k = ST[less[0]].querySelector('.cols').getBoundingClientRect(), end = Math.min(...less.map(k => { const c = ST[k].querySelectorAll('i'); return (c[stackNow(k)] || c[c.length - 1]).getBoundingClientRect().left; })), w = Math.min(560, Math.max(210, innerWidth - end + 34)), y = k.top + k.height * .55, el = document.createElement('div');
    el.className = 'sword'; el.style.width = w + 'px'; el.style.left = innerWidth - w + 26 + 'px'; el.style.top = y - w * .155 + 'px'; el.innerHTML = SWORD; fx.appendChild(el);
    el.animate([{ transform: 'translateX(105%) rotate(58deg)', easing: 'cubic-bezier(.2,.8,.4,1)' }, { transform: 'translateX(4%) rotate(46deg)', offset: .3, easing: 'cubic-bezier(.7,0,.9,.6)' }, { transform: 'translateX(0) rotate(0deg)', offset: .46, easing: 'linear' }, { transform: 'translateX(0) rotate(-15deg)', offset: .56, easing: 'ease-out' }, { transform: 'translateX(2%) rotate(-17deg)', offset: .72, easing: 'ease-in' }, { transform: 'translateX(108%) rotate(-4deg)' }], { duration: 620, delay: 190, fill: 'both' }).onfinish = () => el.remove();      // the layer breaks first, then the stack
    cutAt = performance.now() + 190 + 620 * .46; later(190, () => SND.blade());
  }
  function cutOff(coins, k) {
    const at = coins.map(c => c.getBoundingClientRect()), a = stackAt(k);
    coins.forEach((c, i) => {
      const r = at[i], el = document.createElement('i'), s = getComputedStyle(c); el.className = 'chop';
      Object.assign(el.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px', background: s.background, borderRadius: s.borderRadius }); fx.appendChild(el);
      const dx = 10 + (Math.random() - .55) * innerWidth * .5, up = 14 + Math.random() * 70, spin = (Math.random() - .5) * 700;      // pushed aside by the blade, then down off the table
      el.animate([{ transform: 'none', easing: 'cubic-bezier(.1,.7,.5,1)' }, { transform: `translate(${dx * .45}px,${-up}px) rotate(${spin * .4}deg)`, offset: .34, easing: 'cubic-bezier(.5,0,.9,.6)' }, { transform: `translate(${dx}px,${innerHeight - r.top + 40}px) rotate(${spin}deg)` }], { duration: 640 + Math.random() * 260, fill: 'forwards' }).onfinish = () => el.remove();
    });
    SND.clink(-6); SND.crack(0); FX.sparks(a, ['#ffd23f', '#fff', '#cfe2ff'], 26, 380, { life: [.2, .5] }); FX.kick(3);
  }
  function melt() {
    if (S.phase != 'play') return;
    if (performance.now() >= cutAt) stackShow();
  }

  // ---- the vault: all the coins there are ----
  const fxPour = gain => 1500 + Math.min(1500, 250 + gain * 60);
  function vaultShow(auto) {      // auto: the prize is pouring in; otherwise the player came to look
    $('#shelf').innerHTML = shelf(); $('#stat').innerHTML = auto ? '' : stat(); let last = 0;
    VAULT.show(purse(save), auto ? S.due : 0, { land(k) { $('#vn').textContent = k.toLocaleString('ru'); const now = performance.now(); if (auto && k && now - last > 45) { last = now; SND.clink(k % 7); } }, done: () => { if (auto) { FX.kick(4); SND.merge(); } } });
  }
  function vaultHide() { if (VAULT.open) VAULT.hide(); }
  $('#vault').addEventListener('pointerdown', () => { wake(); if (S.phase == 'play') pause(false); else flush(); });

  // ---- the guess: what is the code? ----
  // A yellow note on the sheet and, right under it, its own yellow keys: ten digits, an eraser and a tick (and a minus,
  // once the round has numbers below zero). They are always there and always live, next to the dial. What is typed
  // stands on the note as a draft; the tick writes it down and stops the stack, and so does the next move, so a guess
  // is never forgotten. At a real keyboard the digits are moves, so there "=" turns them to the note until Enter.
  // The guess opens nothing: the answer is still found by the moves, and only then the note is checked.
  // In a system every unknown has a note with its own roll, all of them side by side; a tap on a note says where the keys
  // write (pick.k), and after the tick the next empty one is taken.
  const pick = { keys: false, draft: false, neg: false, s: '', fresh: false, at: 0, k: 0 }, NT = [...document.querySelectorAll('#bet .nt')], keysEl = $('#keys'), gNow = () => S.g[pick.k];
  const shake = k => { const e = NT[k]; e.classList.remove('no'); void e.offsetWidth; e.classList.add('no'); SND.no(); };
  function noteShow() {
    const d = pick.draft, T = [S.task.x, S.task.y, S.task.z]; body.classList.toggle('multi', S.g.length > 1); $('#bet').dataset.n = S.g.length;
    S.g.forEach((g, k) => {
      const e = NT[k], on = d && k == pick.k, free = g.open && g.guess == null, val = free ? T[k] : g.guess, v = on ? pick.s : val == null ? '' : '' + Math.abs(val), n = digits(codeOf(k));      // a box for every digit of the answer
      e.querySelector('b').innerHTML = ((on ? pick.neg : val < 0) ? '−' : '') + [...v.padEnd(n, '?')].map((c, i) => `<i class="${c != '?' ? '' : on && i == v.length ? 'no now' : 'no'}">${c}</i>`).join('');
      e.querySelector('.lock').outerHTML = lock(true, k);
      e.classList.toggle('set', on || val != null); e.classList.toggle('draft', on); e.classList.toggle('sel', k == pick.k && !g.open); e.classList.toggle('found', free);
      e.classList.toggle('ok', g.open && g.guess === T[k]); e.classList.toggle('bad', g.open && g.guess != null && g.guess !== T[k]);
    });
    if (eq.firstChild) codes();
    keysEl.classList.toggle('pos', !S.cfg.minus); keysEl.classList.toggle('draft', d);
    keysEl.querySelector('[data-k=neg]').classList.toggle('on', d && pick.neg);
  }
  function pickEnd() { pick.draft = false; pickKeys(false); }      // what was typed is dropped
  function pickKeys(on) { on = on && S.phase == 'play'; pick.keys = on; if (on) kbArm(null); body.classList.toggle('picking', on); }
  const short = () => !!pick.s && pick.s.length < digits(codeOf(pick.k));      // a box is still empty
  function pickOk(any) {      // a tick on an empty note wipes the guess, on a half-filled one it does nothing yet
    if (!pick.draft) return pickKeys(false);
    if (!any && short()) return shake(pick.k);
    const k = pick.k, g = S.g[k], e = NT[k], old = g.guess;
    g.guess = pick.s == '' ? null : pick.neg && +pick.s ? -pick.s : +pick.s;
    pickEnd(); if (g.guess != null) onward(); noteShow(); SND.merge(); S.idle = 0;
    e.classList.remove('up'); void e.offsetWidth; e.classList.add('up');
    if (g.guess === old) return;
    // the stake is what the stack is worth at this moment; a guess that is changed later is priced anew. The same number
    // written again is no change, not even when it was wiped in between: it keeps its price
    if (g.guess == null) g.was = [old, g.ahead, g.bet];
    const same = g.was && g.guess === g.was[0];
    g.ahead = g.guess == null ? 0 : same ? g.was[1] : S.left; g.bet = g.guess == null ? null : same ? g.was[2] : share(k, S.pot);
    if (g.guess != null && !same) { g.at0 = S.moves; g.over = 0; }
    if (g.guess != null) g.was = null;
    stackShow(true); keepRun();
    if (g.bet == null) return;
    const p = stackAt(k), n = mid(e); SND.lock(); buzz(20);
    FX.gather(p, ['#ffd23f', '#fff'], 26, 90, .3); FX.shock(p[0], p[1], .55, 520, '#ffd23f'); FX.sparks(n, ['#ffe36b', '#fff'], 22, 320); FX.glow(p, '#ffd23f', 70, .45); FX.kick(3);
  }
  // the keys go on to the next unknown that has neither a guess nor an answer yet; if there is none they stay
  function onward() { const n = S.g.length; for (let i = 1; i < n; i++) { const k = (pick.k + i) % n; if (S.g[k].guess == null && !S.g[k].open) { pick.k = k; return; } } if (gNow().open) pick.k = Math.max(0, S.g.findIndex(g => !g.open)); }
  // a lock that the moves have found: it springs open, and its note is checked
  function reveal() {
    if (S.phase != 'play') return;
    S.g.forEach((g, k) => {
      if (!g.open || g.shown) return; g.shown = true;
      if (pick.k == k) { pickEnd(); onward(); } noteShow();
      const right = g.guess != null && NT[k].classList.contains('ok'); SND.clack(); if (right) SND.lock(); buzz(20);
      for (const e of eq.querySelectorAll('.lock.u' + k)) { const c = mid(e); FX.sparks(c, ['#48e06c', '#ffe27a', '#fff'], 30, 340); FX.shock(c[0], c[1], .45, 460, '#9dffb8'); }
      const n = mid(NT[k]); if (g.guess != null) FX.sparks(n, right ? ['#48e06c', '#fff'] : ['#d5352b', '#fff'], 24, 300);
    });
  }
  function pickMove() {      // a move is made while something is typed: it counts, at the price before the move
    if (!pick.draft) return;
    if (pick.s && !short()) pickOk(); else { pickEnd(); noteShow(); }
  }
  function pickDo(k) {      // one key of the note
    if (S.phase != 'play' || S.paused || S.held) return;
    const b = keysEl.querySelector(`[data-k="${k}"]`); if (b) { b.classList.add('hit'); setTimeout(() => b.classList.remove('hit'), 110); }
    if (k == 'ok') return pickOk();
    if (k == 'bye') { pickEnd(); return noteShow(); }
    if (k == 'neg' && !S.cfg.minus) return;
    if (gNow().open) return shake(pick.k);
    if (!pick.draft) { const g = gNow().guess; pick.draft = pick.fresh = true; pick.neg = g < 0; pick.s = g == null ? '' : '' + Math.abs(g); }
    pick.at = performance.now(); S.idle = 0;
    if (k == 'neg') pick.neg = !pick.neg;
    else if (k == 'del') { if (pick.s) pick.s = pick.s.slice(0, -1); else pick.neg = false; pick.fresh = false; }
    else {
      if (pick.fresh && pick.s) { pick.s = ''; pick.neg = false; }      // the first digit writes over the old guess
      if (pick.s == '0') pick.s = '';
      if (pick.s.length >= digits(codeOf(pick.k))) pick.s = '';      // all the boxes are full: it begins again
      pick.s += k; pick.fresh = false;
    }
    noteShow(); SND.key();
  }
  function pickKey(key) {
    const k = /^[0-9]$/.test(key) ? key : { Enter: 'ok', '=': 'ok', Escape: 'bye', Backspace: 'del', Delete: 'del', '-': 'neg', '−': 'neg' }[key];
    if (k) pickDo(k);
  }
  keysEl.addEventListener('pointerdown', e => { const b = e.target.closest('[data-k]'); if (!b) return; e.preventDefault(); wake(); pickDo(b.dataset.k); });
  // a tap on a note says that the keys write there, and shows where they are. What was typed on another one is kept if it is a whole code
  NT.forEach((el, k) => el.addEventListener('pointerdown', e => {
    wake(); e.stopPropagation(); if (S.phase != 'play' || S.paused) return skipDemo(); if (S.g[k].open) return shake(k);
    if (k != pick.k) { pickMove(); pick.k = k; noteShow(); SND.key(); }
    keysEl.classList.remove('look'); void keysEl.offsetWidth; keysEl.classList.add('look');
  }));

  // ---- the time ran out ----
  // Nothing bursts: the lock opens by itself and shows the number. The coins that could be won fall off the table
  function late() {
    flush();
    S.phase = 'late'; S.t = 0; pickEnd(); noteShow();
    progress(M.LATE, 0, M.EASIER); save.lost++; save.run = null; keep();
    const at = mid(eq.querySelector('.lock')), coins = S.g.map((g, k) => stackAt(k)), lost = [...stackN];
    body.classList.remove('hurry'); hud(); SND.key();
    // the wheels turn to the right digits by themselves, one after the other, and then the lock springs open
    const n = Math.max(...[...eq.querySelectorAll('.lock')].map(e => e.querySelectorAll('.wh').length)), TURN = 420; S.turned = 0; codes();
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 6; k++) later(220 + i * TURN + k * 50, () => { for (const c of eq.querySelectorAll('.code')) { const t = c.querySelectorAll('.wh text')[i]; if (t) t.textContent = Math.floor(Math.random() * 10); } if (k % 2 == 0) SND.tick(); });
      later(220 + i * TURN + 300, () => { S.turned = i + 1; codes(); SND.key(); buzz(12); });
    }
    later(300 + n * TURN, () => {
      body.classList.add('told', 'idle'); codes(); SND.clack(); buzz([20, 40, 20]); stackShow(true);
      FX.shock(at[0], at[1], .6, 620, '#cfd6e6'); FX.sparks([at[0], at[1] - 14], ['#cfd6e6', '#fff', '#48e06c'], 34, 340); FX.kick(4);
      coins.forEach((c, k) => { if (lost[k] > 0) FX.coins(c, [c[0] - 40, innerHeight + 60], lost[k], { life: .9, wide: 160, gap: Math.min(.015, .5 / lost[k]), s: 11 }); });
    });
    play([[1700 + n * TURN, () => demo()]]);
  }
  // What the wheels say: the code when the lock is open (as far as they have turned, when it opens by itself), or else
  // the guess, also while it is typed. A guess that has another number of digits does not go on them
  function codes() {
    const told = body.classList.contains('told');
    for (const e of eq.querySelectorAll('.code')) {
      const kind = +e.dataset.k, v = codeOf(kind), n = digits(v), late = S.phase == 'late' && !told, g = S.g[kind] || blank(), done = told || g.open && g.shown; let s = '', neg = false, cls = '';
      e.closest('.lock').classList.toggle('open', done);
      if (done || late) { s = ('' + Math.abs(v)).slice(0, done ? n : S.turned); neg = v < 0 && !!s; cls = 'open'; }
      else {
        const on = pick.draft && pick.k == kind, [a, b] = on ? [pick.s, pick.neg] : g.guess == null ? ['', false] : ['' + Math.abs(g.guess), g.guess < 0];
        if (a.length <= n) { s = a; neg = b; cls = on ? 'typed' : 'set'; }
      }
      const h = wheels(kind, [...s.padEnd(n, '?')], neg, cls); if (e.innerHTML != h) e.innerHTML = h;
    }
  }
  // then the same task opens by itself, move by move, the way it is done
  const twoOf = t => { body.classList.toggle('tri', !!(pairOf(t) && pairOf(t).length > 2)); S.sys = M.copySys(t.sys) || null; if (S.sys) S.sys.shown = S.sys.rhs; S.on = S.sys && !pairOf(S) && !M.ready(S.sys) ? 1 : 0; };      // the second equation of a task as it begins
  let demoQ = [], demoTimer = 0;
  function demo() {
    S.phase = 'demo'; S.layers = M.clone(S.task.layers); S.rx = S.task.rx || 0; S.rhs = S.shown = S.task.rhs; S.hist = []; twoOf(S.task);
    sheet.classList.add('demo'); body.classList.add('demo-on', 'idle'); kbArm(null); stackShow(true);
    render();
    demoQ = M.solve(S.layers, S.cfg, S.rx, S.sys);
    demoTimer = setTimeout(demoNext, 900);
  }
  function demoNext() {
    const op = demoQ.shift();
    if (S.phase != 'demo' || !op) return;
    if (S.sys && (pairOf(S) || op.k != 'y')) focus(op.on);
    const seg = segEl(armOf(op), op.v, op);
    if (seg) { seg.classList.add('hot'); setTimeout(() => seg.classList.remove('hot'), 320); }
    doOp(op, true);
  }
  function endDemo() {
    body.classList.add('safe');
    SND.cancel(); const c = mid(eq.querySelector('.lock')); FX.sparks(c, ['#48e06c', '#fff'], 40, 420); FX.shock(c[0], c[1], .7, 560, '#9dffb8');
    demoTimer = setTimeout(deal, 1300);
  }
  function skipDemo() { if (S.phase == 'demo') { clearTimeout(demoTimer); steps = []; clearTimeout(stepTimer); clearFx(); deal(); } }
  sheet.addEventListener('pointerdown', () => { wake(); skipDemo(); });

  // ---- the next lock ----
  let lastText = '', dealTimer = 0;
  // Between two locks: a round that is finished opens the map, and so does running out of time twice in a row, with the round before
  // lit up. It is an offer: the player stays where they are by tapping their own round.
  function lower(k) { do k = M.prevOf(k); while (k != null && !mine(k)); return k; }      // the open round before this one
  function after() {
    const done = S.passed, r = round(); S.passed = null;
    if (done != null) pause(true, 'map', { done });
    else if (save.lost > 1 && lower(r) != null) { save.lost = 0; keep(); pause(true, 'map', { ease: lower(r) }); }
  }
  function deal(first, kept) {      // kept: a lock from before a reload, see resume()
    flush();
    const level = round(), old = S.cfg, c = M.cfg(level);
    let task = kept && kept.task;
    for (let i = 0; i < 6 && !kept; i++) { task = M.make(level, null, Math.max(M.least(level), save.heat)); if (M.say(task) != lastText) break; }
    lastText = M.say(task);
    const set = () => {
      afresh(task); Object.assign(S, { phase: 'play', task, cfg: c, layers: M.clone(task.layers), rx: task.rx || 0, rhs: task.rhs, shown: task.rhs, moves: 0, hist: [], ops: [], hinted: false, idle: 0, used: 0, started: true, left: 1, due: 0 });
      S.T = S.t = M.clock(task.par, save.n < 3 ? 0 : save.pace);      // minutes, fitted to this player's own pace
      twoOf(task); S.full = S.pot = M.stake(M.worth(task, c));
      if (kept) { Object.assign(S, kept.more); kept.others(S); S.pot = potAt(S.moves); }
      S.need = needs();
      body.classList.remove('safe', 'told', 'hurry', 'demo-on', 'idle'); sheet.classList.remove('demo'); spot(false); FX.dark(); vaultHide();
      $('#stars').innerHTML = ''; pickEnd(); noteShow(); stackShow(true);      // the notes first: the rolls take the room they leave
      if (first || c.level != old.level) {
        const fresh = first ? null : c.segs.filter(v => !old.segs.includes(v)).flatMap(v => ['+' + v, '-' + v]).concat(c.primes.filter(v => !old.primes.includes(v)).flatMap(v => ['*' + v, '/' + v]), c.flip && !old.flip ? ['n'] : [], c.recip && !old.recip ? ['r'] : []);
        kb.arm = null; kb.buf = ''; buildDial(fresh);
      }
      $('#hist').dataset.n = -1; hud(); render(); keepRun();
    };
    clearTimeout(dealTimer);
    if (first) { sheet.classList.remove('out'); return set(); }
    sheet.classList.add('out');
    dealTimer = setTimeout(() => {
      set(); after(); offer(); sheet.classList.remove('out'); sheet.classList.add('in'); void sheet.offsetWidth; sheet.classList.remove('in');
    }, 270);
  }

  // ---- the clock, the nudges ----
  let lastSec = -1;
  function clockText(force) {
    const sec = Math.ceil(S.t);
    if (!force && sec == lastSec) return;
    if (S.phase == 'play' || S.phase == 'late') $('#clk').innerHTML = Math.floor(sec / 60) + '<i>:</i>' + ('' + sec % 60).padStart(2, '0');
    if (!force && S.phase == 'play' && S.started && !S.paused && sec > 0) {      // it ticks every second, louder at the end, 
      sec <= 10 ? SND.tick() : SND.tock();
      if (sec <= 10) { const c = mid(eq.querySelector('.lock')); FX.shock(c[0], c[1], .3, 420, '#ffb04a'); }
    }
    if (!force && sec != lastSec) keepRun();
    lastSec = sec;
  }
  const one = v => v >= 100 ? Math.round(v).toLocaleString('ru') : (Math.round(v * 10) / 10).toLocaleString(RU ? 'ru' : 'en');
  const avg = o => o.n ? o.won / o.n : 0;      // coins for a lock, on average
  function stat() {
    if (!save.n) return '';
    const L = save.last, top = Math.max(...L, 1), c = '<i class="coin"></i>', t = (a, b) => RU ? a : b;
    const box = (v, name) => `<div><b>${v}</b><small>${name}</small></div>`;
    return box(one(avg(save)) + c, t('за замок в среднем', 'for a lock, on average'))
      + (L.length > 1 ? `<div><span class="bars">${L.map(v => `<i style="height:${Math.max(6, 100 * v / top)}%"></i>`).join('')}</span><small>${t('последние ' + L.length + ': ', 'last ' + L.length + ': ')}${one(L.reduce((a, b) => a + b) / L.length)}</small></div>` : '')
      + (save.g ? box(Math.round(100 * save.gok / save.g) + '%', t(`верно: ${save.gok} из ${save.g}`, `guesses right: ${save.gok} of ${save.g}`)) : '')
      + (save.gok ? box(one(save.deep / save.gok), t('слоёв при догадке', 'layers still on at a guess')) : '');
  }
  const shelf = () => save.caps.map((n, k) => `<span class="${n ? '' : 'none'}${k >= 5 ? ' prism' : ''}" style="--c:${TIER[k]}"><i class="gem"></i><b>${n || ''}</b></span>`).join('');
  function hud() {
    $('#bagn').textContent = (purse(save) - S.due).toLocaleString('ru'); $('#lvl').classList.toggle('can', !!near());      // coins just won are not there yet: they are still to fly
    $('#lvn').textContent = M.nameOf(round());
    $('#lvp').style.width = ((save.s % 1) * 100).toFixed(0) + '%';
    $('#snd').classList.toggle('off', !!all.mute);
  }
  let last = 0;
  function frame(now) {
    const dt = Math.min(.1, (now - last) / 1000 || 0); last = now;
    if (S.phase == 'play' && !S.paused && !S.held) {
      if (S.started) { S.t -= dt; if (S.t <= 0) late(); else melt(); }
      S.idle += dt;
      if (!pick.draft || now - pick.at > 4000) S.used += dt;      // the time this answer takes; choosing the digits of a guess is not counted
      // stuck: first the outer layer stirs, then the number that takes it off lights up (and the stars are fewer)
      const fresh = save.n < 2 || save.hold != null, usual = save.pace || 8, a = fresh ? 6 : Math.max(10, usual * 2.5), b = fresh ? 12 : Math.max(20, usual * 5);
      if (S.phase == 'play' && S.idle > a) { const top = S.sys && (M.ready(S.sys) || pairOf(S)) ? eq.querySelector('.ln.ready') || eq.querySelector('.ln.on .mv:not(.dim)') : S.sys ? row(1).querySelector('.sh.top') : (S.rx || S.layers.length && S.layers[S.layers.length - 1].k == 'b') && tapOf(S.rx) || eq.querySelector('.sh.top'); if (top && !top.querySelector('.hand')) top.classList.add('nudge'); if (top && top.matches('.join,.tap')) coach(true); }
      if (S.phase == 'play' && S.idle > b && !document.querySelector('#dial .hint,#sums .hint,#eq .hint')) {
        const op = M.solve(S.layers, S.cfg, S.rx, S.sys)[0]; if (op && (pairOf(S) ? S.on != (op.on || 0) : op.on && !S.on)) { focus(op.on); dims(); }
        const el = op && segEl(armOf(op), op.v, op);
        if (el) { el.classList.add('hint'); S.hinted = save.hold == null; }      // at the first lock of a new thought the clue is free
      }
    }
    const k = S.phase == 'demo' ? 1 : clamp(S.t / S.T, 0, 1);
    $('#time u').style.transform = `scaleX(${k.toFixed(4)})`;
    body.classList.toggle('hurry', S.phase == 'play' && S.started && S.t <= 10);
    clockText(false);
    requestAnimationFrame(frame);
  }

  // The game stands still while one of its screens is over it: 'veil' (the pause), 'vault', 'map' (topics and rounds), 'saves'.
  function pause(on, what, how) {
    if (on && S.phase != 'play') return;
    if (on) pickKeys(false);
    const w = S.screen = on ? what || 'veil' : '';
    S.paused = on; last = performance.now(); nameShow(null);
    for (const id of ['veil', 'map', 'saves']) $('#' + id).classList.toggle('on', w == id);
    if (w == 'veil') $('#who').innerHTML = face(all.cur) + `<b>${esc(nameOf(all.cur))}</b>`;
    if (w == 'map') mapShow(how || {});
    if (w == 'saves') savesShow();
    w == 'vault' ? vaultShow(false) : vaultHide();
  }

  // ---- the map ----
  // Two screens for the four floors of the tree. On the first one every section is a field of its own colour with its topics in
  // it, lines show what grows out of what, and under each topic there is a strip for every unit, filled as its rounds are
  // passed. Inside a topic its units one under another, each a new thought, with its rounds: numbered sheets with an example of their own
  // difficulty and the buttons that are new in them. The first round of a topic is open, the others are bought with the coins that were won:
  // on a locked one the example is there to choose by, and its price. Below on both screens is one large button: what comes next. A round
  // is a run of locks of one kind; within it the clock and the size of the numbers follow the player, and when it is
  // finished the next one on the road is set (nextOf in model.js).
  const stars3 = n => [1, 2, 3].map(i => `<i class="${i <= n ? 'on' : ''}">★</i>`).join('');
  const HUES = [212, 266, 150, 350, 38], say = o => RU ? o.ru : o.en, titleOf = t => say(M.TOPICS[t]), hue = t => HUES[M.TOPICS[t].sec];
  const got = ks => ks.reduce((a, k) => a + save.rd[k].best, 0), sample = (k, first) => { const t = first ? simple(k) : shown(k); return `<span class="pv"><span class="pe">${drawn(t, () => allHtml(t, true))}</span></span>`; };
  // A topic is known by the plainest example of its first round. The example of a round is as hard as the round will be: the first round of a unit nobody has played in yet shows a plain one, as it will begin
  const plain = {}, shown = k => onset(k) && !M.placeOf(k)[2] ? simple(k) : M.SHOW[k], simple = k => { let v = 7 + k * 37; for (let i = 0; i < 20 && !(plain[k] && Math.abs(plain[k].x) > 1); i++) plain[k] = M.make(k, () => (v = v * 16807 % 2147483647) / 2147483647, M.least(k)); return plain[k]; };
  const newIn = k => drawn({}, () => novel(k));
  function novel(k) {      // the buttons and the signs that no earlier round had
    const ch = (k, v) => `<em class="${k}">${v}</em>`, c = M.cfg(k), b = M.ORDER.slice(0, M.ORDER.indexOf(k)).map(M.cfg), not = (f, v) => !b.some(o => f(o).includes(v)), first = f => f(c) && !b.some(f), B = lock(true), Y = lock(true, 1);
    return c.segs.filter(v => not(o => o.segs, v)).map(v => ch('a', '±' + v)).concat(c.primes.filter(v => not(o => o.primes, v)).map(v => ch('m', '×' + v)), first(o => o.flip) ? ch('n', '±') : [], first(o => o.recip) ? ch('r', '1/a') : [],
      c.kinds == 'bunch' ? ch('x', B + (c.less ? '−' : '+') + B) : first(o => o.box) ? ch('y', '2' + mul() + '(' + B + '+' + Y + ')') : c.kinds == 'trio' ? c.shape == 'steps' || c.sum ? ch('y', c.sum ? '{ + −' : B + Y + lock(true, 2)) : [] : c.kinds == 'pair' ? ch('y', c.sum ? (c.sum > 1 ? '×2 ' : '') + '{ + −' : B + '⇄' + Y) : c.kinds == 'both' ? ch('x', B + '=' + B) : c.kinds == 'sys' ? ch('y', Y + '= 5') : c.wrap ? ch('y', '2' + mul() + '(' + B + '+' + Y + ')') : c.many ? ch('y', '3' + mul() + Y) : c.kinds == 'put' ? ch('y', Y + '=' + B) : []).join('');
  }
  const money = n => `<i class="coin"></i>${n.toLocaleString('ru')}`;
  const near = () => { const r = round(), [t, u, i] = M.placeOf(r), n = road(r); return M.TOPICS[t].units[u].rounds.slice(i + 1).concat(n == null ? [] : n).some(k => !mine(k) && M.price(k) <= purse(save) - S.due); };      // is there a round further on that the coins are enough for
  let wish = null;      // the locked round that was tapped once: it asks if it is to be bought
  const priceHtml = k => { const p = M.price(k), left = purse(save); return `<span class="price"><b>${money(p)}</b>${k === wish ? left >= p ? `<u>${RU ? 'Открыть' : 'Open'}</u>` : `<small>${RU ? 'ещё' : 'more:'} ${money(p - left)}</small>` : ''}</span>`; };
  function tapPrice(k, card) {      // the first tap asks, the second one pays
    const p = M.price(k), left = purse(save), from = mid($('#mcoins .coin'));
    if (left < p || k !== wish) { wish = k; for (const c of document.querySelectorAll('#map .lkd[data-r]')) { const n = +c.dataset.r; c.classList.toggle('ask', n === k && left >= p); c.querySelector('.price').outerHTML = priceHtml(n); } if (left < p) { nope(card); return; } return SND.key(); }
    wish = null; save.own[k] = p; keep(); hud(); $('#mcoins b').textContent = purse(save).toLocaleString('ru');
    card.classList.remove('ask'); card.classList.add('opening'); const n = Math.min(p, 40), to = mid(card.querySelector('.price .coin'));
    FX.coins(from, to, n, { life: .5, gap: .45 / n, r: 16, s: 8, each: i => SND.clink(i % 7) });
    later(780, () => { if (S.screen != 'map' || !card.isConnected) return; SND.win(); FX.sparks(to, ['#ffd23f', '#fff', '#48e06c'], 70, 520); FX.shock(to[0], to[1], .5, 460, '#ffe27a'); card.classList.add('open'); });
    later(1500, () => { if (S.screen == 'map' && card.isConnected) card.classList.contains('rc') ? mapShow({ topic: M.topicOf(k), look: k }) : goRound(k, card); });      // bought with the large button: it is played at once
  }
  // Where the large button leads: the round that is being played, or when it is behind, the next one on the road
  const ahead1 = () => { const r = round(), d = save.rd[r]; const n = d.best && !d.n && !(save.s % 1) ? road(r) : null; return n == null ? r : n; };
  const MARK = [() => lock(true), () => '<i>−</i>' + lock(true), () => lock(true) + lock(true), () => lock(true) + lock(true, 1), () => '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="3" stroke-dasharray="4 3"/></svg>'];
  function mapShow({ done, ease, all: up, topic, look: seek }) {
    const r = round(), lit = done != null ? done : ease != null ? ease : r, t = up ? -1 : topic != null ? topic : M.topicOf(lit), box = $('#rounds'), T = M.TOPICS[t], left = purse(save), here = M.topicOf(r); save.rd[r].p = save.s % 1; wish = null; $('#mcoins b').textContent = left.toLocaleString('ru');
    const topicCard = (o, k) => {
      return `<button class="rc tp${k == here ? ' cur' : ''}${o.peak ? ' peak' : ''}" data-t="${k}"><span class="top"><b>${k + 1}</b><span class="nm${say(o).split(' ').some(w => w.length > 9) ? ' long' : ''}">${say(o)}</span></span>${sample(o.rounds[0], true)}<span class="pips">${o.units.map(u => `<i class="${u.rounds.includes(r) ? 'at' : ''}${u.rounds.slice(0, u.way).every(k => save.rd[k].best) ? ' way' : ''}" style="flex-grow:${1 + u.rounds.length}"><u style="width:${100 * u.rounds.filter(k => save.rd[k].best).length / u.rounds.length}%"></u></i>`).join('')}</span></button>`;
    };
    const roundCard = (k, i, more) => {
      const d = save.rd[k], open = mine(k);
      return `<button class="rc${open ? '' : ' lkd' + (M.price(k) <= left ? ' can' : '')}${k === seek ? ' new' : ''}${k == r ? ' cur' : ''}${k == ease ? ' ease' : ''}${d.best ? ' done' : ''}${more ? ' extra' : ''}" data-r="${k}" aria-label="round ${M.nameOf(k)}"><span class="top"><b>${i + 1}</b><span class="fresh">${newIn(k)}</span>${open ? `<span class="st">${stars3(d.best)}</span>` : ''}</span>${sample(k)}${open ? `<span class="go"><u style="width:${d.p * 100}%"></u></span>` : priceHtml(k)}</button>`;
    };
    $('#map').classList.toggle('in', !!T); box.className = 'scroll ' + (T ? '' : 'all');
    $('#mwho').innerHTML = face(all.cur) + `<b>${esc(nameOf(all.cur))}</b>`; $('#mback b').textContent = T ? titleOf(t) : ''; $('#mback i').textContent = T ? t + 1 : ''; $('#mback').style.setProperty('--h', T ? hue(t) : 0);
    $('#msum').textContent = got(T ? T.rounds : M.ORDER) + '/' + 3 * (T ? T.rounds : M.ORDER).length;
    box.innerHTML = T ? T.units.map((u, i) => `<section class="unit${u.rounds.includes(r) ? ' here' : ''}${u.rounds.some(k => M.SHOW[k].layers.length > 3 && !M.SHOW[k].sys) ? ' wide' : ''}" style="--h:${hue(t)}"><h3><b>${t + 1}.${i + 1}</b><span>${say(u)}</span></h3><div class="cells">${u.rounds.map((k, i) => roundCard(k, i, i >= u.way)).join('')}</div></section>`).join('')
      : '<svg class="grow"></svg>' + M.TREE.map((s, i) => { const of = M.TOPICS.map((o, k) => [o, k]).filter(([o]) => o.sec == i), row = f => of.filter(([o]) => f(o)).map(([o, k]) => topicCard(o, k)).join(''); return `<section class="sec ${s.side ? 'side' : s.id}" style="--h:${HUES[i]};--n:${of.filter(([o]) => !o.peak).length}">${s.side ? '' : `<h3><span class="mark">${MARK[i]()}</span><span>${say(s)}</span></h3>`}<div class="cells">${row(o => !o.peak)}</div>${row(o => o.peak)}</section>`; }).join('');
    goOn(done); mapFit();
    const el = box.querySelector(T ? `[data-r="${seek != null ? seek : lit}"]` : '.cur'); if (el) el.scrollIntoView({ block: T ? 'center' : 'nearest' }); else box.scrollTop = 0; edges(); if (!T) lines();
    if (done == null || !el) return;
    const st = el.querySelector('.st'); el.classList.add('just'); SND.fan(3);
    for (let i = 0; i < save.rd[done].best; i++) later(250 + i * 200, () => { SND.step(i * 2); if (S.screen == 'map' && st.isConnected) FX.sparks(mid(st.children[i]), ['#ffd23f', '#fff'], 26, 300); });
  }
  // The large button: what comes next, by name, with its example. Where the road leaves a unit that has harder rounds, a small
  // button beside it leads to them, and among them it leads back to the road. After a play with one star, or when the coins are short of what comes next, the two change places: the
  // large one is the same round once more, the small one the next with what is still missing
  function goOn(done) {
    const k = ahead1(), from = done != null ? done : round(), left = purse(save), short = !mine(k) && M.price(k) > left, again = k != from && (short || done != null && S.did < 2), p = done != null ? M.placeOf(done) : null, U = p && M.TOPICS[p[0]].units, m = !p ? null : p[2] + 1 >= U[p[1]].way && M.placeOf(k)[1] == p[1] && M.placeOf(k)[0] == p[0] ? M.nextOf(U[p[1]].rounds[U[p[1]].rounds.length - 1]) : M.moreOf(done);
    const name = k => { const [t, u] = M.placeOf(k), [t0, u0] = M.placeOf(from); return t != t0 ? titleOf(t) : u != u0 ? say(M.TOPICS[t].units[u]) : RU ? 'дальше' : 'next'; };
    const b = (k, cls, word) => `<button class="${cls}${mine(k) ? '' : ' lkd' + (M.price(k) <= left ? ' can' : '')}" data-r="${k}" style="--h:${hue(M.topicOf(k))}"><span class="wh"><b>${M.nameOf(k)}</b><small>${word}</small></span>${cls == 'on1' ? `<span class="rc">${sample(k)}</span>` : ''}${mine(k) ? '<svg viewBox="0 0 24 24"><path d="M8 5l11 7-11 7z" fill="currentColor"/></svg>' : cls == 'on1' || !short ? priceHtml(k) : `<span class="price"><small>${purse(save)}/${money(M.price(k))}</small></span>`}</button>`;
    $('#mnext').innerHTML = again ? b(from, 'on1', RU ? 'ещё раз' : 'once more') + b(k, 'more1', name(k)) : b(k, 'on1', k == from ? RU ? 'играть' : 'play' : name(k)) + (m != null && m != k && !save.rd[m].best ? b(m, 'more1', m == M.moreOf(done) ? RU ? 'сложнее' : 'harder' : name(m)) : '');
  }
  // what grows out of what: a line from a topic to those that need it. Beside each other: straight; further down: along the left edge
  function lines() {
    const box = $('#rounds'), svg = box.querySelector('.grow'); if (!svg) return; const B = svg.getBoundingClientRect(), at = id => { const e = box.querySelector(`[data-t="${M.TOPICS.findIndex(o => o.id == id)}"]`).getBoundingClientRect(); return { l: e.left - B.left, r: e.right - B.left, t: e.top - B.top, b: e.bottom - B.top, x: (e.left + e.right) / 2 - B.left, y: (e.top + e.bottom) / 2 - B.top }; };
    svg.innerHTML = M.TOPICS.flatMap((o, k) => M.TREE[o.sec].side ? [] : o.from.map(id => { const a = at(id), z = at(o.id), was = M.TOPICS.find(p => p.id == id).units[0].rounds.every(k => save.rd[k].best); return `<path class="${was ? 'lit' : ''}" style="--h:${hue(k)}" d="${way(a, z)}"/>`; })).join('');
  }
  function way(a, z) {
    if (Math.abs(a.y - z.y) < 6) return `M${a.r - 2} ${a.y}H${z.l + 2}`;
    if (z.t - a.b < 60 && z.l < a.x && z.r > a.x) return `M${a.x} ${a.b - 2}V${z.t + 2}`;
    return `M${a.x} ${a.b - 2}v7H12q-7 0-7 7V${z.y - 7}q0 7 7 7H${z.l + 2}`;
  }
  // the edge behind which there is more of the list fades
  function edges() { const b = $('#rounds'), left = b.scrollHeight - b.clientHeight - b.scrollTop; b.classList.toggle('up', b.scrollTop > 6); b.classList.toggle('down', left > 6); }
  $('#rounds').addEventListener('scroll', edges, { passive: true });
  function mapFit() {      // every example as large as its sheet lets it be; measured together, then set together
    const pv = [...document.querySelectorAll('#map .pv')], pe = pv.map(b => b.firstChild), size = pe.map(() => 30);
    for (let pass = 0; pass < 3; pass++) {      // thin borders do not shrink with the letters, so once is not enough
      pe.forEach((e, i) => { e.style.fontSize = size[i].toFixed(1) + 'px'; });
      pe.map((e, i) => Math.min(1, (pv[i].clientWidth - 4) / e.offsetWidth, (pv[i].clientHeight - 3) / e.offsetHeight)).forEach((k, i) => { size[i] *= k; });
    }
  }
  function goRound(k, card) {
    if (!mine(k)) return tapPrice(k, card);
    if (k == round()) return pause(false);
    keep(); cool(k, 0); save.s = k + Math.min(.99, save.rd[k].p); save.lost = 0; keep();
    pause(false); S.phase = 'won'; deal();      // 'won': the old lock is out of play while its sheet leaves
  }
  $('#mnext').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; wake(); SND.key(); goRound(+b.dataset.r, b); });
  $('#rounds').addEventListener('click', e => { const b = e.target.closest('.rc'); if (!b) return; wake(); SND.key(); b.dataset.t ? mapShow({ topic: +b.dataset.t }) : goRound(+b.dataset.r, b); });
  $('#mback').addEventListener('click', () => { wake(); SND.key(); mapShow({ all: true }); });
  $('#lvl').addEventListener('click', () => pause(true, 'map'));
  $('#mwho').addEventListener('click', () => pause(true, 'saves'));

  // ---- the saves ----
  const esc = s => s.replace(/[&<>"]/g, c => '&#' + c.charCodeAt(0) + ';');
  const nameOf = id => all.list.find(a => a.id == id).name;
  const face = (id, name) => `<span class="face" style="--c:${PARTY[id % 7]}">${esc([...(name || nameOf(id))][0].toUpperCase())}</span>`;
  let asked = null;      // the save whose deletion waits for a second tap
  function savesShow() {
    keep();
    $('#list').innerHTML = all.list.map(({ id, name }) => {
      const o = id == all.cur ? save : open(id), st = o.rd.reduce((a, d) => a + d.best, 0);
      if (id === asked) return `<div class="sv ask" data-id="${id}"><button class="kill" data-do="kill" aria-label="delete">${BIN}<b>${esc(name)}</b></button><button class="ic" data-do="no" aria-label="keep"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>`;
      return `<div class="sv${id == all.cur ? ' cur' : ''}" data-id="${id}"><button class="main" data-do="go">${face(id)}<span><b>${esc(name)}</b><small>${GRID}${M.nameOf(Math.floor(o.s))}<i class="s">★</i>${st}<i class="coin"></i>${purse(o).toLocaleString('ru')}${o.n ? `<em>⌀ ${one(avg(o))}</em>` : ''}</small></span></button>`
        + `<button class="ic" data-do="pen" aria-label="rename"><svg viewBox="0 0 24 24"><path d="M5 19l1-4L16 5l3 3L9 18z"/></svg></button>` + (all.list.length > 1 ? `<button class="ic" data-do="ask" aria-label="delete">${BIN}</button>` : '') + '</div>';
    }).join('');
    $('#more').style.display = all.list.length < MANY ? '' : 'none';
  }
  const BIN = '<svg viewBox="0 0 24 24"><path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13M10.5 11v5M13.5 11v5"/></svg>', GRID = '<svg class="grid" viewBox="0 0 24 24"><path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z"/></svg>';
  const wipe = id => { try { localStorage.removeItem(keyOf(id)); localStorage.removeItem(spare(id)); localStorage.removeItem(table(id)); } catch (e) { } };
  // another player sits down: everything on the table is theirs from here
  function useSave(id) {
    keepRun(); listNow(); all.cur = id; keepAll();
    const o = open(id); seen = raw(); behind = false; for (const k in save) delete save[k]; Object.assign(save, o);
    S.passed = null; optShow(); if (!resume()) deal(true);
  }
  $('#list').addEventListener('click', e => {
    const b = e.target.closest('[data-do]'); if (!b) return;
    const id = +b.closest('.sv').dataset.id, d = b.dataset.do; wake(); SND.key(); asked = null;
    if (d == 'go') { if (id == all.cur && S.moves) return pause(false); if (id != all.cur) useSave(id); return pause(true, 'map', { all: true }); }
    if (d == 'pen') return nameShow(id);
    if (d == 'ask') asked = id;
    if (d == 'kill') {
      listNow(); if (id == all.cur) useSave(all.list.find(a => a.id != id).id);
      all.list = all.list.filter(a => a.id != id); keepAll();
      wipe(id);
    }
    savesShow();
  });
  $('#more').addEventListener('click', () => { asked = null; nameShow(-1); });
  $('#who').addEventListener('pointerdown', e => e.stopPropagation());
  $('#who').addEventListener('click', () => { wake(); pause(true, 'saves'); });

  // the name is typed on the phone's own keyboard, so its field is at the top, clear of it. id -1: a new save
  const nm = $('#nm'); let naming = null;
  const nextId = () => Math.max(...all.list.map(a => a.id)) + 1;
  function nameShow(id) {
    if (id == null && naming == null) return;
    naming = id; S.naming = id != null; $('#saves').classList.toggle('naming', S.naming);
    if (!S.naming) { nm.blur(); scrollTo(0, 0); return; }
    let n = all.list.length + 1; while (all.list.some(a => a.name == PLAYER + n)) n++;
    nm.value = id < 0 ? PLAYER + n : nameOf(id); nameFace(); nm.focus(); nm.select();
  }
  const nameFace = () => { $('#nface').innerHTML = face(naming < 0 ? nextId() : naming, nm.value.trim() || '?'); };
  nm.addEventListener('input', nameFace);
  $('#namer').addEventListener('submit', e => {
    e.preventDefault();
    const id = naming, name = [...nm.value.trim().replace(/\s+/g, ' ')].slice(0, 14).join('');
    if (id == null) return;
    if (!name) { const f = $('#namer'); f.classList.remove('no'); void f.offsetWidth; f.classList.add('no'); return SND.no(); }
    nameShow(null); SND.merge();
    listNow();
    if (id < 0) { const a = { id: nextId(), name }; wipe(a.id); all.list.push(a); keepAll(); useSave(a.id); keep(); return pause(true, 'map', { all: true }); }
    const who = all.list.find(a => a.id == id); if (who) who.name = name; keepAll(); savesShow();
  });
  $('#nbye').addEventListener('click', () => nameShow(null));
  // ---- a newer version ----
  // The top of index.html finds it and has the card with its number, its changes and the button. When to show it is
  // decided here: at once over a screen or a lock nobody has touched yet, otherwise between two locks. Until then a
  // green mark stands in the corner. While the card is open the game is held.
  const offer = () => { if (window.NEWS && NEWS.due) NEWS.show(); };
  const calm = () => !S.naming && (S.paused || S.phase == 'play' && !S.moves && S.g.every(g => g.guess == null) && !pick.draft && S.used < 3);
  const hold = on => { S.held = on; if (on) pickKeys(false); };

  $('#pause').addEventListener('click', () => pause(true));
  $('#bag').addEventListener('click', () => pause(true, 'vault'));      // the game waits while the player looks at the coins
  $('#veil').addEventListener('pointerdown', () => { wake(); pause(false); });
  // the settings on the pause screen: division in the line (x ÷ 2) or as a fraction bar, dots under the numbers, and the
  // sign of multiplication: 3·x, 3 × x or 3x
  const optShow = () => { for (const b of document.querySelectorAll('#opt button,#mulo button')) b.classList.toggle('on', b.dataset.dots ? !save.plain : b.dataset.mul ? +b.dataset.mul == (save.mul || 0) : +b.dataset.frac == (save.frac ? 1 : 0)); };
  for (const b of document.querySelectorAll('#opt button,#mulo button')) b.addEventListener('pointerdown', e => {
    e.stopPropagation(); if (b.dataset.dots) save.plain = save.plain ? 0 : 1; else if (b.dataset.mul) save.mul = +b.dataset.mul; else save.frac = +b.dataset.frac; keep(); optShow(); $('#hist').dataset.n = -1;
    for (const h of S.hist) h.html = '';      // lines written the other way are dropped, the next ones follow the new way
    S.hist = []; render();
  });
  optShow();
  // day, as the phone, night: for the whole device, see THEME at the top of index.html
  const modeShow = () => { for (const b of document.querySelectorAll('#mode button')) b.classList.toggle('on', b.dataset.mode == THEME.mode); };
  for (const b of document.querySelectorAll('#mode button')) b.addEventListener('pointerdown', e => { e.stopPropagation(); wake(); SND.key(); THEME.set(b.dataset.mode); modeShow(); });
  addEventListener('theme', paintWood);
  modeShow();
  $('#snd').addEventListener('click', () => { listNow(); all.mute = all.mute ? 0 : 1; keepAll(); hud(); wake(); });
  addEventListener('pagehide', keepRun);
  addEventListener('pageshow', e => { if (e.persisted) catchUp(); }); addEventListener('focus', () => catchUp());
  addEventListener('storage', e => { if (!document.hasFocus() && (e.key == keyOf(all.cur) || e.key == KEY + '_saves')) catchUp(true); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) keepRun(); else catchUp(); if (document.hidden && S.started && !S.paused) pause(true); });
  const field = e => !!e.target.closest && !!e.target.closest('input,.scroll');      // the name field and a list that scrolls keep their own touches
  addEventListener('contextmenu', e => { if (!field(e)) e.preventDefault(); });
  // The page never zooms or scrolls. iOS Safari ignores user-scalable=no, and a quick double tap on the joystick would
  // zoom into it, so the browser's own gestures are stopped at the first touch. Pointer events still come, so every tap
  // of a quick series counts; the clicks that go missing with the touch are made here by hand. If the page is zoomed
  // all the same, every gesture is given back to the browser: that is the way out (see the top of index.html).
  const hard = { passive: false }, stop = e => { if (e.cancelable) e.preventDefault(); };
  const zoomed = () => window.visualViewport && visualViewport.scale > 1.02;
  let down = null;
  document.addEventListener('touchstart', e => { if (field(e)) { down = null; return; } down = e.touches.length == 1 ? e.target.closest('a,button') : null; if (!zoomed()) stop(e); }, hard);
  document.addEventListener('touchmove', e => { if (!zoomed() && !field(e)) stop(e); }, hard);
  document.addEventListener('touchend', e => {
    if (zoomed() || field(e)) { down = null; return; }      // the browser makes the click itself
    stop(e);
    const t = e.changedTouches[0], el = down; down = null;
    if (el && t && el.contains(document.elementFromPoint(t.clientX, t.clientY))) el.click();
  }, hard);
  document.addEventListener('touchcancel', () => { down = null; });
  for (const k of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(k, e => { if (!zoomed()) stop(e); }, hard);
  document.addEventListener('dblclick', e => { if (!zoomed()) stop(e); }, hard);
  document.addEventListener('wheel', e => { if (!zoomed() && (e.ctrlKey || !field(e))) stop(e); }, hard);      // a trackpad pinch comes as a wheel with ctrl
  addEventListener('pointerup', wake, { passive: true });
  let rz = 0;
  addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { paintWood(); fit(); stackShow(true); if (S.screen == 'map') { mapFit(); edges(); lines(); } }, 120); });

  const hooks = { tier: null };
  // hooks for tests and for staging a picture: NOIDMATH.set([['m', 3], ['a', 4]], 2) puts 3·x + 4 = 10 on the table
  window.NOIDMATH = {
    S, save, model: M, hooks, calm, hold, keepRun, show: mapShow, screen: what => pause(!!what, what),
    guess(n, k = 0) { pick.k = k; pick.draft = true; pick.neg = n < 0; pick.s = '' + Math.abs(n); pickOk(true); },
    frac(on) { save.frac = on ? 1 : 0; optShow(); $('#hist').dataset.n = -1; render(); },
    level(n) { save.s = n; S.cfg = M.cfg(-1); deal(true); },
    set(layers, x, started, rx, two) {      // two: [layers, y, rx] of the second equation
      flush(); clearTimeout(dealTimer); sheet.classList.remove('out');
      const L = layers.map(([k, v]) => ({ k, v })), task = M.task(L, x, rx, two && { layers: two[0].map(([k, v]) => ({ k, v })), y: two[1], rx: two[2] }), rhs = task.rhs;
      rx = task.rx; task.par = M.par(L, S.cfg, rx, task.sys); twoOf(task);
      afresh(task); Object.assign(S, { phase: 'play', task, layers: M.clone(L), rx, rhs, shown: rhs, moves: 0, hist: [], ops: [], hinted: false, idle: 0, used: 0, started: started !== false, left: 1, due: 0 });
      S.T = S.t = M.clock(S.task.par, save.pace);
      body.classList.remove('safe', 'told', 'hurry', 'demo-on', 'idle'); sheet.classList.remove('demo'); spot(false); FX.dark(); vaultHide(); S.full = S.pot = M.stake(M.worth(S.task, S.cfg)); S.need = needs(); $('#stars').innerHTML = ''; pickEnd(); noteShow(); stackShow(true); render();
    },
    pair(x, y, a, b, started) { NOIDMATH.lines([x, y], [a, b].map(([p, q, n]) => ({ a: p, b: q, n })), started); },      // pair(6, 4, [1, 1], [1, -1, 3]): x + y = 10, x − y + 3 = 5
    lines(at, L, started) {      // lines([6, 5, 4], [{ a: 1, b: 1, w: [['m', 2]] }, { b: 1, c: 1 }, { a: 1, c: 1 }]): 2·(x + y) = 22, y + z = 9, x + z = 10
      NOIDMATH.set([['a', 1]], 1); const [x, y, z] = at, task = M.twin(x, y, L.map(l => M.lineAt(Object.assign({}, l, { w: (l.w || []).map(([k, v]) => ({ k, v })) }), { x, y, z })), z); task.par = M.par([], S.cfg, 0, task.sys);
      afresh(task); Object.assign(S, { task, layers: [], rx: 0, rhs: 0, shown: 0, started: started !== false }); twoOf(task); S.full = S.pot = M.stake(M.worth(task, S.cfg)); S.need = needs(); noteShow(); stackShow(true); render();
    },
    op(arm, v) { press(arm, v); },
    flush, text: () => M.say(S),
  };

  // A reload comes back to where the player was: to the screen that was open, or to the lock under the pause. After a
  // longer break who plays is asked first, when there is more than one save; a lone player starts from the map.
  paintWood();
  const back = save.run && Date.now() - save.run.at < 2 * 3600e3 ? save.run.screen : null, kept = resume();
  if (!kept) deal(true);
  requestAnimationFrame(frame);
  if (kept && back != null) pause(true, back == 'map' || back == 'saves' ? back : 'veil');
  else if (all.list.length > 1) pause(true, 'saves'); else if (save.n) pause(true, 'map', { all: true });
  if (calm()) offer();
})();
