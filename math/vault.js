// NOID Math: the vault. Every coin the player has is drawn as a coin of its own. What was there before stands in neat
// stacks of ten (or of twenty, fifty and so on when there are many). What has just been won is thrown in by the handful:
// it knocks against the stacks, scatters and stays lying in front of them. All coins are of one size, so the eye
// compares the prize with the treasure. By the next visit the handful has been stacked too. The same numbers always make
// the same picture; when there are many coins they get smaller, so that all of them fit the room.
(function () {
  'use strict';
  const box = document.querySelector('#vault'), cv = document.querySelector('#heap'), g = cv.getContext('2d');
  const pile = document.createElement('canvas'), pg = pile.getContext('2d'), wall = document.createElement('canvas');
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  let W = 1, H = 1, dpr = 1, art = [], artR = 0, open = false, heap = null, air = [], baked = 0, raf = 0, t0 = 0, opt = {}, glint = 0, thump = 0;

  const FLAT = .4, EDGE = .3, CAPS = [10, 20, 50, 100, 200, 500];      // how flat a lying coin looks, how thick it is, how many go into a stack
  // where each of n coins lies in a room w wide with h of height to fill; the last `fresh` of them are the handful.
  // X, Y: the middle of the coin, Y up from the floor; hx, hy: where a thrown coin hits; hid: a coin nobody can see
  function plan(n, fresh, w, h) {
    let s = 987654321 + n; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647;
    const old = n - fresh; let r, cap, cols, rows, th, dy, front;
    for (r = 27; ; r -= r > 8 ? 1 : .5) {
      cols = Math.max(1, Math.floor((w - 12 - r) / (2.16 * r))); cap = CAPS.find(c => old <= c * cols * 4) || CAPS[CAPS.length - 1];
      rows = Math.ceil(Math.ceil(old / cap) / cols); th = r * EDGE; dy = 2.2 * r * FLAT;
      front = fresh ? Math.min(h * .4, Math.max(2.4 * r, fresh * 4 * r * r * FLAT / w * .8)) + r * .9 : 0;      // the free floor before the stacks
      if (r <= 3 || front + rows * dy + Math.min(old, cap) * th + r <= h) break;
    }
    const X = new Float32Array(n), Y = new Float32Array(n), A = new Uint8Array(n), hx = new Float32Array(n), hy = new Float32Array(n), hid = new Uint8Array(n), tops = [];
    const stacks = Math.ceil(old / cap), pitch = 2.16 * r;
    for (let k = 0; k < stacks; k++) {      // the back row first; the last row, in front, may be shorter
      const row = Math.floor(k / cols), m = Math.min(cols, stacks - row * cols), x = w / 2 + (k % cols - (m - 1) / 2) * pitch + (row % 2 && m == cols ? pitch / 4 : m == cols && rows > 1 ? -pitch / 4 : 0);
      const y0 = front + (rows - 1 - row) * dy, high = Math.min(cap, old - k * cap), veiled = row < rows - 2 ? cap - Math.ceil((dy * 2 + 2 * r) / th) : 0;
      for (let i = 0; i < high; i++) { const c = k * cap + i; X[c] = x + (rnd() - .5) * r * .1; Y[c] = y0 + i * th; hid[c] = i < veiled ? 1 : 0; }
      tops.push(k * cap + high - 1);
    }
    const wide = stacks ? Math.min(cols, stacks) * pitch / 2 : r * 2, tall = Math.min(old, cap) * th, far = Math.min(w / 2 - r, r * (2.2 + Math.sqrt(fresh) * .95)), mid = w / 2 + (rnd() - .5) * Math.max(0, w - 2 * r - 2 * far) * .5;
    const deep = Math.max(0, front - r * .9);
    for (let i = old; i < n; i++) {
      let u; do u = (rnd() + rnd() + rnd() - 1.5) / 1.1; while (Math.abs(u) > 1);
      const x = mid + u * far, z = deep * rnd(); let up = 0;
      for (let j = Math.max(old, i - 500); j < i; j++) { const d = Math.hypot(X[j] - x, (Y[j] - hx[j] - z) / FLAT); if (d < 1.5 * r) up = Math.max(up, hx[j] + th * (d < r ? .95 : .55)); }      // it lies on what already lies there; hx holds the height for a moment
      X[i] = x; Y[i] = z + up; hx[i] = up; A[i] = rnd() * 8; hy[i] = front + tall * (.1 + .8 * rnd());
    }
    for (let i = old; i < n; i++) hx[i] = Math.max(w / 2 - wide, Math.min(w / 2 + wide, X[i] * .7 + w * .15 + (rnd() - .5) * 2 * r));
    return { n, old, r, th, cap, front, rows, X, Y, A, hx, hy, hid, tops };
  }

  // pictures of one coin: twelve of it turning in the air, then eight of it lying, then one in a stack
  function paint(r) {
    if (artR == r * dpr) return; artR = r * dpr; art = [];
    for (let i = 0; i < 21; i++) {
      const c = document.createElement('canvas'), d = Math.ceil((r * 2 + 6) * dpr); c.width = c.height = d;
      const x = c.getContext('2d'), lying = i >= 12, sq = lying ? FLAT + (i < 20 ? (i % 3 - 1) * .035 : 0) : .12 + .86 * (i * 5 % 12) / 11, th = lying ? r * EDGE : r * .24 * (1.15 - sq);
      x.scale(dpr, dpr); x.translate(r + 3, r + 3); x.rotate(i == 20 ? 0 : lying ? ((i * 5 % 8) / 7 - .5) * .3 : ((i * 7 % 12) / 11 - .5) * .9);
      const oval = (dy, k) => { x.beginPath(); x.ellipse(0, dy, r * k, r * sq * k, 0, 0, 6.2832); }, disc = (dy, f, k) => { oval(dy, k); x.fillStyle = f; x.fill(); };
      disc(th + r * .06, 'rgba(40,16,0,.5)', 1.05);
      const e = x.createLinearGradient(-r, 0, r, 0); for (const [at, col] of [[0, '#8a4f08'], [.22, '#ffdf7e'], [.45, '#d8920f'], [.8, '#a5640a'], [1, '#6e3c04']]) e.addColorStop(at, col);      // the edge, round and lit from the left
      for (let k = th; k > 0; k -= Math.max(.4, r * .06)) disc(k, e, 1);
      oval(th, 1); x.strokeStyle = 'rgba(70,32,0,.55)'; x.lineWidth = Math.max(.5, r * .05); x.stroke();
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
    const back = floor() - heap.front - Math.max(1, heap.rows) * heap.r * .9 - heap.r * 1.2, f = c.createLinearGradient(0, back, 0, H);      // the floor the coins stand on
    f.addColorStop(0, '#12151d'); f.addColorStop(.12, '#3a3f4c'); f.addColorStop(1, '#4b505e'); c.fillStyle = f; c.fillRect(0, back, W, H - back);
    const l = c.createRadialGradient(W / 2, H * .62, 0, W / 2, H * .55, Math.hypot(W, H) * .6);
    l.addColorStop(0, 'rgba(255,190,70,.4)'); l.addColorStop(.45, 'rgba(60,30,0,.25)'); l.addColorStop(1, 'rgba(4,5,10,.88)');
    c.fillStyle = l; c.fillRect(0, 0, W, H);
  }
  const floor = () => H - heap.r * .85 - 8;
  const spot = i => [heap.X[i], floor() - heap.Y[i]];
  function bake(to) { for (; baked < to; baked++) if (!heap.hid[baked]) coin(pg, heap.X[baked], floor() - heap.Y[baked], baked < heap.old ? 20 : 12 + heap.A[baked], heap.r); }

  // a thrown coin: out of the player's hand up against the stacks (IN), then off them and down to its place (OUT)
  const IN = .36, OUT = .62;
  function flight(a, t) {
    const i = a.i, r = heap.r, y1 = floor() - heap.hy[i], y2 = floor() - heap.Y[i];
    if (t < IN) { const u = t / IN; return [a.x0 + (heap.hx[i] - a.x0) * u, H + 40 + (y1 - H - 40) * u - Math.sin(u * 3.1416) * a.up, 1 + .7 * (1 - u)]; }
    const u = (t - IN) / OUT, x = heap.hx[i] + (heap.X[i] - heap.hx[i]) * (1 - (1 - u) * (1 - u));
    if (u < .7) { const v = u / .7; return [x, y1 + (y2 - y1) * v * v - Math.sin(v * 3.1416) * a.hop, 1]; }
    return [x, y2 - Math.sin((u - .7) / .3 * 3.1416) * r * .5, 1];      // one small bounce where it lands
  }
  function frame(now) {
    if (!open) return;
    const t = (now - t0) / 1000;
    let landed = 0;
    for (; air.length && t >= air[0].at + IN + OUT; landed++) bake(air.shift().i + 1);
    if (landed) opt.land && opt.land(baked);
    let hits = 0;
    for (const a of air) {
      if (t < a.at + IN) break;
      if (a.hit) continue;
      a.hit = true; if (window.FX && hits++ < 2) { const p = [heap.hx[a.i], floor() - heap.hy[a.i]]; FX.sparks(p, ['#ffe27a', '#fff'], 5, 220, { life: [.2, .45], s: [1.6, 3] }); if (!thump) { FX.glow(p, '#ffe9a0', 70, .35); FX.kick(Math.min(7, 2 + air.length * .12)); } }
      thump = thump || t;
    }
    const sway = thump && t - thump < .5 ? Math.sin((t - thump) * 60) * 2.2 * (1 - (t - thump) * 2) : 0;      // the stacks shiver and stay
    g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(wall, 0, 0); g.drawImage(pile, sway * dpr, 0); g.setTransform(dpr, 0, 0, dpr, 0, 0);
    for (const a of air) {
      if (t < a.at) break;
      const [x, y, k] = flight(a, t - a.at); coin(g, x, y, (a.i * 5 + (t * 24 | 0)) % 12, heap.r * k);
    }
    if (window.FX && baked && t > glint) { glint = t + .16; const f = baked - heap.old, i = f > 0 && Math.random() < .5 ? heap.old + Math.random() * f | 0 : heap.tops[Math.random() * heap.tops.length | 0]; if (i < baked) { const p = spot(i); FX.glow([p[0] - heap.r * .3, p[1] - heap.r * .15], '#fff2b0', 5 + Math.random() * 6, .4, .9); } }
    if (!air.length && opt.done) { const d = opt.done; opt.done = null; d(); }
    raf = requestAnimationFrame(frame);
  }
  // show n coins, the last `fresh` of them thrown in. land(k): k coins are in the vault; done: all are; still: they lie there already
  function show(n, fresh, o) {
    opt = o || {}; box.classList.add('on'); open = true;
    W = innerWidth; H = innerHeight; dpr = Math.min(2, window.devicePixelRatio || 1);
    for (const c of [cv, pile]) { c.width = W * dpr; c.height = H * dpr; }
    const top = document.querySelector('#vtop'), head = top.offsetTop + top.offsetHeight;      // not its place on the screen: the vault is still sliding in
    fresh = clamp(fresh, 0, n); heap = plan(n, fresh, W, Math.max(80, H - head - 24)); paint(heap.r); room();
    pg.setTransform(dpr, 0, 0, dpr, 0, 0); baked = 0; air = []; thump = 0; bake(opt.still ? n : n - fresh);
    const span = Math.min(.9, fresh * .016), hand = W * (.3 + .4 * Math.random());
    for (let i = baked; i < n; i++) air.push({ i, at: .2 + span * (i - heap.old) / fresh, x0: hand + (Math.random() - .5) * W * .3, up: H * (.05 + .1 * Math.random()), hop: heap.r * (.8 + 2.2 * Math.random()) });
    t0 = performance.now(); glint = 0; cancelAnimationFrame(raf); raf = requestAnimationFrame(frame);
    opt.land && opt.land(baked);
  }
  function hide() { open = false; opt = {}; air = []; cancelAnimationFrame(raf); box.classList.remove('on'); }
  addEventListener('resize', () => { if (open) show(heap.n, heap.n - heap.old, { land: opt.land, done: opt.done, still: true }); });
  window.VAULT = { show, hide, plan, get open() { return open; }, get baked() { return baked; } };
})();
