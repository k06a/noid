// ---------- skill: how well the player does the maths, kind by kind, and what a round is made of ----------
// A pure model, like mathguns.js. Every maths task on the field is watched from its first round to its answer:
//   steps    rounds that landed on it, the refused ones included (4 ÷ 3, a plate of a ring, a layer that grew)
//   minimum  the shortest answer there was with the guns on board (found by search when the task is made)
// Two shares come out of that, both 0..1: accuracy = taken / steps, and economy = minimum / taken. Their product
// is the quality of the answer: 1 only for the shortest way with no mistake, .5 for twice as many rounds as needed
// or for every second round refused.
// Each kind of task keeps its own level, 0..SK_MAX, in the save (meta.sk). An answer moves it in proportion to how
// far the quality stands from SK_Q0: up to +SK_UP for a perfect one, nothing at SK_Q0, down to -SK_DOWN for a
// hopeless one. So the maths grows as fast as the player solves it cleanly, stands still for a middling player and
// eases off for one who struggles; it no longer follows the round number. A new run starts where the last one ended.
// The level of a kind is what its generator is asked for (how big the numbers, how deep the brackets, how short the
// window), so a player may be far ahead with fractions and still on small numbers with clocks.
//
// A round is three waves and a boss, and every wave has a part to play (SK_WAVE is what each adds to the level):
//   1 warm-up    kinds already met, one by one, a little easier
//   2 the theme  one kind takes most of the wave: a kind never met before if there is one (then it is called NEW),
//                else one of the known kinds, the weaker ones more often
//   3 the mix    everything met so far, the theme included, a little harder
// A kind that has not been the theme yet does not turn up at all, so a round never brings two new things.
const SK_KINDS = ['num', 'link', 'clock', 'iq', 'ring', 'frac', 'eq'];
const SK_THEMES = ['link', 'clock', 'iq', 'ring', 'frac'];      // in the order they are introduced
const SK_MAX = 12, SK_Q0 = .6, SK_UP = .14, SK_DOWN = .18;
const SK_WAVE = [-.5, 0, .75], SK_SHARE = .7;                   // the theme's share of its wave
const skOf = k => meta.sk[k];
const skLvl = k => 1 + skOf(k).s;
const skMet = k => k == 'num' || skOf(k).n > 0;
const skQ = t => { const n = t.ok + t.bad; return n ? t.ok / n * min(1, t.par / max(1, t.ok)) : 0; };
const skStep = q => q >= SK_Q0 ? SK_UP * (q - SK_Q0) / (1 - SK_Q0) : -SK_DOWN * (SK_Q0 - q) / SK_Q0;
// the level of the maths as a whole: the mean over the kinds met so far
function skAll() {
  const ks = SK_KINDS.filter(skMet);
  return ks.reduce((s, k) => s + skLvl(k), 0) / ks.length;
}
// what is read from a save. A save from before the model starts every kind a little way up, by the rounds it has
// cleared; loadMeta then marks the kinds that pilot has already met (skSeen).
function skLoad(o, m) {
  const s0 = clamp((m.cleared | 0) * .5, 0, 5), out = {};
  for (const k of SK_KINDS) { const e = o && o[k]; out[k] = e ? { s: clamp(+e.s || 0, 0, SK_MAX), n: e.n | 0 } : { s: s0, n: 0 }; }
  return out;
}
const skMul = ids => ids.some(id => { const q = mgDef(id); return q.op == '×' && q.n > 1; });
// is the kind in play: with the guns on board when a wave is built, or by what is earned when a round is planned
const SK_ON = {
  num: () => true, link: () => true, eq: () => true, clock: () => mgClocksOn(), iq: () => iqOn(), ring: () => ringsOn(),
  frac: ids => ids ? skMul(ids) : mgCan('m2') || mgCan('m3'),
};
function skSeen() { for (const k of SK_KINDS) if (SK_ON[k]()) skOf(k).n = max(1, skOf(k).n); }

// ---- one task ----
let skRound = null;                                    // what this round's answers add up to, for the summary
const skTally = () => ({ ok: 0, bad: 0, par: 0, n: 0, best: 0, lvl: skAll() });
const skTask = (k, par) => par > 0 ? { k, par, ok: 0, bad: 0 } : null;
function skShot(t, ok) { if (t && !t.done) ok ? t.ok++ : t.bad++; }
// the task is answered: returns its quality, or -1 when it was not being watched
function skDone(t) {
  if (!t || t.done) return -1;
  t.done = true;
  const q = skQ(t), e = skOf(t.k);
  e.s = clamp(e.s + skStep(q), 0, SK_MAX); e.n++;
  if (skRound && scrName == 'play') { const r = skRound; r.ok += t.ok; r.bad += t.bad; r.par += t.par; r.n++; if (q >= 1) r.best++; }
  saveMeta();
  return q;
}

// ---- the plan of a round: its theme ----
let rplan = { theme: 'link', fresh: false }, skLast = '';
function skPlan() {
  const on = SK_THEMES.filter(k => SK_ON[k]()), fresh = on.find(k => !skOf(k).n);
  if (fresh) return { theme: fresh, fresh: true };
  const c = on.length > 1 ? on.filter(k => k != skLast) : on, top = max(...c.map(k => skOf(k).s));
  let r = random() * c.reduce((s, k) => s + 1 + top - skOf(k).s, 0);
  for (const k of c) if ((r -= 1 + top - skOf(k).s) <= 0) return { theme: k, fresh: false };
  return { theme: c[0], fresh: false };
}
const skThemeName = p => T(p.fresh ? 'phNew' : 'phTheme') + ': ' + T('sk_' + p.theme);
