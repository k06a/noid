// Scripted check of the new drops, the haul at the end of a round and the sealed capsules: every new power-up does what it says, and a capsule
// shows nothing of its tier until it is touched, then climbs rung by rung to the one it was rolled with.
// Needs the readable build (npm run dev -> dist/dev.html): it reaches into game internals by name.
//   node tools/captest.mjs [file] [folder for the screenshots]
import path from 'node:path';
import { open } from './harness.mjs';
const t = await open(process.argv[2] || 'dist/dev.html', { w: 393, h: 852, dsf: 2, touch: false, lang: 'ru' });
const out = process.argv[3];
const ev = (f, ...a) => t.page.evaluate(f, ...a);
const fail = m => { console.error('FAIL ' + m); if (t.errors.length) console.error(t.errors.join('\n')); process.exit(1); };
const ok = (c, m) => { if (!c) fail(m); console.log('ok   ' + m); };
const snap = async name => { if (out) await t.page.screenshot({ path: path.join(out, name + '.png') }); };
await t.sleep(1000);

// ---- 1. drops ----
await ev(() => { NOID.god(); NOID.start(1, 2, 3); });
await t.sleep(1500);
const ids = await ev(() => Object.keys(DROPS).filter(k => DROPS[k].c == 'u'));
ok(ids.length >= 18, ids.length + ' kinds of utility drops');
ok(await ev(() => Object.keys(DROPS).every(k => DROPS[k].c == 'g' || SP[DROPS[k].c == 'c' ? 'i_skull' : 'i_' + k])), 'every drop has its pictogram');
// kills drop things of their own meanwhile, so the one that was given is the one watched
const take = async id => { await ev(id => { NOID.give(id); const d = window.__d = drops[drops.length - 1]; d.y = padY() - 12; d.vx = 0; d.vy = 40; }, id); for (let i = 0; i < 100; i++) { if (await ev(() => window.__d.dead)) return; await t.sleep(30); } fail(id + ' was never collected'); };
const st0 = await ev(() => { for (const s of mguns) s.ammo = 0; P.wpn = null; return { lives: P.perk.revive, coins: meta.coins, d: dmgK() }; });
await take('life'); ok(await ev(() => P.perk.revive) == st0.lives + 1, 'life: one more spare life');
await take('coin'); ok(await ev(() => meta.coins) == st0.coins + await ev(() => coinPurse()), 'coin: the purse lands on the counter');
await take('power'); ok(await ev(() => P.pow > 0 && dmgK()) == st0.d * 2, 'power: damage doubled');
await take('ghost'); ok(await ev(() => { eshots.length = 0; eshots.push({ x: P.x, y: padY() - 2, vx: 0, vy: 30, k: 0, r: 1.5, dmg: 8, life: 9, t: 0, dead: false, v0: 30 }); return P.ghost > 0; }), 'ghost: timer runs');
await t.sleep(300); ok(await ev(() => eshots.some(s => s.pass)), 'ghost: an enemy bullet went through the ship');
await take('reload'); ok(await ev(() => P.reload > 0 && mguns.every(s => s.ammo == s.cap)), 'reload: every magazine full');
await take('heavy'); ok(await ev(() => P.heavy > 0), 'heavy: timer runs');
await take('star'); const w1 = await ev(() => P.wpn && [P.wpn.id, P.wpn.lvl]); ok(w1 && w1[1] >= 1, 'star: a weapon out of nothing (' + w1 + ')');
await take('star'); ok(await ev(() => P.wpn.lvl) == Math.min(3, w1[1] + 1), 'star: the same weapon, one star up');
await take('emp'); ok(await ev(() => { eshot(50, 50, 0, 10); return P.emp > 0 && !eshots.filter(s => !s.dead).length; }), 'emp: enemy guns are silent');
ok(await ev(() => { for (let i = 0; i < 400; i++) if (eqLoot(false).id == 'life') return false; return true; }), 'a small equation never seals a heart');
await ev(() => { for (const e of foes) e.dead = true; for (const b of bodies) b.dead = true; pops.length = 0; P.x = W / 2; for (const id of ['life', 'coin', 'power', 'ghost', 'reload', 'heavy', 'star', 'emp']) { NOID.give(id); const d = drops[drops.length - 1]; d.x = 22 + drops.length * 17; d.y = fieldY(.55); d.vx = 0; d.vy = -46; } });
await t.sleep(250);
await snap('new-drops-iphone');

