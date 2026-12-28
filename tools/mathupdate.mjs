// NOID Math: an update must not lose anything. Every version that was ever released is taken from the git history and
// updated to the one in the working folder, the way a player does it.
//
//   node tools/mathupdate.mjs
//
// The deploy runs it before it publishes, so a version that loses progress does not go out. It needs the whole history.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { execFileSync } from 'node:child_process';
import { open, root } from './harness.mjs';

let fails = 0;
const eq = (a, b, msg) => { if (JSON.stringify(a) != JSON.stringify(b)) { fails++; console.log(`  FAIL ${msg}: got ${JSON.stringify(a)}, want ${JSON.stringify(b)}`); } };
const sleep = ms => new Promise(r => setTimeout(r, ms)), git = (...a) => execFileSync('git', a, { cwd: root, maxBuffer: 1 << 26 });

// ---------- the versions: the last commit of each ----------
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'noidmath-')), dirs = { now: path.join(root, 'math') };
for (const sha of git('log', '--format=%h', '--', 'math/index.html').toString().trim().split('\n')) {
  let v; try { v = (/name="version" content="([^"]+)"/.exec(git('show', sha + ':math/index.html').toString()) || [])[1]; } catch (e) { continue; }
  if (!v || dirs[v]) continue;
  dirs[v] = path.join(tmp, v, 'math'); fs.mkdirSync(dirs[v], { recursive: true });
  for (const f of git('ls-tree', '--name-only', sha, 'math/').toString().trim().split('\n')) fs.writeFileSync(path.join(tmp, v, f), git('show', sha + ':' + f));
}
const num = v => v.split('.').reduce((a, x) => a * 1000 + +x, 0), all = Object.keys(dirs).filter(v => v != 'now').sort((a, b) => num(a) - num(b));
const now = /name="version" content="([^"]+)"/.exec(fs.readFileSync(path.join(dirs.now, 'index.html'), 'utf8'))[1], old = all.filter(v => num(v) < num(now));
if (old.length < 5) { console.log('only ' + old.length + ' older versions found: is this a shallow clone?'); process.exit(1); }

// ---------- a server on which the next version can be put out, one for each test ----------
const TYPES = { html: 'text/html', js: 'text/javascript', json: 'application/json' };
async function site(v) {
  const o = { v }, srv = http.createServer((q, r) => {
    const f = path.join(dirs[o.v], path.basename(q.url.split('?')[0].replace(/\/$/, '/index.html')));
    if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); }
    r.setHeader('content-type', TYPES[f.split('.').pop()] || 'text/plain'); r.setHeader('cache-control', 'no-store'); r.end(fs.readFileSync(f));
  });
  await new Promise(r => srv.listen(0, r));
  return Object.assign(o, { url: `http://localhost:${srv.address().port}/noid/math/`, close: () => srv.close() });
}

