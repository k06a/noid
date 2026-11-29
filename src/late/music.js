// ---------- generative synthwave: bass, drums, pad, arp and a seeded lead; one sequencer, four moods ----------
const MUS = { mode: null, want: 'menu', step: 0, next: 0, timer: 0, fx: null, lead: [], seed: 1 };
const mtof = m => 440 * pow(2, (m - 69) / 12);
// chords: [bass midi, [chord tones]]
const CH = {
  Am: [45, [57, 60, 64]], F: [41, [57, 60, 65]], C: [48, [55, 60, 64]], G: [43, [55, 59, 62]],
  Dm: [38, [57, 62, 65]], E: [40, [56, 59, 64]], Em: [40, [55, 59, 64]],
  Bb: [46, [58, 62, 65]], Eb: [39, [58, 63, 67]], Cm: [36, [55, 60, 63]], A: [45, [57, 61, 64]], Gm: [43, [58, 62, 67]],
};
const MOODS = {
  menu: { bpm: 92, prog: ['Am', 'F', 'C', 'G'], scale: [57, 60, 62, 64, 67, 69, 72], drums: 0, bass: 1, arp: 1, lead: 0, pad: 1 },
  game: { bpm: 120, prog: ['Am', 'F', 'C', 'G', 'Am', 'F', 'Dm', 'E'], scale: [57, 60, 62, 64, 67, 69, 72, 74], drums: 1, bass: 2, arp: 1, lead: 1, pad: 1 },
  boss: { bpm: 138, prog: ['Dm', 'Dm', 'Eb', 'Dm', 'Dm', 'Bb', 'Gm', 'A'], scale: [62, 63, 65, 67, 69, 70, 72, 74], drums: 2, bass: 2, arp: 1, lead: 1, pad: 1 },
  win: { bpm: 100, prog: ['C', 'G', 'Am', 'F'], scale: [60, 62, 64, 67, 69, 72, 76], drums: 0, bass: 1, arp: 1, lead: 1, pad: 1 },
};
function musicMode(m) { MUS.want = m; }

