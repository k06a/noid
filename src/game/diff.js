// ---------- difficulty: 35 modifiers x 5 tiers, combined into a catalogue of 360 named sectors ----------
// Before every round the player picks 1 of 3 sector cards — one per type:
//   0 ASSAULT (invaders), 1 FORTRESS (structures), 2 ANOMALY (gravity & environment)
// [id, type, english, russian, apply(D, tier)]
const MODS = [
  ['swarm', 0, 'SWARM', 'РОЙ', (d, t) => d.count *= 1 + .18 * t],
  ['rapid', 0, 'RAPID FIRE', 'БЕГЛЫЙ ОГОНЬ', (d, t) => d.fire *= 1 + .22 * t],
  ['vets', 0, 'VETERANS', 'ВЕТЕРАНЫ', (d, t) => d.ehp *= 1 + .3 * t],
  ['blitz', 0, 'BLITZ', 'БЛИЦ', (d, t) => d.espd *= 1 + .2 * t],
  ['divers', 0, 'DIVE BOMBERS', 'ПИКИРОВЩИКИ', (d, t) => d.dive *= 1 + .5 * t],
  ['snipe', 0, 'FAST BULLETS', 'БЫСТРЫЕ ПУЛИ', (d, t) => d.bspd *= 1 + .14 * t],
  ['elite', 0, 'ELITE GUARD', 'ЭЛИТА', (d, t) => d.elite += .07 * t],
  ['reinf', 0, 'REINFORCEMENTS', 'ПОДКРЕПЛЕНИЯ', (d, t) => d.reinf += t],
  ['bombs', 0, 'BOMBARDMENT', 'БОМБЁЖКА', (d, t) => d.bomb += .08 * t],
  ['venge', 0, 'VENGEANCE', 'МЕСТЬ', (d, t) => d.revenge += .18 * t],
  ['cloak', 0, 'PHANTOMS', 'ФАНТОМЫ', (d, t) => d.cloak += .09 * t],
  ['plate', 1, 'ARMOR PLATING', 'БРОНЯ', (d, t) => { d.php += ceil(t * .6); d.armor += .1 * t; }],
  ['nests', 1, 'TURRET NESTS', 'ТУРЕЛИ', (d, t) => d.turrets += .14 * t],
  ['regen', 1, 'REGENERATION', 'РЕГЕНЕРАЦИЯ', (d, t) => d.regen += t],
  ['grid', 1, 'SHIELD GRID', 'ЩИТЫ', (d, t) => d.gens += ceil(t / 2)],
  ['mega', 1, 'MEGASTRUCTURE', 'МЕГАСТРОЙ', (d, t) => d.big += t],
  ['volat', 1, 'VOLATILE', 'ВЗРЫВЧАТКА', (d, t) => d.vol += .05 * t],
  ['hangar', 1, 'HANGARS', 'АНГАРЫ', (d, t) => d.hang += t],
  ['dense', 1, 'DENSE SHELLS', 'ПЛОТНЫЕ ОБОЛОЧКИ', (d, t) => d.rings += ceil(t / 2)],
  ['mobile', 1, 'MOBILE BASES', 'ПОДВИЖНЫЕ БАЗЫ', (d, t) => d.smove *= 1 + .35 * t],
  ['mirror', 1, 'MIRROR HULL', 'ЗЕРКАЛА', (d, t) => d.reflect += .09 * t],
  ['grav', 2, 'HEAVY GRAVITY', 'СИЛЬНАЯ ГРАВИТАЦИЯ', (d, t) => d.grav *= 1 + .22 * t],
  ['bodies', 2, 'CROWDED SKY', 'ТЕСНОЕ НЕБО', (d, t) => d.bodies += ceil(t / 2)],
  ['holes', 2, 'ROGUE HOLE', 'БЛУЖДАЮЩАЯ ДЫРА', (d, t) => d.holes += t],
  ['storm', 2, 'SOLAR STORM', 'СОЛНЕЧНЫЙ ШТОРМ', (d, t) => d.flare += t],
  ['fastb', 2, 'HYPER BALL', 'ГИПЕРШАР', (d, t) => d.ball *= 1 + .07 * t],
  ['tiny', 2, 'SMALL SHIP', 'МАЛЫЙ КОРАБЛЬ', (d, t) => d.pad *= 1 - .07 * t],
  ['fog', 2, 'DARK NEBULA', 'ТЁМНАЯ ТУМАННОСТЬ', (d, t) => d.fog += t],
  ['meteor', 2, 'METEOR SHOWER', 'МЕТЕОРНЫЙ ДОЖДЬ', (d, t) => d.meteor += t],
  ['flux', 2, 'TIME FLUX', 'СКАЧКИ ВРЕМЕНИ', (d, t) => d.flux += t],
  ['drift', 2, 'DRIFTING WORLDS', 'ДРЕЙФ МИРОВ', (d, t) => d.drift += t],
  ['pulsar', 2, 'PULSAR', 'ПУЛЬСАР', (d, t) => d.pulsar += t],
  ['scarce', 2, 'SCARCITY', 'ДЕФИЦИТ', (d, t) => d.drop *= 1 - .12 * t],
  ['glitch', 2, 'GLITCHED DROPS', 'СБОЙНЫЕ БОНУСЫ', (d, t) => d.cursed += .09 * t],
  ['wind', 2, 'ION WIND', 'ИОННЫЙ ВЕТЕР', (d, t) => d.wind += t],
];
const baseD = () => ({
  count: 1, fire: 1, ehp: 1, espd: 1, dive: 1, bspd: 1, elite: 0, reinf: 0, bomb: 0, revenge: 0, cloak: 0,
  php: 0, armor: 0, turrets: 0, regen: 0, gens: 0, big: 0, vol: 0, hang: 0, rings: 0, smove: 1, reflect: 0,
  grav: 1, bodies: 0, holes: 0, flare: 0, ball: 1, pad: 1, fog: 0, meteor: 0, flux: 0, drift: 0, pulsar: 0, drop: 1, cursed: 0, wind: 0,
  score: 1,
});