// ---------- what a player does ----------
const ready = p => p.waitForFunction(() => window.NOIDMATH && NOIDMATH.S.task && document.querySelector('#eq').innerHTML, { timeout: 9000 }).then(() => sleep(150));
const play = p => p.evaluate(() => NOIDMATH.screen ? NOIDMATH.screen('') : document.querySelector('#veil').dispatchEvent(new Event('pointerdown')));
async function win(p, times) {      // opens some locks, and lets the reward be paid
  for (let i = 0; i < times; i++) {
    await play(p); await p.evaluate(() => { NOIDMATH.set([['a', 2]], 3); NOIDMATH.op('-', 2); }); await sleep(60);
    await p.evaluate(() => { NOIDMATH.flush(); NOIDMATH.flush(); }); await sleep(420);
  }
}
async function half(p) { await play(p); await p.evaluate(() => { const l = NOIDMATH.S.layers.at(-1); NOIDMATH.op(l.k == 'a' ? l.v > 0 ? '+' : '-' : l.k == 'm' ? '*' : '+', l.k == 'm' ? 2 : 1); }); await sleep(900); }      // one move on the lock that was dealt: it is not opened
const earned = p => p.evaluate(() => { const s = NOIDMATH.save; return { n: s.n, coins: s.coins, s: +s.s.toFixed(4), pace: s.pace, frac: s.frac, caps: s.caps, won: s.won == null ? s.coins : s.won, best: (s.rd || []).map(r => r.best).join('').replace(/0+$/, '') }; });
const table = p => p.evaluate(() => { const S = NOIDMATH.S; return [NOIDMATH.text(), S.moves, S.guess, S.bet, Math.ceil(S.T)]; });
const update = async (p, v, o) => { o.v = v; await sleep(200); await Promise.all([p.waitForNavigation(), p.evaluate(() => window.NEWS && NEWS.get ? NEWS.get() : location.replace(location.pathname + '?' + Date.now()))]); await ready(p); };
// What one tab writes reaches the other through the browser, on a busy machine later than the next line of a test, though
// always before a person has changed tabs: waits until both read the same.
const stored = p => p.evaluate(() => JSON.stringify(Object.keys(localStorage).filter(k => k.startsWith('noid_math')).sort().map(k => [k, localStorage.getItem(k)])));
const settle = async (p, q) => { for (let i = 0; i < 100; i++) { const [a, b] = await Promise.all([stored(p), stored(q)]); if (a == b) { await sleep(60); if (await stored(p) == a && await stored(q) == a) return; } await sleep(40); } throw new Error('two tabs never read the same'); };
const start = async (v) => { const o = await site(v), g = await open(o.url, { w: 390, h: 844, dsf: 1 }); await ready(g.page); return { o, g, p: g.page, end: async () => { eq(g.errors.filter(e => !/404/.test(e)), [], 'errors on the page'); await g.browser.close(); o.close(); } }; };
const RUN = num('1.10');      // from here on the lock on the table is kept too
const done = [];

