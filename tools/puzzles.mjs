// Check of the rescue puzzles (late/puzzles.js). Needs the readable build: npm run dev -> dist/dev.html.
//   node tools/puzzles.mjs [dist/dev.html] [en|ru]
// 1. every kind at every level it can be asked at, many times over: two to four answers, all different, the
//    right one among them, the question fits the panel in both languages, nothing throws;
// 2. contact sheets of every kind (shots/puzzles-*.png) to look the drawings over;
// 3. the real thing: lose the last life, answer right (two lives, the skill goes up), lose it again, answer
//    wrong (the run ends, the skill goes down).
import fs from 'node:fs';
import path from 'node:path';
import { open, root } from './harness.mjs';
const lang = process.argv[3] || 'en';
const t = await open(process.argv[2] || 'dist/dev.html', { lang });
const ev = (f, ...a) => t.page.evaluate(f, ...a);
const fail = m => { console.error(m); process.exit(1); };
await t.sleep(1200);
await ev(() => { NOID.start(0, 1, 1); });
await t.sleep(800);
const kinds = await ev(() => NOID.pzKinds());
console.log(kinds.length, 'kinds:', kinds.map(k => k[0] + ' ' + k[1] + '-' + k[2]).join(', '));
const bad = await ev(() => {
  const out = [];
  for (const [k, lo, hi] of NOID.pzKinds()) for (let L = lo; L <= hi; L++) for (let i = 0; i < 80; i++) {
    let r;
    try { r = NOID.pzGen(k, L); } catch (e) { out.push(k + ' L' + L + ': ' + e.message); break; }
    const txt = r.o.filter(v => v !== null);
    if (r.n < 2 || r.n > 4 || !(r.a >= 0 && r.a < r.n) || new Set(txt).size != txt.length || txt.some(v => /NaN|undefined|Infinity/.test(v))) { out.push(k + ' L' + L + ': answers ' + JSON.stringify(r)); break; }
    if (Math.max(...r.qw) > 164) { out.push(k + ' L' + L + ': question too wide ' + r.qw); break; }
    if (i < 6) try { NOID.pzShot(k, L); } catch (e) { out.push(k + ' L' + L + ' draw: ' + e.message); break; }
  }
  return out;
});
if (bad.length) fail('broken puzzles:\n' + bad.join('\n'));
// pool sizes: how many kinds can come up at each skill level
console.log('kinds per level:', Array.from({ length: 15 }, (_, L) => kinds.filter(k => k[1] <= L && L <= k[2]).length).join(' '));

// contact sheets: each kind at its first, a middle and its last level
const shots = await ev(() => NOID.pzKinds().map(([k, lo, hi]) => [k, [...new Set([lo, Math.round((lo + hi) / 2), hi])].map(L => [L, NOID.pzShot(k, L)])]));
const sheet = await t.browser.newPage();
for (let i = 0; i < shots.length; i += 6) {
  const html = `<body style="margin:0;background:#111;color:#ccc;font:12px monospace"><div style="display:grid;grid-template-columns:repeat(3,auto);gap:6px;padding:6px;width:max-content">` +
    shots.slice(i, i + 6).map(([k, a]) => `<div><div>${k}</div>` + a.map(([L, u]) => `<img src="${u}" style="width:258px;image-rendering:pixelated;margin-right:3px">`).join('') + '</div>').join('') + '</div></body>';
  await sheet.setViewport({ width: 2500, height: 600, deviceScaleFactor: 1 });
  await sheet.setContent(html);
  await sheet.screenshot({ path: path.join(root, 'shots', `puzzles-${lang}-${i / 6 + 1}.png`), fullPage: true });
}
await sheet.close();
await t.page.bringToFront();
await t.sleep(300);
await ev(() => { paused = false; });      // the other tab took the focus, and losing focus pauses the game

// the real thing
await ev(() => { NOID.pzSkill(0); P.perk.revive = 0; NOID.hurt(); });
await t.sleep(900);
let info = await ev(() => NOID.pzInfo());
console.log('last life lost:', JSON.stringify(info));
if (!info.on) fail('no puzzle came up');
await t.shot('puzzle-open');
await t.tap(...info.at[info.a]);
await t.sleep(300);
await t.shot('puzzle-right');
await t.sleep(1500);
let st = await ev(() => ({ scr: NOID.screen, on: NOID.pzInfo().on, lives: P.perk.revive + 1, hp: P.hp, skill: NOID.pzInfo().skill, dead: P.dead }));
console.log('after a right answer:', JSON.stringify(st));
if (st.on || st.lives != 2 || st.hp <= 0 || st.skill <= 0 || st.scr != 'play') fail('a right answer did not bring the ship back with two lives');
// a spare life left: no puzzle, the life is simply spent
await ev(() => NOID.hurt());
await t.sleep(400);
st = await ev(() => ({ on: NOID.pzInfo().on, lives: P.perk.revive + 1 }));
if (st.on || st.lives != 1) fail('a spare life should be spent without a puzzle: ' + JSON.stringify(st));
// the keyboard picks an answer too; a wrong one ends the run
await ev(() => { NOID.pzSkill(3.2); NOID.hurt(); });
await t.sleep(900);
info = await ev(() => NOID.pzInfo());
await t.page.keyboard.press('Digit' + ((info.a + 1) % info.at.length + 1));
await t.sleep(400);
await t.shot('puzzle-wrong');
for (let i = 0; i < 30 && await ev(() => NOID.screen) != 'over'; i++) await t.sleep(500);      // the wreck drifts in slow motion first
st = await ev(() => ({ scr: NOID.screen, on: NOID.pzInfo().on, skill: NOID.pzInfo().skill, dead: P.dead }));
console.log('after a wrong answer:', JSON.stringify(st));
if (st.scr != 'over') console.log(await ev(() => JSON.stringify([scrName, paused, P.dead, timers.length, timers.map(x => x.t.toFixed(2)), slowMo, gameSpeed, hitStop, !!pz, waveState, NOID.info()])));
if (st.on || !st.dead || st.scr != 'over' || !(st.skill < 3.2)) fail('a wrong answer did not end the run');
// the ladder: the faster the answer, the bigger the step. Five quick ones go from the bottom to level 9 or so
await ev(() => { NOID.start(0, 1, 1); NOID.pzSkill(0); });
await t.sleep(600);
const seen = [];
for (let i = 0; i < 5; i++) {
  await ev(() => { P.perk.revive = 0; P.saves = 0; NOID.hurt(); });
  await t.sleep(750);
  info = await ev(() => NOID.pzInfo());
  if (!info.on) fail('no puzzle on round ' + i);
  seen.push(info.k + info.L);
  await t.tap(...info.at[info.a]);
  await t.sleep(1500);
}
st = await ev(() => NOID.pzInfo());
console.log('five quick answers:', seen.join(' '), '-> skill', st.skill.toFixed(1));
if (st.skill < 8) fail('the skill did not climb');
if (new Set(seen.map(s => s.replace(/\d+$/, ''))).size < 4) fail('too few different kinds came up');
// time runs out
await ev(() => { P.perk.revive = 0; P.saves = 0; NOID.hurt(); });
await t.sleep(700);
await ev(() => { pz.t = pz.limit + .5; });
await t.sleep(300);
st = await ev(() => ({ st: pz && pz.st, pick: pz && pz.pick, skill: NOID.pzInfo().skill }));
console.log('timeout:', JSON.stringify(st));
if (st.st != 1 || st.pick != -1) fail('the clock did not end the puzzle');
await t.browser.close();
if (t.errors.length) fail([...new Set(t.errors)].join('\n'));
console.log('puzzles ok');
