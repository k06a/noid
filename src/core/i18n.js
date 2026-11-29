// ---------- strings: [english, russian] ----------
let LANG = store.get('lang', (navigator.language || 'en').toLowerCase().startsWith('ru') ? 1 : 0);
const STR = {
  sub: ['GRAVITY BREAKER', 'ГРАВИТАЦИОННЫЙ ПРОРЫВ'],
  start: ['TAP TO START', 'КОСНИСЬ, ЧТОБЫ НАЧАТЬ'],
  startKb: ['CLICK OR PRESS SPACE', 'КЛИК ИЛИ ПРОБЕЛ'],
  loading: ['LOADING', 'ЗАГРУЗКА'],
  best: ['BEST', 'РЕКОРД'],
  sound: ['SOUND', 'ЗВУК'],
  on: ['ON', 'ВКЛ'], off: ['OFF', 'ВЫКЛ'],
  h1: ['SWIPE ANYWHERE - MOVE', 'СВАЙП ГДЕ УГОДНО - ДВИЖЕНИЕ'],
  h2: ['FIRE IS AUTOMATIC', 'ОГОНЬ - АВТОМАТИЧЕСКИЙ'],
  h1k: ['MOUSE / ARROWS - MOVE', 'МЫШЬ / СТРЕЛКИ - ДВИЖЕНИЕ'],
  h2k: ['FIRE IS AUTOMATIC (F)', 'ОГОНЬ - АВТОМАТИЧЕСКИЙ (F)'],
  h3: ['GRAVITY BENDS EVERYTHING', 'ГРАВИТАЦИЯ ГНЁТ ВСЁ'],
  round: ['ROUND', 'РАУНД'], wave: ['WAVE', 'ВОЛНА'], boss: ['BOSS', 'БОСС'],
  choose: ['CHOOSE YOUR SECTOR', 'ВЫБЕРИ СЕКТОР'],
  threat: ['THREAT', 'УГРОЗА'], reward: ['SCORE', 'ОЧКИ'],
  tA: ['ASSAULT', 'ШТУРМ'], tF: ['FORTRESS', 'КРЕПОСТЬ'], tX: ['ANOMALY', 'АНОМАЛИЯ'],
  dA: ['SWARMS OF INVADERS', 'ПОЛЧИЩА ЗАХВАТЧИКОВ'], dF: ['STATIONS AND DYSON SPHERES', 'СТАНЦИИ И СФЕРЫ ДАЙСОНА'], dX: ['STARS, PLANETS, BLACK HOLES', 'ЗВЁЗДЫ, ПЛАНЕТЫ, ЧЁРНЫЕ ДЫРЫ'],
  base: ['STANDARD CONDITIONS', 'СТАНДАРТНЫЕ УСЛОВИЯ'],
  pause: ['PAUSE', 'ПАУЗА'], resume: ['RESUME', 'ПРОДОЛЖИТЬ'], quit: ['QUIT', 'ВЫЙТИ'], again: ['PLAY AGAIN', 'ЕЩЁ РАЗ'], menu: ['MENU', 'МЕНЮ'],
  over: ['GAME OVER', 'КОНЕЦ ИГРЫ'], newBest: ['NEW RECORD!', 'НОВЫЙ РЕКОРД!'],
  score: ['SCORE', 'СЧЁТ'], reached: ['REACHED', 'ПРОЙДЕНО'],
  clear: ['SECTOR CLEAR', 'СЕКТОР ЗАЧИЩЕН'], waveClear: ['WAVE CLEAR', 'ВОЛНА ОТБИТА'],
  warning: ['WARNING', 'ТРЕВОГА'], incoming: ['BOSS INCOMING', 'ПРИБЛИЖАЕТСЯ БОСС'],
  kills: ['KILLS', 'УНИЧТОЖЕНО'], maxCombo: ['MAX COMBO', 'МАКС. КОМБО'], bonus: ['BONUS', 'БОНУС'], hull: ['HULL', 'КОРПУС'], repaired: ['REPAIRED', 'РЕМОНТ'],
  next: ['CONTINUE', 'ДАЛЬШЕ'],
  launch: ['TAP TO LAUNCH', 'КОСНИСЬ ДЛЯ ЗАПУСКА'], launchKb: ['SPACE TO LAUNCH', 'ПРОБЕЛ - ЗАПУСК'],
  fire: ['FIRE', 'ОГОНЬ'], auto: ['AUTO', 'АВТО'],
  collapse: ['COLLAPSE', 'КОЛЛАПС'], ringDown: ['RING DOWN', 'КОЛЬЦО СБИТО'], ignite: ['IGNITED', 'ПОДЖОГ'],
  reinf: ['REINFORCEMENTS', 'ПОДКРЕПЛЕНИЕ'],
  // weapons
  w_pulse: ['PULSE', 'ИМПУЛЬС'], w_arrow: ['ARROWS', 'СТРЕЛЫ'], w_rocket: ['ROCKETS', 'РАКЕТЫ'], w_swarm: ['SWARM', 'РОЙ РАКЕТ'], w_cluster: ['CLUSTER', 'КАССЕТА'], w_rico: ['RICOCHET', 'РИКОШЕТ'], w_laser: ['LASER', 'ЛАЗЕР'],
  g_bx: ['BARRELS ×', 'СТВОЛЫ ×'], g_bp: ['BARRELS +', 'СТВОЛЫ +'], g_rx: ['FIRE RATE ×', 'ТЕМП ×'], lostBarrel: ['-1 BARREL', '-1 СТВОЛ'],
  w_plasma: ['PLASMA', 'ПЛАЗМА'], w_arc: ['ARC', 'МОЛНИЯ'], w_rail: ['RAILGUN', 'РЕЛЬСА'], w_nova: ['SINGULARITY', 'СИНГУЛЯРНОСТЬ'],
  // bonuses
  b_multi: ['MULTIBALL', 'МУЛЬТИШАР'], b_wide: ['WIDE', 'ШИРЕ'], b_magnet: ['MAGNET', 'МАГНИТ'], b_fire: ['FIREBALL', 'ОГНЕШАР'], b_shield: ['BARRIER', 'БАРЬЕР'],
  b_repair: ['REPAIR', 'РЕМОНТ'], b_slow: ['TIME WARP', 'ЗАМЕДЛЕНИЕ'], b_x2: ['SCORE ×2', 'ОЧКИ ×2'],
  c_shrink: ['SHRINK!', 'СЖАТИЕ!'], c_fast: ['OVERDRIVE!', 'РАЗГОН!'], c_drain: ['LEAK!', 'УТЕЧКА!'], c_jam: ['JAMMED!', 'ЗАКЛИНИЛО!'],
  // bosses
  bs0: ['OVERSEER', 'НАДЗИРАТЕЛЬ'], bs1: ['CITADEL', 'ЦИТАДЕЛЬ'], bs2: ['THE MAW', 'ПАСТЬ'], bs3: ['HELIARCH', 'ГЕЛИАРХ'], bs4: ['STAR WYRM', 'ЗВЁЗДНЫЙ ЗМЕЙ'],
};
function T(k) { const s = STR[k]; return s ? s[LANG] : k; }
