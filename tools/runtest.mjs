// Progress must outlive an update: an old profile is read without losing anything (fields a newer build wrote
// included), and a run in flight comes back after the page is reloaded, by a tap on its save or by itself after
// UPDATE NOW.   node tools/build.mjs --dev && node tools/runtest.mjs
import { open } from './harness.mjs';
const file = process.argv[2] || 'dist/dev.html';
let fails = 0;
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
// a profile as builds before v0.33 wrote it (artifacts fitted ship by ship, no skill model, no slots), plus one
// field this build has never heard of
const OLD = { noid_meta: JSON.stringify({ ship: 2, arts: [{ id: 1, r: 1, k: 'dmg', t: 0, s: { dmg: 20 } }, { id: 2, r: 3, k: 'hull', t: 1, s: { hull: 30 } }], eq: [[], [], [1, 0]], nid: 3, cleared: 7, mg: ['d2', 's2', 'nosuchgun'], mag: { s1: 2 }, coins: 340, zeroed: 55, fromTheFuture: { a: [1, 2, 3] } }),
  noid_best: '48210', noid_name: '"ANTON"', noid_lang: '"en"', noid_seenVer: '"0.20.0"' };

const t = await open(file);
const ev = (f, ...a) => t.page.evaluate(f, ...a);
const dump = () => ev(() => { const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); o[k] = localStorage.getItem(k); } return o; });
// headless Chrome now and then drops file:// storage across a reload, so every boot is given its storage outright:
// what is under test is the game starting from that storage, as a new build would
const boot = async (o, wait = 1500) => {
  await t.page.evaluateOnNewDocument(o => { localStorage.clear(); for (const k in o) localStorage.setItem(k, o[k]); }, o);
  await t.page.reload(); await t.sleep(wait);
};
const st = () => ev(() => ({ ...NOID.info(), slot: NOID.slots.slot, ui: NOID.slots.ui, run: NOID.run(), paused, lives: P.perk.revive, shield: P.shield, wpn: P.wpn && P.wpn.id, wl: P.perk.wl, maxHp: P.max, saves: P.saves, cleared: meta.cleared }));
const tapSlot = async (s = 0) => { const u = (await st()).ui; await t.tap(u.slots[s][0], u.slots[s][1]); await t.sleep(1500); };

// ---- 1. an old profile in a new build ----
await boot(OLD);
ok(await ev(() => NOID.screen) == 'notes', 'the first start after an update shows what is new');
await ev(() => setScreen('title')); await t.sleep(300);
await tapSlot();
ok((await st()).scr == 'hangar', 'the old save opens the hangar');
ok(await ev(() => meta.ship == 2 && meta.coins == 340 && meta.cleared == 7 && meta.zeroed == 55 && meta.mag.s1 == 2 && meta.nid == 3 && store.get('best') == 48210 && store.get('name') == 'ANTON'), 'ship, coins, rounds, guns bought and the best score are all there');
ok(await ev(() => meta.arts.length == 2 && meta.arts[0].id == 1 && !('eq' in meta)), 'artifacts moved to the one ordered list, what the ship wore first');
ok(await ev(() => mgOrder().includes('s2') && !mgOrder().includes('nosuchgun') && SK_KINDS.every(k => meta.sk[k])), 'guns that no longer exist are passed over, the skill model is seeded');
ok(await ev(() => { meta.coins += 5; saveMeta(); const m = JSON.parse(localStorage.getItem('noid_meta')); return m.coins == 345 && m.fromTheFuture && m.fromTheFuture.a.join() == '1,2,3'; }), 'a field written by a newer build survives a save by this one');

// ---- 2. a run in flight survives a reload ----
await ev(() => { NOID.start(1, 3, 4); NOID.god(); paused = false; });
await t.sleep(600);
let s = await st();
ok(s.run && s.run.st == 1 && s.run.rn == 4 && s.run.wn == 1 && s.scr == 'play', 'a wave starts from a checkpoint');
// the second wave of round 4, with things a run collects: score, a weapon, perks, a bigger hull, a lost life
await ev(() => { score = 7000; kills = 40; P.perk.wl = 2; P.perk.rate = 1.5; P.max = 160; P.hp = 160; P.shield = 2; P.saves = 1; P.wpn = { id: Object.keys(WPN)[1], lvl: 2, ammo: 50, max: 80 }; for (const x of solids) x.dead = true; foes = []; numQueue = []; reinfLeft = 0; nextWave(); });
await ev(() => { score += 900; kills += 9; P.hp = 33; P.perk.revive--; });          // mid-wave: points scored, the hull hurt, a life gone
s = await st();
const sector = s.sector, lives = s.lives, wpn = s.wpn;
ok(s.run.wn == 2 && s.run.score == 7000 && s.waveN == 2, 'the next wave moves the checkpoint on');
await ev(() => NOID.runTouch());                                                      // what pagehide does
let d = await dump();
await boot(d);
s = await st();
ok(s.scr == 'title' && await ev(() => NOID.slots.used[0]) && JSON.parse(d.noid_run).wn == 2, 'after the reload the title is up and the run is in storage');
await t.shot('run-title');
await tapSlot();
s = await st();
ok(s.scr == 'play' && s.paused && s.roundN == 4 && s.waveN == 2 && s.sector == sector, 'a tap on the save flies on: same round, wave and sector, waiting on pause');
ok(s.score == 7000 && await ev(() => kills) == 40, 'score and kills are those of the start of the wave (nothing counted twice)');
ok(s.hp == 33 && s.lives == lives && s.maxHp == 160 && s.saves == 1, 'the hull and the lives are as they were when the page went away');
ok(s.wpn == wpn && s.wl == 2 && await ev(() => P.perk.rate == 1.5 && P.wpn.lvl == 2), 'the weapon and the perks came along');
ok(s.foes + s.solids > 0 && s.balls > 0 && await ev(() => mguns.length > 0), 'the wave is built again, with a ball and the guns');
await t.shot('run-resumed');
await ev(() => { paused = false; }); await t.sleep(1200);
ok((await st()).scr == 'play' && !t.errors.length, 'and it plays');

