// Service worker: one copy of the game (index.html) is kept in Cache Storage, labelled with its version.
//
//   - The page finds a newer build in build.json and asks for it here ({noid: version}). The answer is "yes" only once
//     that very build is downloaded whole and stored, and only then does the game offer UPDATE. The reload that follows
//     is served from the cache, so it needs no network at all.
//   - Every launch asks the server which build is current (a small file, a short wait). Same as the stored one, or no
//     answer (offline, a dead connection): the stored build starts. A newer one: it is fetched, stored and started, as
//     a launch without this worker would have done.
//
// The stored copy is replaced only by a complete build of a known version, so a bad download cannot take its place.
const CACHE = 'noid', HOME = registration.scope, VER = /name="version" content="([^"]+)"/;
const wait = ms => new Promise(r => setTimeout(r, ms));
const stored = () => caches.open(CACHE).then(c => c.match(HOME));
const verOf = r => r ? r.headers.get('x-v') : null;

// download the build and store it; `want` is the version it must be (a stale copy from a CDN edge is refused)
let pulling = null;
const pull = want => pulling || (pulling = (async () => {
  const r = await fetch(HOME + '?t=' + Date.now(), { cache: 'no-store' });
  if (!r.ok) return false;
  const html = await r.text(), v = (VER.exec(html) || [])[1];
  if (!v || want && v != want || !/<\/html>\s*$/.test(html)) return false;
  await (await caches.open(CACHE)).put(HOME, new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'x-v': v } }));
  return true;
})().catch(() => false).finally(() => { pulling = null; }));

// the version the server has now, or null when it does not answer in time
const latest = () => {
  const ac = new AbortController, t = setTimeout(() => ac.abort(), 2500);
  return fetch(HOME + 'build.json?t=' + Date.now(), { cache: 'no-store', signal: ac.signal })
    .then(r => r.ok ? r.json() : null).then(j => j && j.version || null).catch(() => null).finally(() => clearTimeout(t));
};

self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(stored().then(r => r || pull())); });      // the first visit stores the build: from then on the game starts offline
self.addEventListener('activate', e => e.waitUntil(clients.claim()));

self.addEventListener('message', e => {
  const v = e.data && e.data.noid, port = e.ports[0];
  if (!v || !port) return;
  e.waitUntil(stored().then(r => verOf(r) == v || pull(v).then(stored).then(r => verOf(r) == v)).catch(() => false).then(ok => port.postMessage(ok)));
});

self.addEventListener('fetch', e => {
  const q = e.request, u = new URL(q.url), at = u.origin + u.pathname;
  if (q.mode != 'navigate' || q.method != 'GET' || at != HOME && at != HOME + 'index.html') return;
  e.respondWith((async () => {
    const have = await stored();
    if (have && u.searchParams.get('v') == verOf(have)) return have;      // UPDATE NOW: that build is already here
    const v = await latest();
    if (have && (!v || v == verOf(have))) return have;
    const p = pull(v);
    e.waitUntil(p);
    if (have) await Promise.race([p, wait(6000)]);      // a slow line: start what is stored, the download goes on behind
    return await stored() || fetch(q);
  })());
});
