// Save slots: an old single-profile save must show up untouched as slot 1; new game, switching and deleting must
// never touch another slot.   node tools/build.mjs --dev && node tools/slottest.mjs
import { open } from './harness.mjs';
const file = process.argv[2] || 'dist/dev.html';
let fails = 0;
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const OLD = { noid_meta: JSON.stringify({ ship: 2, arts: [{ id: 1, r: 3, k: 'dmg', t: 0, s: { dmg: 20 } }], eq: [[], [], [1, 0]], nid: 2, cleared: 7, mg: ['d2', 's2'], mag: { s1: 2 }, coins: 340, zeroed: 55, pz: { s: 6.5, a: { cnt: .4 }, h: ['cnt'], n: 9, ok: 7 } }),
  noid_best: '48210', noid_name: '"ANTON"', noid_cross: '{"x":0.2,"d":40}', noid_mute: 'true', noid_lb: '[{"n":"ANTON","s":48210,"r":7,"t":0,"d":"2026-11-29"}]' };

const t = await open(file);
const dump = () => t.page.evaluate(() => { const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); o[k] = localStorage.getItem(k); } return o; });
const st = () => t.page.evaluate(() => ({ ...NOID.slots, scr: NOID.screen }));
// headless Chrome now and then drops file:// storage across a reload (seen on builds without slots too), so the
// reload carries a snapshot: what is under test is the game booting from that storage, not Chrome keeping it
const reload = async () => {
  if (await t.page.evaluate(() => !!localStorage.getItem('test_seeded'))) await t.page.evaluateOnNewDocument(o => { localStorage.clear(); for (const k in o) localStorage.setItem(k, o[k]); }, await dump());
  await t.page.reload(); await t.sleep(1500);
};
const tapAt = async p => { await t.tap(p[0], p[1]); await t.sleep(250); };
// a save made by a build without slots
// seeded before the page's own scripts run, once (a write from a finished page can race the reload)
await t.page.evaluateOnNewDocument(o => { if (localStorage.getItem('test_seeded')) return; localStorage.clear(); for (const k in o) localStorage.setItem(k, o[k]); localStorage.setItem('noid_seenVer', JSON.stringify('99.0.0')); localStorage.setItem('test_seeded', '1'); }, OLD);
await reload();
let s = await st();
ok(s.slot == 0 && s.used.join() == 'true,false,false,false,false', 'the old save is the first profile, and the only one');
let d = await dump();
ok(Object.keys(OLD).every(k => d[k] === OLD[k]), 'nothing in storage changed by just opening the title');
await t.shot('slots-title');
await tapAt(s.ui.slots[0]); await t.sleep(1500);
ok((await st()).scr == 'hangar', 'tap on the slot opens the hangar');
ok(await t.page.evaluate(() => meta.ship == 2 && meta.coins == 340 && meta.cleared == 7 && meta.zeroed == 55 && meta.arts.length == 1 && meta.pz.s == 6.5 && meta.mg.slice(0, 2).join() == 'd2,s2' && meta.mag.s1 == 2 && store.get('best') == 48210 && store.get('name') == 'ANTON'), 'the old progress is all there');
// new game: the button on top, the new card appears under the old one
await t.page.evaluate(() => setScreen('title')); await t.sleep(300);
s = await st();
ok(s.ui.slots.filter(Boolean).length == 1 && s.ui.newGame[1] < s.ui.slots[0][1], 'only the profile that exists is listed, NEW GAME sits above it');
await tapAt(s.ui.newGame); await t.sleep(1500);
s = await st();
ok(s.scr == 'hangar' && s.slot == 1 && s.used.join() == 'true,true,false,false,false', 'NEW GAME makes a second profile and starts there');
ok(await t.page.evaluate(() => meta.coins == 0 && meta.cleared == 0 && meta.arts.length == 0 && store.get('best', 0) == 0), 'the new profile is clean');
await t.page.evaluate(() => { meta.coins = 5; meta.cleared = 1; saveMeta(); store.set('best', 111); });
d = await dump();
ok(Object.keys(OLD).every(k => d[k] === OLD[k]), 'playing in the second profile leaves the old save byte for byte');
ok(await t.page.evaluate(() => muted === true && mathPos && mathPos.x == .2 && lbGet().length == 1), 'sound, cross position and the top ten are shared by the device');
// rename, from the hangar
await tapAt(await t.page.evaluate(() => hg.ren)); await t.sleep(300);
ok((await st()).scr == 'rename', 'RENAME in the hangar opens the name entry');
await t.page.keyboard.type('masha'); await t.sleep(200);
await t.shot('slots-rename');
await t.page.keyboard.press('Enter'); await t.sleep(400);
d = await dump();
ok((await st()).scr == 'hangar' && d.noid_s1_name == '"MASHA"' && d.noid_name == '"ANTON"' && d.noid_lb === OLD.noid_lb, 'the new name is saved for this profile only, the top ten keeps its old lines');
await tapAt(await t.page.evaluate(() => hg.ren)); await t.sleep(300);
await t.page.keyboard.type('xx'); await t.page.keyboard.press('Escape'); await t.sleep(300);
ok((await st()).scr == 'hangar' && (await dump()).noid_s1_name == '"MASHA"', 'Esc leaves the name as it was');
// reload keeps the active slot
await reload();
s = await st();
ok(s.slot == 1 && await t.page.evaluate(() => meta.coins == 5), 'reload comes back to the profile that was active');
// up to the limit, then NEW GAME must refuse
for (let i = 2; i < 5; i++) { s = await st(); await tapAt(s.ui.newGame); await t.sleep(1500); await t.page.evaluate(() => setScreen('title')); await t.sleep(300); }
s = await st();
ok(s.slot == 4 && s.used.every(Boolean), 'NEW GAME fills up to five profiles');
await t.shot('slots-full');
await tapAt(s.ui.newGame); await t.sleep(600);
s = await st();
ok(s.scr == 'title' && s.slot == 4, 'NEW GAME at the limit does nothing but say so');
// delete: cancel, then confirm
await t.sleep(2300);
await tapAt(s.ui.del[1]);
s = await st(); ok(s.del == 1 && s.scr == 'title', '× asks first');
await t.shot('slots-delete');
await tapAt(s.ui.newGame); await t.sleep(900);      // a tap on what is behind the question does nothing
s = await st(); ok(s.del == 1 && s.scr == 'title' && s.slot == 4, 'the question blocks everything behind it');
await t.page.keyboard.press('Enter'); await t.sleep(250);
s = await st(); ok(s.del == 1 && s.used[1], 'Enter does not confirm');
await tapAt(s.ui.cancel);
s = await st(); ok(s.del == -1 && s.used.every(Boolean), 'CANCEL keeps the save');
const gap2 = s.ui.slots[2][1] - s.ui.slots[0][1];
await tapAt(s.ui.del[1]); s = await st(); await tapAt(s.ui.ok);
s = await st(); ok(s.del == -1 && s.used.join() == 'true,false,true,true,true' && s.slot == 4, 'DELETE removes only that profile');
ok(!s.ui.slots[1] && s.ui.slots[2][1] - s.ui.slots[0][1] < gap2, 'its card is gone and the ones below close the gap');
for (const k of [2, 3]) { await tapAt(s.ui.del[k]); s = await st(); await tapAt(s.ui.ok); s = await st(); }
// deleting the active profile moves to one that is left, and its data does not come back from memory
await tapAt(s.ui.del[4]); s = await st(); await tapAt(s.ui.ok);
s = await st(); ok(s.slot == 0 && s.used.join() == 'true,false,false,false,false', 'deleting the active profile falls back to the first one that is left');
ok(await t.page.evaluate(() => { saveMeta(); return meta.coins == 340 && localStorage.getItem('noid_s4_meta') === null; }), 'the deleted profile is gone from memory too');
d = await dump();
ok(Object.keys(OLD).filter(k => k != 'noid_meta').every(k => d[k] === OLD[k]) && JSON.parse(d.noid_meta).coins == 340, 'the old save survived all of it');
// deleting the last one leaves just the button; the next start makes a clean first profile
await tapAt(s.ui.del[0]); s = await st(); await tapAt(s.ui.ok);
s = await st(); ok(!s.used.some(Boolean) && !s.ui.slots.some(Boolean) && await t.page.evaluate(() => meta.coins == 0), 'the last save can be deleted too, and no card is left');
await t.tap(90, 100); await t.sleep(1500);
s = await st(); ok(s.scr == 'hangar' && s.slot == 0 && s.used[0], 'a tap anywhere with no saves starts the first profile');
await t.browser.close();
if (t.errors.length) { console.error([...new Set(t.errors)].join('\n')); process.exit(1); }
if (fails) { console.error(fails + ' failed'); process.exit(1); }
console.log('slots ok');