// ---- 3. UPDATE NOW in the middle of a run: straight back in, no detour ----
await ev(() => { paused = true; update = { version: '99.0.0', notes: [] }; });
// doUpdate without the navigation (the harness reloads with the storage below instead)
await ev(() => { if (NOID.runTouch(1)) store.set('seenVer', VERSION); });
d = await dump();
ok(JSON.parse(d.noid_run).go == 1, 'the update marks the run to fly on by itself');
await boot(d, 2500);
s = await st();
ok(s.scr == 'play' && s.paused && s.roundN == 4 && s.waveN == 2 && !s.run.go, 'the new page goes straight back into the run, on pause, and the mark is spent');

// ---- 4. the boss: a reload brings its warning back, not the fight half done ----
await ev(() => { for (const x of solids) x.dead = true; foes = []; numQueue = []; waveN = WAVES_PER_ROUND; nextWave(); NOID.runTouch(); });
d = await dump();
await boot(d); await tapSlot();
s = await st();
ok(s.scr == 'play' && s.waveN == 4 && s.waveState == 2, 'a checkpoint at the boss comes back to the boss warning');

// ---- 5. between rounds ----
await ev(() => { score = 9999; roundCleared(); setScreen('clear'); NOID.runTouch(); });
d = await dump();
ok(JSON.parse(d.noid_run).st == 0 && JSON.parse(d.noid_run).rn == 5, 'a round won moves the checkpoint to the next sector choice');
await boot(d); await tapSlot();
s = await st();
ok(s.scr == 'choose' && s.roundN == 5 && s.score >= 9999 && s.cleared >= 4, 'a reload after a round lands on the choice of the next one, the round counted as cleared');
await t.shot('run-choose');

// ---- 6. a checkpoint this build cannot rebuild falls back, one it cannot read is left alone ----
const bad = JSON.parse(d.noid_run);
Object.assign(bad, { st: 1, rn: 3, wn: 2, sec: { id: 'Z-999', type: 7, mods: 'none' }, ua: 'x', rs: null, sk: 7 });
await boot({ ...d, noid_run: JSON.stringify(bad) }); await tapSlot();
s = await st();
ok(s.scr == 'choose' && s.roundN == 3 && s.score == bad.score, 'a wave that cannot be rebuilt becomes the sector choice of its round, score and lives kept');
const odd = { ...bad, st: 1, rn: 6, wn: 3, sec: { id: 'A-001', type: 0, lvl: 2, mods: [[0, 2], [999, 1]], boss: 77, req: ['d2', 'nosuchgun'], plan: { theme: 'gone' } }, P: { hp: 'x', perk: { rate: 2, newPerk: 5 }, wpn: { id: 'nosuchweapon', ammo: 5 } } };
await boot({ ...d, noid_run: JSON.stringify(odd) }); await tapSlot();
s = await st();
ok(s.scr == 'play' && s.roundN == 6 && s.waveN == 3 && s.wpn === null && s.hp > 0 && await ev(() => P.perk.rate == 2 && !('newPerk' in P.perk) && sector.mods.length == 1 && sector.boss == BOSS_OF[0][0] && mgReq.join() == 'd2'), 'unknown modifiers, guns, weapons, perks and bosses are passed over, the rest of the run flies');
const future = JSON.stringify({ ...bad, v: 99 });
await boot({ ...d, noid_run: future }); await tapSlot();
s = await st();
ok(s.scr == 'hangar' && (await dump()).noid_run === future, 'a checkpoint from a newer build is not flown and not touched');

// ---- 7. a run that ended is not flown again ----
await ev(() => { NOID.start(0, 1, 2); });
await ev(() => { paused = false; P.perk.revive = 0; godMode = false; killPlayer(); });
await t.sleep(4500);                                // the last explosions run in slow motion
s = await st();
ok(s.scr == 'over' && !s.run && (await dump()).noid_run === undefined, 'game over drops the checkpoint');
await ev(() => { NOID.start(0, 1, 2); setScreen('title'); }); await t.sleep(300);
ok((await dump()).noid_run === undefined, 'leaving a run for the title drops it too');
await tapSlot();
ok((await st()).scr == 'hangar', 'and the save opens the hangar again');
// a second profile never sees the first one's run
await ev(() => { NOID.start(0, 1, 2); });
d = await dump();
ok(d.noid_run && await ev(() => { slotNew(1); return !NOID.runResume() && localStorage.getItem('noid_s1_run') === null; }), 'the run belongs to its save: a new profile has none');

await t.browser.close();
if (t.errors.length) { console.error([...new Set(t.errors)].join('\n')); process.exit(1); }
if (fails) { console.error(fails + ' failed'); process.exit(1); }
console.log('run ok');
