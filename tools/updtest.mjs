// UPDATE is offered only once the new build is on the device, and then it works with no network: two "releases" of
// the same sources are served from a local server that can be slow, stale or dead.   node tools/updtest.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { execFileSync } from 'node:child_process';
import { open, root } from './harness.mjs';

let fails = 0;
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'noid-upd-'));
const VER = { a: 'v98.0.0', b: 'v99.0.0' };
for (const k in VER) execFileSync(process.execPath, [path.join(root, 'tools/build.mjs'), '--dev'], { env: { ...process.env, NOID_VERSION: VER[k], NOID_OUT: path.join(tmp, k) }, stdio: 'ignore' });

// the "server": which release it has, how slowly it hands the game out, whether its page lags behind build.json
// (a stale CDN edge), whether it is there at all
const srv = { rel: 'a', page: null, slow: 0, down: false, pages: 0 };
const server = http.createServer((q, s) => {
  if (srv.down) return q.socket.destroy();
  const p = new URL(q.url, 'http://x').pathname;
  if (p == '/build.json') return s.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ version: VER[srv.rel], notes: [] }));
  if (p == '/sw.js') return s.writeHead(200, { 'content-type': 'text/javascript' }).end(fs.readFileSync(path.join(tmp, 'a/sw.js')));
  if (p != '/' && p != '/index.html') return s.writeHead(404).end();
  srv.pages++;
  const body = fs.readFileSync(path.join(tmp, srv.page || srv.rel, 'dev.html'));
  setTimeout(() => s.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'max-age=600' }).end(body), srv.slow);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const url = `http://localhost:${server.address().port}/`;

const t = await open(url);
const ev = (f, ...a) => t.page.evaluate(f, ...a);
const kept = () => ev(async () => { const r = await (await caches.open('noid')).match(location.origin + '/'); return r ? r.headers.get('x-v') : null; });
const st = () => ev(() => ({ ver: VERSION, scr: NOID.screen, upd: update && update.version, paused, ...NOID.info() }));
const go = async () => { await t.page.goto(url).catch(() => { }); await t.sleep(2000); };

// ---- 1. the first visit stores the game ----
await t.sleep(2500);
ok((await st()).ver == VER.a && await ev(() => !!navigator.serviceWorker.controller) && await kept() == VER.a, 'the first visit starts the service worker and stores the build');

// ---- 2. a new release: no button until it is downloaded ----
await ev(() => { NOID.start(1, 3, 4); NOID.god(); paused = false; });
await t.sleep(600);
await ev(() => { P.hp = 77; paused = true; });
Object.assign(srv, { rel: 'b', slow: 3000, pages: 0 });
await ev(() => { updCheckT = 0; });
await t.sleep(1500);
let s = await st();
ok(srv.pages == 1 && !s.upd && await kept() == VER.a, 'a newer build is seen and being fetched: UPDATE is not offered yet');
await t.sleep(3500);
s = await st();
ok(s.upd == VER.b && await kept() == VER.b, 'the download is complete and stored: now UPDATE is offered');

// ---- 3. UPDATE NOW with the network gone ----
srv.down = true; srv.slow = 0;
await Promise.all([t.page.waitForNavigation().catch(() => { }), ev(() => doUpdate())]);
await t.sleep(2500);
s = await st();
ok(s.ver == VER.b, 'offline, UPDATE NOW starts the new build');
if (!(s.scr == 'play' && s.paused && s.roundN == 4)) console.log(s);
ok(s.scr == 'play' && s.paused && s.roundN == 4 && s.hp == 77, 'and the run flies on from its checkpoint, on pause');
await go();
ok((await st()).ver == VER.b, 'a later launch with no network starts the stored build too');

// ---- 4. a launch online takes whatever the server has now ----
Object.assign(srv, { down: false, rel: 'a' });
await go();
ok((await st()).ver == VER.a && await kept() == VER.a, 'online, a launch fetches and starts the current build');
srv.pages = 0;
await go();
ok((await st()).ver == VER.a && srv.pages == 0, 'and when nothing changed it starts from the cache, without downloading the game again');

// ---- 5. a page that lags behind build.json is not stored ----
Object.assign(srv, { rel: 'b', page: 'a' });
await ev(() => { updCheckT = 0; });
await t.sleep(2500);
ok(!(await st()).upd && await kept() == VER.a, 'a stale copy of the old build is refused: nothing offered, the stored build stays');
srv.page = null;
await ev(() => { updCheckT = 0; });
await t.sleep(2500);
ok((await st()).upd == VER.b && await kept() == VER.b, 'the next check gets the real one and offers it');

await t.browser.close();
server.close(); server.closeAllConnections && server.closeAllConnections();
fs.rmSync(tmp, { recursive: true, force: true });
if (fails) { console.error(fails + ' failed'); process.exit(1); }
console.log('update ok');