// 1. every version, updated straight to this one, with a lock begun and a guess written
async function straight(v) {
  const { o, p, end } = await start(v);
  await win(p, 2); await half(p); if (num(v) >= RUN) { await p.evaluate(() => NOIDMATH.guess(7)); await sleep(100); }
  const a = [await earned(p), await table(p)]; await update(p, 'now', o); const b = [await earned(p), await table(p)];
  if (!a[0].best) a[0].best = b[0].best;      // no rounds to count stars in yet
  eq(b[0], a[0], `${v} to ${now}: what is earned`); if (num(v) >= RUN) eq(b[1], a[1], `${v} to ${now}: the lock on the table`);
  await end(); done.push(v);
}
// 2. all the versions one after another, a lock opened in each
async function chain() {
  const { o, p, end } = await start(old[0]); let want = 0;
  for (const v of [...old.slice(1), 'now']) {
    await win(p, 1); want++; const a = await earned(p); await update(p, v, o); const b = await earned(p);
    eq([b.n, b.coins, b.s, b.pace], [want, a.coins, a.s, a.pace], `the chain, on to ${v}`);
  }
  await end();
}
// 3. a tab left open in an older version, the game played on in a new tab, then "update" pressed in the old one
async function leftBehind(v) {
  const { o, g, p, end } = await start(v); await win(p, 1); o.v = 'now';
  const q = await g.browser.newPage(); await q.goto(o.url + '?13'); await ready(q); await win(q, 3); await settle(p, q); await half(q); await q.evaluate(() => { NOIDMATH.guess(5); NOIDMATH.keepRun(); }); await settle(p, q);
  const a = [await earned(q), await table(q)];
  await p.bringToFront(); await play(p); await sleep(1300);      // the old tab ticks and writes what it remembers
  await update(p, 'now', o); eq([await earned(p), await table(p)], a, `a tab of ${v} left behind and then updated`);
  await q.bringToFront(); await sleep(300); eq((await earned(q)).n, a[0].n, `the new tab next to one of ${v}`);
  await end();
}
// 4. two tabs of this version: the one that comes back goes on from where the other stopped, new players included
async function twoTabs() {
  const { o, g, p, end } = await start('now'); await win(p, 1); await p.evaluate(() => NOIDMATH.screen('veil'));      // a phone pauses a tab that is put away
  const q = await g.browser.newPage(); await q.goto(o.url); await ready(q); await p.evaluate(() => { document.hasFocus = () => false; window.OWN = 0; const f = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k == 'noid_math') OWN++; return f.call(this, k, v); }; });
  await win(q, 2); await settle(p, q); await half(q); await q.evaluate(() => NOIDMATH.keepRun()); await settle(p, q); eq(await p.evaluate(() => [OWN, NOIDMATH.S.paused]), [0, true], 'the tab that waits deals and writes nothing of its own'); const a = [await earned(q), await table(q)];
  await p.bringToFront(); await p.evaluate(() => { delete document.hasFocus; dispatchEvent(new Event('focus')); }); await sleep(200); eq([await earned(p), await table(p)], a, 'the first tab takes over what was played in the second');
  await q.evaluate(() => { const l = JSON.parse(localStorage.getItem('noid_math_saves') || 'null') || { cur: 0, mute: 0, list: [{ id: 0, name: 'A' }] }; l.list.push({ id: 1, name: 'B' }); localStorage.setItem('noid_math_saves', JSON.stringify(l)); localStorage.setItem('noid_math_1', JSON.stringify({ n: 4, coins: 9, s: 1.2, name: 'B' })); }); await settle(p, q);
  await p.evaluate(() => document.querySelector('#snd').click()); eq(await p.evaluate(() => JSON.parse(localStorage.getItem('noid_math_saves')).list.map(a => a.name)[1]), 'B', 'a tab that changes the sound keeps a player made in the other');
  await q.evaluate(() => { const l = JSON.parse(localStorage.getItem('noid_math_saves')); l.list.pop(); localStorage.setItem('noid_math_saves', JSON.stringify(l)); }); await settle(p, q);      // what an older tab does
  await q.reload(); await ready(q); eq(await q.evaluate(() => JSON.parse(localStorage.getItem('noid_math_saves')).list.map(a => a.name)[1]), 'B', 'a player dropped from the list by an old tab comes back');
  await end();
}
// 5. "update" in the middle of things: digits half typed, the map open, the reward on its way
async function midway() {
  const { o, p, end } = await start(old.at(-1)); await win(p, 1); await half(p);
  await p.evaluate(() => NOIDMATH.screen('map')); let a = [await earned(p), await table(p)]; await update(p, 'now', o);
  eq([await earned(p), await table(p), await p.evaluate(() => NOIDMATH.S.screen)], [...a, 'map'], 'updated on the map: the map again, and the lock under it');
  await play(p); await p.keyboard.press('='); await p.keyboard.press('4'); await sleep(50); await update(p, 'now', o);
  eq(await p.evaluate(() => document.querySelector('#noteN').textContent), '4', 'a digit typed and not yet confirmed');
  await play(p); await p.evaluate(() => { NOIDMATH.set([['a', 2]], 3); NOIDMATH.op('-', 2); }); await p.waitForFunction(n => NOIDMATH.save.n > n, { polling: 50 }, a[0].n); await sleep(600); a = await earned(p); await update(p, 'now', o);
  eq(await earned(p), a, 'updated while the reward is on its way: it is paid, once');
  await end();
}
const jobs = [...old.map(v => () => straight(v)), chain, ...old.filter(v => num(v) >= RUN).map(v => () => leftBehind(v)), twoTabs, midway];
await Promise.all(Array.from({ length: 4 }, async () => { for (let j; j = jobs.shift();) try { await j(); } catch (e) { fails++; console.log('  FAIL ' + j + ': ' + e.stack); } }));
fs.rmSync(tmp, { recursive: true, force: true });
console.log(fails ? `updates: ${fails} FAILED` : `updates: all ok (${old.join(', ')} to ${now})`);
process.exit(fails ? 1 : 0);