// CATALOG[type][0..119]: 15 threat levels x 8 variants each, deterministic
const CATALOG = [[], [], []];
const LEVELS = 15, VARIANTS = 8;
for (let ty = 0; ty < 3; ty++) {
  const own = [], other = [];
  MODS.forEach((m, i) => (m[1] == ty ? own : other).push(i));
  const seen = new Set();
  for (let i = 0; i < LEVELS * VARIANTS; i++) {
    const lvl = 1 + floor(i / VARIANTS), r = mulberry(ty * 7919 + i * 104729 + 13);
    let mods;
    for (let tries = 0; tries < 60; tries++) {
      const k = lvl <= 2 ? 1 : lvl <= 5 ? 1 + (r() < .65) : lvl <= 10 ? 2 + (r() < .4) : 3;
      const chosen = [r.pick(own)];
      while (chosen.length < k) { const c = r() < .75 ? r.pick(own) : r.pick(other); if (!chosen.includes(c)) chosen.push(c); }
      const tiers = new Array(k).fill(1);
      let left = lvl + (k - 1) - k;
      for (let n = 0; left > 0 && n < 300; n++) { const j = r.i(0, k - 1); if (tiers[j] < 5) { tiers[j]++; left--; } }
      tiers.sort((a, b) => b - a);                       // the sector's own modifier leads and is the strongest
      mods = chosen.map((c, j) => [c, tiers[j]]);
      const sig = mods.map(m => m.join(':')).sort().join(',');
      if (!seen.has(sig)) { seen.add(sig); break; }
    }
    CATALOG[ty].push({ id: 'AFX'[ty] + '-' + String(i + 1).padStart(3, '0'), type: ty, lvl, mods });
  }
}
function makeD(en) {
  const d = baseD();
  for (const [mi, t] of en.mods) MODS[mi][4](d, t);
  d.score = +(1 + en.lvl * .12).toFixed(2);
  return d;
}
// three cards: one of each type, at threat levels around the current round
const BOSS_OF = [[0, 4], [1, 3], [2, 3]], EQ_BOSS_P = .3;      // any sector may hide the Equation (boss 5) instead of its own
function offerSectors(round) {
  const base = min(LEVELS, round), offs = shuffle([-1, 0, 2]), plan = skPlan();      // the maths theme belongs to the round, whatever the sector
  return [0, 1, 2].map(ty => {
    const lvl = clamp(base + offs[ty], 1, LEVELS);
    const en = CATALOG[ty][(lvl - 1) * VARIANTS + rndi(0, VARIANTS - 1)];
    return { ...en, plan, req: mgPlan(plan.theme), boss: chance(EQ_BOSS_P) ? 5 : BOSS_OF[ty][(round + (ty == 2 ? 1 : 0)) % 2 ^ (chance(.2) ? 1 : 0)] };
  });
}
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V'];
const modName = (mi, t) => Lp(MODS[mi], 2) + ' ' + ROMAN[t];