function mTone(type, f, t, dur, vol, cut, dest) {
  const o = AC.createOscillator(), gn = AC.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t);
  gn.gain.setValueAtTime(.0001, t);
  gn.gain.linearRampToValueAtTime(vol, t + .008);
  gn.gain.exponentialRampToValueAtTime(.0001, t + dur);
  if (cut) {
    const fl = AC.createBiquadFilter();
    fl.type = 'lowpass'; fl.Q.value = 4;
    fl.frequency.setValueAtTime(cut, t); fl.frequency.exponentialRampToValueAtTime(max(120, cut * .25), t + dur);
    o.connect(fl); fl.connect(gn);
  } else o.connect(gn);
  gn.connect(dest || musicBus);
  o.start(t); o.stop(t + dur + .05);
}
function mNoise(t, dur, vol, type, freq) {
  const s = AC.createBufferSource(), fl = AC.createBiquadFilter(), gn = AC.createGain();
  s.buffer = noiseBuf; fl.type = type; fl.frequency.value = freq;
  gn.gain.setValueAtTime(vol, t); gn.gain.exponentialRampToValueAtTime(.0001, t + dur);
  s.connect(fl); fl.connect(gn); gn.connect(musicBus);
  s.start(t, random() * .8); s.stop(t + dur + .02);
}
function mKick(t, vol) {
  const o = AC.createOscillator(), gn = AC.createGain();
  o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + .12);
  gn.gain.setValueAtTime(vol, t); gn.gain.exponentialRampToValueAtTime(.0001, t + .22);
  o.connect(gn); gn.connect(musicBus); o.start(t); o.stop(t + .25);
}
// a two-bar lead motif from the mood's scale: seeded random walk that lands on chord-ish notes
function mkLead(mood, seed) {
  const r = mulberry(seed), sc = mood.scale, out = new Array(32).fill(0);
  let i = r.i(2, sc.length - 2);
  for (let s = 0; s < 32; s++) {
    const strong = s % 4 == 0;
    if (r() < (strong ? .75 : s % 2 == 0 ? .4 : .12)) {
      i = clamp(i + r.pick([-2, -1, -1, 1, 1, 2]), 0, sc.length - 1);
      out[s] = sc[i] + 12;
    }
  }
  return out;
}
function musicStep(st, t) {
  const m = MOODS[MUS.mode], spb = 60 / m.bpm / 4;
  const bar = floor(st / 16), s = st % 16, ch = CH[m.prog[bar % m.prog.length]], sect = floor(bar / 8) % 4;
  if (s == 0 && bar % 2 == 0 && (bar % 8 == 0 || !MUS.lead.length)) MUS.lead = mkLead(m, MUS.seed + floor(bar / 8) * 7);
  // pad: one soft chord per bar
  if (m.pad && s == 0) for (const n of ch[1]) { mTone('sawtooth', mtof(n) * 1.004, t, spb * 16, .028, 900); mTone('sawtooth', mtof(n) * .996, t, spb * 16, .028, 900); }
  // bass
  if (m.bass == 1) { if (s % 8 == 0 || s == 6) mTone('sawtooth', mtof(ch[0]), t, spb * 5, .2, 500); }
  else if (m.bass == 2) { const up = s % 4 == 2; mTone('sawtooth', mtof(ch[0] + (up ? 12 : 0)), t, spb * .95, s % 4 == 0 ? .2 : .14, up ? 1100 : 650); }
  // drums
  if (m.drums) {
    if (s % 4 == 0) mKick(t, .55);
    if (s % 8 == 4) { mNoise(t, .13, .2, 'bandpass', 1900); mTone('triangle', 190, t, .08, .14); }
    if (m.drums == 2 ? true : s % 2 == 0) mNoise(t, .03, s % 4 == 2 ? .07 : .04, 'highpass', 7500);
    if (bar % 4 == 3 && s >= 12) mNoise(t, .06, .12, 'bandpass', 2600);      // fill
  }
  // arp
  if (m.arp && (sect != 3 || m.drums == 0) && s % 2 == 0) {
    const tones = ch[1], k = (s / 2) % 4, n = tones[[0, 1, 2, 1][k]] + (k == 2 || (bar % 2 && k == 0) ? 12 : 0);
    mTone('square', mtof(n), t, spb * 1.6, .045, 2200, MUS.fx);
  }
  // lead
  if (m.lead && sect >= 1) {
    const n = MUS.lead[(bar % 2) * 16 + s];
    if (n) mTone('square', mtof(n), t, spb * 2.6, .06, 3200, MUS.fx);
  }
}
function musicTick() {
  if (!AC || AC.state != 'running') return;
  if (MUS.want != MUS.mode) {
    MUS.mode = MUS.want; MUS.step = 0; MUS.next = AC.currentTime + .06; MUS.seed = rndi(1, 9999);
    if (MOODS[MUS.mode] && MUS.fx) MUS.fx.dl.delayTime.value = 60 / MOODS[MUS.mode].bpm * .75;
  }
  const m = MOODS[MUS.mode];
  if (!m) return;
  if (MUS.next < AC.currentTime - .3) MUS.next = AC.currentTime + .05;       // tab was asleep: resync
  while (MUS.next < AC.currentTime + .14) {
    if (!muted) musicStep(MUS.step, MUS.next);
    MUS.step++;
    MUS.next += 60 / m.bpm / 4;
  }
}
function musicInit() {
  if (MUS.fx) return;
  // echo send for arp + lead
  const inn = AC.createGain(), dl = AC.createDelay(1), fb = AC.createGain(), wet = AC.createGain();
  dl.delayTime.value = .375; fb.gain.value = .34; wet.gain.value = .5;
  inn.connect(musicBus); inn.connect(dl); dl.connect(fb); fb.connect(dl); dl.connect(wet); wet.connect(musicBus);
  inn.dl = dl;
  MUS.fx = inn;
  MUS.timer = setInterval(musicTick, 40);
}
if (AC) musicInit(); else audioHooks.push(musicInit);
if (scrName == 'play') musicMode(waveN > WAVES_PER_ROUND ? 'boss' : 'game');
