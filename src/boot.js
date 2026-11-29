// Boot loader: the only uncompressed script. It arrives first, kills page scrolling /
// zooming, and inflates + runs the packed chunks one by one as the document streams in.
(() => {
  let queue = Promise.resolve(), count = 0, done = 0;
  const waiters = [];
  const fail = e => {
    const l = document.getElementById('l');
    if (l) { l.style.animation = 'none'; l.style.letterSpacing = '0'; l.textContent = 'ERROR: ' + (e && e.message || e); }
    console.error(e);
  };
  // chunk bookkeeping (the game asks "is the gameplay chunk here yet?")
  window.__chunk = i => {
    done = i;
    for (let j = waiters.length; j--;) if (waiters[j][0] <= i) { waiters[j][1](); waiters.splice(j, 1); }
  };
  window.__have = () => done;
  window.__need = i => new Promise(r => done >= i ? r() : waiters.push([i, r]));
  // N("base64 of raw-deflate(js)") — called by every packed <script> in document order
  window.N = b64 => {
    const i = ++count, tag = document.currentScript;
    if (tag) tag.remove();
    queue = queue.then(async () => {
      const bin = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
      const js = await new Response(new Blob([bin]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
      const s = document.createElement('script');
      s.textContent = js;
      document.head.appendChild(s);
      s.remove();
      window.__chunk(i);
    }).catch(fail);
  };
  addEventListener('error', e => { if (!done) fail(e.error || e.message); });

  // the page is an app: no scrolling, no pinch, no rubber band, no context menu
  const stop = e => { if (e.cancelable) e.preventDefault(); };
  const o = { passive: false };
  for (const t of ['touchstart', 'touchmove', 'touchend', 'gesturestart', 'gesturechange', 'contextmenu', 'dblclick', 'selectstart', 'dragstart'])
    document.addEventListener(t, stop, o);
  document.addEventListener('wheel', stop, o);
  addEventListener('scroll', () => scrollTo(0, 0));
})();
