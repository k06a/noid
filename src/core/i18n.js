// ---------- languages and strings ----------
// Every string in the source is a pair [english, russian]. The other 25 languages live in src/lang/<id>.json,
// keyed by the English text; the build packs them into one block (window.__lang) that arrives right after this
// chunk. A string with no translation yet simply shows in English, so new strings can be added as [en, ru] pairs
// anywhere and translated later: `npm run i18n` lists what each language still lacks.
// Text is looked up when it is drawn, so the language can change at any moment, in the middle of a round too.
//
// The list, its codes and its order are those of k06a/pickit. f: 1 = written with the system font (a script the
// pixel font does not have), 2 = right-to-left.
const LANGS = [
  ['en', 'ENGLISH'], ['zh', '中文', 1], ['hi', 'हिन्दी', 1], ['es', 'ESPAÑOL'], ['ar', 'العربية', 3], ['fr', 'FRANÇAIS'], ['bn', 'বাংলা', 1],
  ['pt', 'PORTUGUÊS'], ['ru', 'РУССКИЙ'], ['uk', 'УКРАЇНСЬКА'], ['be', 'БЕЛАРУСКАЯ'], ['id', 'INDONESIA'], ['ur', 'اردو', 3], ['de', 'DEUTSCH'],
  ['ja', '日本語', 1], ['mr', 'मराठी', 1], ['te', 'తెలుగు', 1], ['tr', 'TÜRKÇE'], ['ta', 'தமிழ்', 1], ['vi', 'TIẾNG VIỆT', 1], ['ko', '한국어', 1],
  ['fa', 'فارسی', 3], ['it', 'ITALIANO'], ['sw', 'KISWAHILI'], ['pa', 'ਪੰਜਾਬੀ', 1], ['th', 'ไทย', 1], ['fil', 'FILIPINO'],
].map(([id, name, f = 0]) => ({ id, name, sys: !!(f & 1), rtl: !!(f & 2) }));
const langOf = id => LANGS.find(l => l.id == id);
// LID: the language in use. LANG: which column of a source pair is its base text (1 for Russian, else 0), kept so
// that plain pair[LANG] still works. RTL: the language runs right to left. DICT: english -> translation.
let LID = 'en', LANG = 0, RTL = false, LSYS = false, DICT = null;
function langDefault() {
  const saved = store.get('lang', null);
  if (saved === 1 || saved === 0) return saved ? 'ru' : 'en';          // builds before 0.24 stored 0 / 1
  if (langOf(saved)) return saved;
  for (const tag of navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || 'en']) {
    let b = ('' + tag).toLowerCase().split(/[-_]/)[0];
    if (b == 'tl') b = 'fil';
    if (langOf(b)) return b;
  }
  return 'en';
}
// the packed translations: line 0 is "\tkey\tkey…", then one line per language, "id\tvalue\tvalue…" in key order
function langLoad() {
  DICT = null;
  const src = window.__lang;
  if (!src || LID == 'en' || LID == 'ru') return;
  const rows = src.split('\n'), keys = rows[0].split('\t'), row = rows.find(r => r.startsWith(LID + '\t'));
  if (!row) return;
  DICT = new Map();
  row.split('\t').forEach((v, i) => { if (i && v) DICT.set(keys[i], v); });
}
function setLang(id, save) {
  const l = langOf(id) || LANGS[0];
  LID = l.id; LANG = LID == 'ru' ? 1 : 0; RTL = l.rtl; LSYS = l.sys;
  if (save) store.set('lang', LID);
  langLoad();
  document.documentElement.lang = LID;
  if (typeof textReset == 'function') textReset();
  if (typeof resize == 'function') resize();
}
window.__langReady = () => { langLoad(); if (typeof textReset == 'function') textReset(); };
// a pair in the language in use. A text with numbers in it ('TIME IN 20 MIN?') is also looked up with every
// number replaced by # ('TIME IN # MIN?'), and the numbers are put back into the translation in the same order.
function L(en, ru) {
  if (LANG) return ru;
  if (!DICT) return en;
  let v = DICT.get(en);
  if (v === undefined) {
    v = en;
    if (/\d/.test(en)) {
      const t = DICT.get(en.replace(/\d+/g, '#'));
      if (t) { const n = en.match(/\d+/g); let i = 0; v = t.replace(/#/g, () => n[i++]); }
    }
    DICT.set(en, v);
  }
  return v;
}
const Lp = (a, o = 0) => L(a[o], a[o + 1]);      // a pair inside a longer array, starting at o
const STR = {
  sub: ['GRAVITY BREAKER', 'ГРАВИТАЦИОННЫЙ ПРОРЫВ'],
  start: ['TAP TO START', 'КОСНИСЬ, ЧТОБЫ НАЧАТЬ'],
  startKb: ['CLICK OR PRESS SPACE', 'КЛИК ИЛИ ПРОБЕЛ'],
  loading: ['LOADING', 'ЗАГРУЗКА'],
  update: ['UPDATE', 'ОБНОВЛЕНИЕ'], updAvail: ['UPDATE AVAILABLE', 'ДОСТУПНО ОБНОВЛЕНИЕ'], whatsNew: ["WHAT'S NEW", 'ЧТО НОВОГО'],
  updNow: ['UPDATE NOW', 'ОБНОВИТЬ'], later: ['LATER', 'ПОЗЖЕ'], gotIt: ['OK', 'ПОНЯТНО'],
  best: ['BEST', 'РЕКОРД'], top: ['TOP 10', 'ТОП 10'], yourName: ['ENTER YOUR NAME', 'ВВЕДИ ИМЯ'], back: ['BACK', 'НАЗАД'],
  empty: ['NO SCORES YET', 'ПОКА ПУСТО'], pilot: ['PILOT', 'ПИЛОТ'], place: ['PLACE', 'МЕСТО'],
  sound: ['SOUND', 'ЗВУК'], lang: ['LANGUAGE', 'ЯЗЫК'],
  newGame: ['NEW GAME', 'НОВАЯ ИГРА'], slotsFull: ['NO ROOM: DELETE A SAVE WITH ×', 'НЕТ МЕСТА: УДАЛИ ОДНО КРЕСТИКОМ ×'], rename: ['RENAME', 'ИМЯ'], pilotName: ["PILOT'S NAME", 'ИМЯ ПИЛОТА'],
  slotDel: ['DELETE THIS SAVE?', 'УДАЛИТЬ СОХРАНЕНИЕ?'], slotGone: ['ITS PROGRESS WILL BE LOST FOR GOOD', 'ЕГО ПРОГРЕСС ПРОПАДЁТ НАВСЕГДА'], del: ['DELETE', 'УДАЛИТЬ'], cancel: ['CANCEL', 'ОТМЕНА'],
  on: ['ON', 'ВКЛ'], off: ['OFF', 'ВЫКЛ'],
  h1: ['SWIPE ANYWHERE - FLY', 'СВАЙП ГДЕ УГОДНО - ПОЛЁТ'],
  h2: ['FIRE IS AUTOMATIC', 'ОГОНЬ - АВТОМАТИЧЕСКИЙ'],
  h1k: ['MOUSE / ARROWS - FLY', 'МЫШЬ / СТРЕЛКИ - ПОЛЁТ'],
  h2k: ['FIRE IS AUTOMATIC', 'ОГОНЬ - АВТОМАТИЧЕСКИЙ'],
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
  mguns: ['MATH GUNS', 'МАТЕМ. ПУШКИ'], mgNeed: ['ZERO OUT: ', 'ОБНУЛИ ЧИСЕЛ: '], mgRl: ['RELOAD ', 'ПЕРЕЗАР. '], sec: ['S', 'С'],
  mgFixed: ['ALWAYS ON BOARD', 'ВСЕГДА НА БОРТУ'], mgFull: ['GUN SLOTS FULL', 'СЛОТЫ ПУШЕК ЗАНЯТЫ'], noCoins: ['NOT ENOUGH COINS', 'НЕ ХВАТАЕТ МОНЕТ'], magMax: ['MAGAZINE MAXED', 'МАГАЗИН НА МАКСИМУМЕ'],
  newGun: ['NEW GUN', 'НОВАЯ ПУШКА'], numHint: ['ZERO THE NUMBERS WITH ÷ AND -', 'ОБНУЛИ ЧИСЛА КНОПКАМИ ÷ И -'], numHintK: ['ZERO THE NUMBERS: KEYS 1-6', 'ОБНУЛИ ЧИСЛА: КЛАВИШИ 1-6'],
  hangar: ['HANGAR', 'АНГАР'], shipsHdr: ['SHIP', 'КОРАБЛЬ'], full: ['ALL SLOTS TAKEN', 'ВСЕ СЛОТЫ ЗАНЯТЫ'], slots: ['SLOTS', 'СЛОТЫ'], arts: ['ARTIFACTS', 'АРТЕФАКТЫ'], equip: ['FIT', 'ПОСТАВИТЬ'], remove: ['REMOVE', 'СНЯТЬ'],
  scrap: ['SCRAP', 'РАЗОБРАТЬ'], sure: ['SURE?', 'ТОЧНО?'], startBtn: ['START', 'СТАРТ'], locked: ['ROUNDS TO CLEAR: ', 'ПРОЙДИ РАУНДОВ: '],
  noArts: ['BEAT BOSSES TO FIND ARTIFACTS', 'ПОБЕЖДАЙ БОССОВ, ЧТОБЫ НАЙТИ АРТЕФАКТЫ'], tapArt: ['TAP AN ARTIFACT TO COMPARE', 'КОСНИСЬ АРТЕФАКТА ДЛЯ СРАВНЕНИЯ'],
  artifact: ['ARTIFACT', 'АРТЕФАКТ'], revive: ['PHOENIX!', 'ФЕНИКС!'], phased: ['PHASED', 'СКВОЗЬ'], noRoom: ['HOLD FULL - SCRAPPED', 'НЕТ МЕСТА - РАЗОБРАН'],
  next: ['CONTINUE', 'ДАЛЬШЕ'], salvage: ['SALVAGE', 'ТРОФЕИ'], tapCap: ['TAP A CAPSULE', 'КОСНИСЬ КАПСУЛЫ'],
  launch: ['TAP TO LAUNCH', 'КОСНИСЬ ДЛЯ ЗАПУСКА'], launchKb: ['SPACE TO LAUNCH', 'ПРОБЕЛ - ЗАПУСК'],
  fire: ['FIRE', 'ОГОНЬ'], auto: ['AUTO', 'АВТО'],
  collapse: ['COLLAPSE', 'КОЛЛАПС'], ringDown: ['RING DOWN', 'КОЛЬЦО СБИТО'], ignite: ['IGNITED', 'ПОДЖОГ'],
  reinf: ['REINFORCEMENTS', 'ПОДКРЕПЛЕНИЕ'],
  snova: ['SUPERNOVA', 'СВЕРХНОВАЯ'], shatter: ['SHATTERED', 'РАЗРУШЕНА'], devoured: ['DEVOURED', 'ПОГЛОЩЕНА'], merger: ['MERGER', 'СЛИЯНИЕ'],
  // weapons
  w_pulse: ['PULSE', 'ИМПУЛЬС'], w_arrow: ['ARROWS', 'СТРЕЛЫ'], w_rocket: ['ROCKETS', 'РАКЕТЫ'], w_swarm: ['SWARM', 'РОЙ РАКЕТ'], w_cluster: ['CLUSTER', 'КАССЕТА'], w_rico: ['RICOCHET', 'РИКОШЕТ'], w_laser: ['LASER', 'ЛАЗЕР'],
  g_bx: ['BARRELS ×', 'СТВОЛЫ ×'], g_bp: ['BARRELS +', 'СТВОЛЫ +'], g_rx: ['FIRE RATE ×', 'ТЕМП ×'], lostBarrel: ['-1 BARREL', '-1 СТВОЛ'],
  w_plasma: ['PLASMA', 'ПЛАЗМА'], w_arc: ['ARC', 'МОЛНИЯ'], w_rail: ['RAILGUN', 'РЕЛЬСА'], w_nova: ['SINGULARITY', 'СИНГУЛЯРНОСТЬ'],
  // bonuses
  b_multi: ['MULTIBALL', 'МУЛЬТИШАР'], b_wide: ['WIDE', 'ШИРЕ'], b_magnet: ['MAGNET', 'МАГНИТ'], b_fire: ['FIREBALL', 'ОГНЕШАР'], b_shield: ['BARRIER', 'БАРЬЕР'],
  b_smart: ['SHOCKWAVE', 'УДАРНАЯ ВОЛНА'], b_drone: ['WINGMEN', 'ВЕДОМЫЕ'], stolen: ['STOLEN!', 'УКРАЛ!'],
  b_power: ['DAMAGE ×2', 'УРОН ×2'], b_ghost: ['PHASE SHIFT', 'ПРИЗРАК'], b_reload: ['FAST RELOAD', 'БЫСТРАЯ ПЕРЕЗАРЯДКА'], b_heavy: ['HEAVY BALL', 'ТЯЖЁЛЫЙ ШАР'], b_emp: ['ENEMY GUNS OFF', 'ВРАГИ НЕ СТРЕЛЯЮТ'],
  b_repair: ['REPAIR', 'РЕМОНТ'], b_slow: ['TIME WARP', 'ЗАМЕДЛЕНИЕ'], b_x2: ['SCORE ×2', 'ОЧКИ ×2'],
  c_shrink: ['SHRINK!', 'СЖАТИЕ!'], c_fast: ['OVERDRIVE!', 'РАЗГОН!'], c_drain: ['LEAK!', 'УТЕЧКА!'], c_jam: ['JAMMED!', 'ЗАКЛИНИЛО!'],
  // bosses
  bs0: ['OVERSEER', 'НАДЗИРАТЕЛЬ'], bs1: ['CITADEL', 'ЦИТАДЕЛЬ'], bs2: ['THE MAW', 'ПАСТЬ'], bs3: ['HELIARCH', 'ГЕЛИАРХ'], bs4: ['STAR WYRM', 'ЗВЁЗДНЫЙ ЗМЕЙ'], bs5: ['EQUATION', 'УРАВНЕНИЕ'],
  hullHint: ['BREAK THE ARMOUR, THEN SOLVE THE CORE', 'ПРОБЕЙ БРОНЮ, ПОТОМ РЕШИ ЯДРО'], coreOpen: ['CORE OPEN', 'ЯДРО ОТКРЫТО'], armour: ['ARMOUR', 'БРОНЯ'],
  linkHint: ['LINKED: ONE SHOT HITS THEM ALL', 'СВЯЗАНЫ: ВЫСТРЕЛ БЬЁТ ПО ВСЕМ'],
  // the parts of a round and the skill model (game/skill.js)
  phWarm: ['WARM-UP', 'РАЗМИНКА'], phTheme: ['THEME', 'ТЕМА'], phNew: ['NEW', 'НОВОЕ'], phMix: ['ALL TOGETHER', 'ВСЁ ВМЕСТЕ'],
  sk_link: ['LINKED NUMBERS', 'СВЯЗАННЫЕ ЧИСЛА'], sk_clock: ['CLOCKS', 'ЧАСЫ'], sk_iq: ['INEQUALITIES', 'НЕРАВЕНСТВА'], sk_ring: ['SHIELD RINGS', 'КОЛЬЦА ЩИТОВ'], sk_frac: ['FRACTIONS', 'ДРОБИ'],
  acc: ['ACCURACY', 'ТОЧНОСТЬ'], steps: ['STEPS / FEWEST', 'ШАГИ / МИНИМУМ'], mlvl: ['MATHS LEVEL', 'УРОВЕНЬ ЗАДАЧ'],
  smart: ['SMART ROUND', 'СМАРТ-РАУНД'], shots: ['SHOTS', 'ВЫСТРЕЛЫ'], smGoal: ['ZERO THEM ALL WITH THESE SHOTS', 'ОБНУЛИ ВСЕ ЭТИМИ ВЫСТРЕЛАМИ'], smMore: ['SHOTS LEFT OVER = BIGGER PRIZE', 'ОСТАТОК ВЫСТРЕЛОВ = БОЛЬШЕ ПРИЗ'],
  smWin: ['SOLVED', 'РЕШЕНО'], smOut: ['OUT OF SHOTS', 'ВЫСТРЕЛЫ КОНЧИЛИСЬ'], smFree: ['NO PENALTY, TRY AGAIN', 'ШТРАФА НЕТ, ПРОБУЙ ЕЩЁ'], retry: ['RETRY', 'ЗАНОВО'], skip: ['SKIP', 'ПРОПУСК'],
  ringHint: ['SHOOT WHEN ALL THE WINDOWS FACE YOU', 'СТРЕЛЯЙ, КОГДА ВСЕ ОКНА СМОТРЯТ НА ТЕБЯ'],
  eqHint: ['EVERY SHOT REWRITES IT', 'КАЖДЫЙ ВЫСТРЕЛ МЕНЯЕТ ЕГО'], eqFree: ['FREED', 'СВОБОДЕН'], eqWrap: ['NEW LAYER', 'НОВЫЙ СЛОЙ'],
};
function T(k) { const s = STR[k]; return s ? L(s[0], s[1]) : k; }
setLang(langDefault());
