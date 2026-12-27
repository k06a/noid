// NOID Math: the vault. Every coin the player has is drawn as a coin of its own, lying in one heap. The heap is grown
// coin by coin: each falls in the middle and rolls to where the heap is lowest against its natural slope. The same
// number of coins always makes the same heap. When there are many the coins get smaller and then lie closer, so the
// heap fits the room and still has every one of them. The heap is painted once; only coins in the air are redrawn.
(function () {
  'use strict';
  const box = document.querySelector('#vault'), cv = document.querySelector('#heap'), g = cv.getContext('2d');
  const pile = document.createElement('canvas'), pg = pile.getContext('2d'), wall = document.createElement('canvas');
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  let W = 1, H = 1, dpr = 1, art = [], artR = 0, open = false, heap = null, air = [], baked = 0, raf = 0, t0 = 0, opt = {}, glint = 0;

  // where each of n coins lies in a room w wide with h of height to fill
  function grow(n, w, h) {
    let s = 987654321; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647;
    const room = w * h * .6, r = clamp(Math.sqrt(room / Math.max(1, n) / .8), 5, 19), up = Math.min(r * .4, room / Math.max(1, n) / (2 * r));      // up: how much a coin raises the heap
    const cw = 2, m = Math.ceil(w / cw), top = new Float32Array(m), k = Math.max(1, Math.round(r / cw)), X = new Float32Array(n), Y = new Float32Array(n), A = new Uint8Array(n);
    const hill = Float32Array.from({ length: m }, (_, j) => .5 * Math.hypot(j * cw - w / 2, w * .07));
    for (let i = 0; i < n; i++) {
      // it comes to rest where the heap is lowest against its natural slope, give or take a coin
      let c = 0, low = 1e9;
      for (let j = Math.floor(rnd() * k); j < m; j += k) { const v = top[j] + hill[j] + rnd() * r * 1.3; if (v < low) { low = v; c = j; } }
      X[i] = clamp(c * cw + (rnd() - .5) * r * 1.1, r * .3, w - r * .3); Y[i] = top[c]; A[i] = rnd() * 12;
      for (let j = Math.max(0, c - k); j <= Math.min(m - 1, c + k); j++) { const u = (j - c) / k; top[j] += up * 1.5 * (1 - u * u); }
    }
    return { n, r, X, Y, A };
  }

  // twelve pictures of one coin, lying at different tilts
  function paint(r) {
    if (artR == r * dpr) return; artR = r * dpr; art = [];
    for (let i = 0; i < 12; i++) {
      const c = document.createElement('canvas'), d = Math.ceil((r * 2 + 6) * dpr); c.width = c.height = d;
      const x = c.getContext('2d'), sq = .34 + .56 * (i * 5 % 12) / 11, th = r * .24 * (1.15 - sq);
      x.scale(dpr, dpr); x.translate(r + 3, r + 3); x.rotate(((i * 7 % 12) / 11 - .5) * .9);
      const disc = (dy, f, k) => { x.beginPath(); x.ellipse(0, dy, r * k, r * sq * k, 0, 0, 6.2832); x.fillStyle = f; x.fill(); };
      disc(th + r * .06, 'rgba(40,16,0,.5)', 1.05); disc(th, '#8a4f08', 1); disc(th * .5, '#b8760f', 1);
      const f = x.createLinearGradient(-r, -r * sq, r, r * sq); f.addColorStop(0, '#fff1a6'); f.addColorStop(.35, '#ffd23f'); f.addColorStop(1, '#e39a12');
      disc(0, f, 1); disc(0, 'rgba(140,80,0,.45)', .76); disc(r * .03, f, .7);
      x.beginPath(); x.ellipse(0, 0, r * .9, r * sq * .9, 0, 3.5, 4.9); x.strokeStyle = 'rgba(255,255,240,.85)'; x.lineWidth = Math.max(.7, r * .08); x.stroke();
      art.push(c);
    }
  }
  const coin = (c, x, y, i, r) => { const s = r * 2 + 6; c.drawImage(art[i], x - r - 3, y - r - 3, s, s); };

  // the room: a wall of steel boxes under a lamp
  function room() {
    wall.width = W * dpr; wall.height = H * dpr;
    const c = wall.getContext('2d'); c.scale(dpr, dpr);
    c.fillStyle = '#171c26'; c.fillRect(0, 0, W, H);
    const bw = 58, bh = 36, ox = (W % bw) / 2 - bw;
    for (let y = -8; y < H; y += bh) for (let x = ox; x < W; x += bw) {
      const q = ((x * 7 + y * 13) % 17 + 17) % 17 / 17, f = c.createLinearGradient(0, y, 0, y + bh);
      f.addColorStop(0, `hsl(216,14%,${26 + q * 6}%)`); f.addColorStop(1, `hsl(218,18%,${16 + q * 4}%)`);
      c.fillStyle = f; c.fillRect(x + 1.5, y + 1.5, bw - 3, bh - 3);
      c.strokeStyle = 'rgba(255,255,255,.07)'; c.strokeRect(x + 2, y + 2, bw - 4, bh - 4);
      c.fillStyle = 'rgba(0,0,0,.5)'; c.beginPath(); c.arc(x + bw - 14, y + bh / 2, 4, 0, 6.3); c.fill(); c.fillStyle = 'rgba(210,190,140,.5)'; c.fillRect(x + bw - 14.6, y + bh / 2 - 2.4, 1.3, 4.8);
    }
    const l = c.createRadialGradient(W / 2, H * .62, 0, W / 2, H * .55, Math.hypot(W, H) * .6);
    l.addColorStop(0, 'rgba(255,190,70,.4)'); l.addColorStop(.45, 'rgba(60,30,0,.25)'); l.addColorStop(1, 'rgba(4,5,10,.88)');
    c.fillStyle = l; c.fillRect(0, 0, W, H);
  }
  const floor = () => H - heap.r * .7 - 6;
  function bake(to) { for (; baked < to; baked++) coin(pg, heap.X[baked], floor() - heap.Y[baked], heap.A[baked], heap.r); }

  function frame(now) {
    if (!open) return;
    const t = (now - t0) / 1000;
    let landed = 0;
    for (; air.length && t >= air[0].at + air[0].fall; landed++) {
      const a = air.shift(); bake(a.i + 1);
      if (window.FX && (landed < 2)) FX.sparks([heap.X[a.i], floor() - heap.Y[a.i]], ['#ffe27a', '#fff'], 3, 130, { life: [.2, .45], s: [1.6, 3] });
    }
    if (landed) opt.land && opt.land(baked);
    g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(wall, 0, 0); g.drawImage(pile, 0, 0); g.setTransform(dpr, 0, 0, dpr, 0, 0);
    for (const a of air) {
      const u = (t - a.at) / a.fall; if (u < 0) break;
      const y = floor() - heap.Y[a.i], f = u * u; coin(g, heap.X[a.i] + a.dx * (1 - u), -30 + (y + 30) * f, (a.i + (t * 22 | 0)) % 12, heap.r);
    }
    if (window.FX && baked && t > glint) { glint = t + .16; const i = Math.max(0, baked - 1 - (Math.random() * Math.min(baked, 500) | 0)); FX.glow([heap.X[i] - heap.r * .3, floor() - heap.Y[i] - heap.r * .3], '#fff2b0', 5 + Math.random() * 6, .4, .9); }
    if (!air.length && opt.done) { const d = opt.done; opt.done = null; d(); }
    raf = requestAnimationFrame(frame);
  }
  // show n coins, the last `fresh` of them falling in from above. land(k): k coins are in the heap; done: all are
  function show(n, fresh, o) {
    opt = o || {}; box.classList.add('on'); open = true;
    W = innerWidth; H = innerHeight; dpr = Math.min(2, window.devicePixelRatio || 1);
    for (const c of [cv, pile]) { c.width = W * dpr; c.height = H * dpr; }
    const top = document.querySelector('#vtop'), head = top.offsetTop + top.offsetHeight;      // not its place on the screen: the vault is still sliding in
    heap = grow(n, W, Math.max(80, H - head - 20)); paint(heap.r); room();
    pg.setTransform(dpr, 0, 0, dpr, 0, 0); baked = 0; air = [];
    fresh = clamp(fresh, 0, n); bake(n - fresh);
    const span = Math.min(1.5, .25 + fresh * .06);
    for (let i = 0; i < fresh; i++) air.push({ i: n - fresh + i, at: .15 + span * i / fresh, fall: .42, dx: (Math.random() - .5) * 90 });
    t0 = performance.now(); glint = 0; cancelAnimationFrame(raf); raf = requestAnimationFrame(frame);
    opt.land && opt.land(baked);
  }
  function hide() { open = false; opt = {}; air = []; cancelAnimationFrame(raf); box.classList.remove('on'); }
  addEventListener('resize', () => { if (open) show(heap.n, 0, { land: opt.land, done: opt.done }); });
  window.VAULT = { show, hide, grow, get open() { return open; }, get baked() { return baked; } };
})();