// ---- 2. the round ends: what is still falling flies to the ship and is taken ----
await ev(() => {
  NOID.boss(0); drops.length = 0; P.wpn = null; P.pow = 0; P.shield = 0;
  for (const [i, id] of ['power', 'shield', 'rocket', 'bp1'].entries()) { spawnDrop(20 + i * 45, TOPY + 30 + i * 20, id); }
  window.__b0 = P.barrels; P.x = W - 20;
});
await t.sleep(400);
await ev(() => { boss.hp = 0; });
await t.sleep(700);
await snap('round-end-pull-iphone');
const got = () => ev(() => P.pow > 0 && P.shield > 0 && !!P.wpn && P.barrels == window.__b0 + 1);
for (let i = 0; i < 150 && !await got(); i++) await t.sleep(30);
ok(await got() && await ev(() => waveState == 4 && scrName == 'play'), 'round over: four far-off drops flew in and were collected before the loot screen');
for (let i = 0; i < 300 && await ev(() => scrName != 'loot'); i++) await t.sleep(30);
ok(await ev(() => scrName == 'loot' && !drops.some(d => !d.dead && DROPS[d.id].c != 'c')), 'nothing was left behind, the boss\'s own drops included');

// ---- 3. capsules ----
await ev(() => NOID.loot([0, 4, 2]));
await t.sleep(900);
const look = () => ev(() => caps.map(c => ({ st: c.st, step: c.step, r: c.r })));
ok((await look()).every(c => c.st == 0 && c.step == -1), 'three capsules, all sealed');
await snap('capsules-1-sealed-iphone');
const seen = [];
await ev(() => { inp.num = 2; });
let shot2 = false, shot3 = false;
for (let i = 0; i < 400; i++) {
  const c = (await look())[1];
  if (c.st == 2 && seen[seen.length - 1] != c.step) seen.push(c.step);
  if (c.st == 2 && c.step == 2 && !shot2) { shot2 = true; await t.sleep(250); await snap('capsules-2-climbing-iphone'); }
  if (c.st == 3) break;
  await t.sleep(25);
}
ok(seen.join() == '0,1,2,3,4', 'the mythic one climbed rung by rung: ' + seen.join(' > '));
ok((await look())[1].st == 3 && (await look())[0].st == 0, 'it opened; the others are still sealed');
await t.sleep(900);
await snap('capsules-3-opened-iphone');
const t0 = Date.now();
await ev(() => { inp.num = 1; });
for (let i = 0; i < 200 && (await look())[0].st != 3; i++) await t.sleep(25);
ok((await look())[0].st == 3 && Date.now() - t0 < 2500, 'a common one is quick: ' + (Date.now() - t0) + ' ms');
// ---- 4. the checkpoint of a run keeps what is running ----
ok(await ev(() => { P.heavy = 0; P.pow = 5; P.ghost = 3; P.emp = 2; P.bmul = 3; P.bmulT = 9; const q = JSON.parse(JSON.stringify(runP())); runPlayer(q); return P.pow == 5 && P.ghost == 3 && P.emp == 2 && P.bmul == 3 && P.bmulT == 9 && P.heavy == 0; }), 'a reload brings the timed boosts back');
ok(await ev(() => { const q = JSON.parse(JSON.stringify(runP())); delete q.tm; runPlayer(q); return P.pow == 0 && P.bmul == 1 && P.wk == 1; }), 'an older checkpoint without them still loads');
if (t.errors.length) fail(t.errors.join('\n'));
console.log('captest passed');
await t.browser.close();
