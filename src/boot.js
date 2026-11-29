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
  // Raw-inflate in ~40 lines, used only where DecompressionStream is missing (older Safari).
  const inflate = src => {
    let pos = 0, bit = 0, fin;
    const out = [];
    const bits = n => { let v = 0; for (let i = 0; i < n; i++) { v |= (src[pos] >> bit & 1) << i; if (++bit == 8) { bit = 0; pos++; } } return v; };
    const build = lens => {
      const count = new Uint16Array(16), offs = new Uint16Array(16), sym = new Uint16Array(lens.length);
      for (let i = 0; i < lens.length; i++) count[lens[i]]++;
      count[0] = 0;
      for (let i = 1; i < 16; i++) offs[i] = offs[i - 1] + count[i - 1];
      for (let i = 0; i < lens.length; i++) if (lens[i]) sym[offs[lens[i]]++] = i;
      return { count, sym };
    };
    const decode = t => {
      let code = 0, first = 0, index = 0;
      for (let len = 1; len < 16; len++) {
        code |= bits(1);
        const c = t.count[len];
        if (code - c < first) return t.sym[index + code - first];
        index += c; first = first + c << 1; code <<= 1;
      }
      throw Error('bad deflate data');
    };
    const LB = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
    const LE = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
    const DB = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
    const DE = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
    do {
      fin = bits(1);
      const type = bits(2);
      if (!type) {
        if (bit) { bit = 0; pos++; }
        const len = src[pos] | src[pos + 1] << 8;
        pos += 4;
        for (let i = 0; i < len; i++) out.push(src[pos++]);
        continue;
      }
      let lt, dt;
      if (type == 1) {
        const l = new Uint8Array(288).fill(8);
        l.fill(9, 144, 256); l.fill(7, 256, 280);
        lt = build(l); dt = build(new Uint8Array(30).fill(5));
      } else {
        const hlit = bits(5) + 257, hdist = bits(5) + 1, hclen = bits(4) + 4, cl = new Uint8Array(19);
        const ord = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];
        for (let i = 0; i < hclen; i++) cl[ord[i]] = bits(3);
        const ct = build(cl), lens = new Uint8Array(hlit + hdist);
        for (let i = 0; i < hlit + hdist;) {
          const s = decode(ct);
          if (s < 16) { lens[i++] = s; continue; }
          let prev = 0, rep;
          if (s == 16) { prev = lens[i - 1]; rep = 3 + bits(2); } else rep = s == 17 ? 3 + bits(3) : 11 + bits(7);
          while (rep--) lens[i++] = prev;
        }
        lt = build(lens.subarray(0, hlit)); dt = build(lens.subarray(hlit));
      }
      for (;;) {
        let s = decode(lt);
        if (s == 256) break;
        if (s < 256) { out.push(s); continue; }
        s -= 257;
        const len = LB[s] + bits(LE[s]), ds = decode(dt), dist = DB[ds] + bits(DE[ds]);
        for (let i = 0, p = out.length - dist; i < len; i++) out.push(out[p + i]);
      }
    } while (!fin);
    return new TextDecoder().decode(new Uint8Array(out));
  };
  // chunk bookkeeping (the game asks "is the gameplay chunk here yet?")
  window.__chunk = i => {
    done = i;
    for (let j = waiters.length; j--;) if (waiters[j][0] <= i) { waiters[j][1](); waiters.splice(j, 1); }
  };
  window.__have = () => done;
  window.__need = i => new Promise(r => done >= i ? r() : waiters.push([i, r]));
  // N("base64 of raw-deflate(js)") — called by every packed <script> in document order
  const unpack = async b64 => {
    const bin = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
    return self.DecompressionStream
      ? await new Response(new Blob([bin]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text()
      : inflate(bin);
  };
  // NL("…") — the translations: plain text, not a chunk (it does not count for __have). Comes right after the first chunk.
  window.NL = b64 => {
    const tag = document.currentScript;
    if (tag) tag.remove();
    queue = queue.then(async () => { window.__lang = await unpack(b64); if (window.__langReady) window.__langReady(); }).catch(fail);
  };
  window.N = b64 => {
    const i = ++count, tag = document.currentScript;
    if (tag) tag.remove();
    queue = queue.then(async () => {
      const js = await unpack(b64);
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
