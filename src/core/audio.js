// ---------- sound: tiny subtractive synth for effects (music lives in the last chunk) ----------
let AC = null, master = null, sfxBus = null, musicBus = null, noiseBuf = null;
let muted = store.get('mute', false);
const audioHooks = [];

function audioUnlock() {
  if (AC) { if (AC.state != 'running') AC.resume(); return; }
  try {
    AC = new (window.AudioContext || window.webkitAudioContext)();
  } catch (e) { return; }
  master = AC.createGain();
  master.gain.value = muted ? 0 : 1;
  const comp = AC.createDynamicsCompressor();
  comp.threshold.value = -14; comp.ratio.value = 6;
  master.connect(comp); comp.connect(AC.destination);
  sfxBus = AC.createGain(); sfxBus.gain.value = .55; sfxBus.connect(master);
  musicBus = AC.createGain(); musicBus.gain.value = .5; musicBus.connect(master);
  noiseBuf = AC.createBuffer(1, AC.sampleRate, AC.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = random() * 2 - 1;
  for (const h of audioHooks) h();
}
function setMute(m) {
  muted = m; store.set('mute', m);
  if (master) master.gain.setTargetAtTime(m ? 0 : 1, AC.currentTime, .02);
}

// one voice: [wave, f0, f1, duration, volume, delay]
// wave: q square, w saw, t triangle, s sine, n low-passed noise, b band-passed noise
const WAVES = { q: 'square', w: 'sawtooth', t: 'triangle', s: 'sine' };
function voice(type, f0, f1, dur, vol, delay, pm) {
  const t = AC.currentTime + delay, gn = AC.createGain();
  gn.gain.setValueAtTime(.0001, t);
  gn.gain.linearRampToValueAtTime(vol, t + .004);
  gn.gain.exponentialRampToValueAtTime(.0001, t + dur);
  gn.connect(sfxBus);
  f0 = max(20, f0 * pm); f1 = max(20, f1 * pm);
  if (WAVES[type]) {
    const o = AC.createOscillator();
    o.type = WAVES[type];
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    o.connect(gn); o.start(t); o.stop(t + dur + .03);
  } else {
    const s = AC.createBufferSource(), fl = AC.createBiquadFilter();
    s.buffer = noiseBuf; s.loop = true;
    fl.type = type == 'n' ? 'lowpass' : 'bandpass';
    fl.frequency.setValueAtTime(f0, t);
    fl.frequency.exponentialRampToValueAtTime(f1, t + dur);
    s.connect(fl); fl.connect(gn);
    s.start(t, random() * .9); s.stop(t + dur + .03);
  }
}
const SFX = {
  pad: [['q', 220, 440, .07, .22]],
  wall: [['q', 190, 150, .04, .1]],
  hit: [['q', 500, 420, .05, .16]],
  brk: [['b', 2600, 700, .12, .3], ['q', 700, 280, .09, .12]],
  ehit: [['w', 320, 210, .06, .16]],
  edie: [['n', 3200, 220, .22, .4], ['q', 420, 60, .2, .18]],
  boom: [['n', 1800, 60, .55, .6], ['s', 130, 32, .5, .5]],
  boom2: [['n', 2600, 40, 1.3, .7], ['s', 95, 22, 1.2, .65], ['w', 210, 40, .5, .18, .05]],
  shot: [['q', 920, 300, .07, .1]],
  arrow: [['q', 1500, 700, .04, .08], ['b', 6000, 3000, .04, .06]],
  rico: [['t', 900, 1500, .05, .1]],
  spread: [['n', 4200, 800, .1, .18], ['q', 620, 200, .08, .09]],
  laser: [['w', 1450, 1380, .07, .05], ['s', 2900, 2700, .07, .03]],
  missile: [['b', 600, 2600, .25, .16], ['w', 190, 420, .2, .07]],
  plasma: [['s', 320, 110, .26, .25], ['q', 640, 150, .2, .07]],
  arc: [['w', 1900, 180, .12, .14], ['b', 5200, 2200, .1, .2]],
  rail: [['w', 2500, 70, .36, .28], ['n', 6500, 300, .3, .3], ['s', 170, 40, .4, .4]],
  nova: [['s', 70, 420, .5, .3], ['w', 110, 50, .6, .16]],
  pick: [['q', 660, 660, .07, .16], ['q', 880, 880, .07, .16, .07], ['q', 1320, 1320, .13, .16, .14]],
  wpn: [['w', 440, 880, .1, .16], ['q', 880, 1760, .16, .15, .08]],
  bad: [['w', 300, 150, .2, .2], ['q', 150, 75, .25, .2, .1]],
  hurt: [['w', 210, 55, .26, .4], ['n', 1500, 200, .2, .3]],
  lost: [['q', 420, 80, .5, .28], ['t', 210, 50, .5, .3]],
  launch: [['q', 300, 900, .12, .13]],
  click: [['q', 800, 1000, .04, .13]],
  select: [['q', 600, 1200, .12, .18], ['q', 900, 1800, .15, .13, .06]],
  warn: [['w', 420, 620, .3, .22], ['w', 620, 420, .3, .22, .3], ['w', 420, 620, .3, .22, .6], ['w', 620, 420, .3, .22, .9]],
  clear: [['q', 523, 523, .1, .18], ['q', 659, 659, .1, .18, .1], ['q', 784, 784, .1, .18, .2], ['q', 1047, 1047, .3, .18, .3]],
  over: [['q', 392, 392, .2, .22], ['q', 330, 330, .2, .22, .2], ['q', 262, 262, .2, .22, .4], ['q', 196, 196, .7, .22, .6]],
  ebul: [['q', 310, 190, .05, .05]],
  zap: [['w', 950, 700, .05, .11]],
  ignite: [['b', 800, 3200, .3, .2]],
  suck: [['s', 420, 40, .4, .3]],
  spit: [['s', 60, 520, .25, .3], ['b', 500, 2500, .2, .15]],
  collapse: [['n', 900, 90, .55, .4], ['s', 80, 30, .5, .4]],
  charge: [['w', 90, 760, .8, .13]],
  beam: [['w', 82, 70, .7, .35], ['n', 420, 300, .7, .25]],
  spawn: [['t', 220, 620, .15, .09]],
  combo: [['t', 880, 1320, .09, .12]],
  shield: [['s', 300, 900, .2, .2], ['t', 600, 1200, .2, .1]],
  tick: [['q', 1200, 1200, .02, .08]],
};
const sfxLast = {};
function sfx(n, pm = 1, vm = 1) {
  if (!AC || muted || AC.state != 'running') return;
  const now = AC.currentTime;
  if (sfxLast[n] > now - .04) return;
  sfxLast[n] = now;
  for (const v of SFX[n]) voice(v[0], v[1], v[2], v[3], v[4] * vm, v[5] || 0, pm);
}
