// NOID Math: the light show. A WebGL sheet of glass over the page: glowing sparks, shards, smoke, coins, rays, and
// shock waves that bend what is under them, with the colours torn apart at the edge, as in NOID itself.
//
// The page is ordinary HTML and WebGL cannot read it, so when a wave starts the visible things are painted once more
// into a canvas (snap) and the wave shows that copy, bent, only where it passes. Everywhere else the glass is clear.
// Nothing here is needed to play: without WebGL every call does nothing. The loop runs only while something is alive.
(function () {
  'use strict';
  const cv = document.querySelector('#gl'), app = document.querySelector('#app');
  const calm = window.matchMedia && matchMedia('(prefers-reduced-motion:reduce)').matches;
  const R = Math.random, rnd = (a, b) => a + R() * (b - a), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rgbOf = {};
  const rgb = c => rgbOf[c] || (rgbOf[c] = [1, 3, 5].map(i => parseInt((c.length == 4 ? '#' + c[1] + c[1] + c[2] + c[2] + c[3] + c[3] : c).slice(i, i + 2), 16) / 255));
  const pick = c => rgb(Array.isArray(c) ? c[R() * c.length | 0] : c);

  // ---- the glass ----
  const MAXP = 2600, NF = 10;      // quads at once; numbers per corner: place 2, corner 2, colour 4, kind, extra
  const VS = 'attribute vec2 p;varying vec2 v;void main(){v=p*.5+.5;gl_Position=vec4(p,0.,1.);}';
  const PV = 'attribute vec2 a,b;attribute vec4 c;attribute vec2 k;uniform vec2 S;varying vec2 u;varying vec4 q;varying vec2 m;void main(){u=b;q=c;m=k;gl_Position=vec4(a.x/S.x*2.-1.,1.-a.y/S.y*2.,0.,1.);}';
  // kinds: 0 a glow with a white heart, 1 a flat shard, 2 a coin, 3 smoke, 4 a plain fill
  const PF = `precision mediump float;varying vec2 u;varying vec4 q;varying vec2 m;
void main(){float d=dot(u,u);vec3 c=q.rgb;float a=q.a;
if(m.x<.5){if(d>1.)discard;float h=1.-d,k=exp(-d*16.);c=mix(c,vec3(1.),k*.9);a*=h*h*h*.6+k;gl_FragColor=vec4(c*a,a*m.y);return;}
if(m.x<1.5){vec2 e=smoothstep(vec2(1.),vec2(.8),abs(u));a*=e.x*e.y;c*=m.y;}
else if(m.x<2.5){if(d>1.)discard;float r=sqrt(d);a*=smoothstep(1.,.9,r);c=mix(vec3(1.,.8,.2),vec3(1.,.93,.55),clamp(.5-u.x*.4-u.y*.6,0.,1.));
c=mix(c,vec3(.72,.42,.04),smoothstep(.72,.78,r)*(1.-smoothstep(.82,.88,r))*.7);c=mix(c,vec3(.5,.27,.02),smoothstep(.9,1.,r)*.8);c*=m.y;}
else if(m.x<3.5){if(d>1.)discard;float h=1.-d;a*=h*h;}
gl_FragColor=vec4(c*a,a);}`;
  const WF = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 v;uniform sampler2D T;uniform vec2 S;uniform vec4 Q[6];uniform vec3 C[6];uniform float K;
vec3 at(vec2 p){return texture2D(T,vec2(p.x/S.x,1.-p.y/S.y)).rgb;}
void main(){vec2 p=vec2(v.x,1.-v.y)*S,o=vec2(0.);float m=0.;vec3 e=vec3(0.);
for(int i=0;i<6;i++){vec4 q=Q[i];if(q.w!=0.){vec2 d=p-q.xy;float r=length(d)+.001,g=abs(q.w),w=(r-q.z)/(16.+12.*min(g,2.)),f=exp(-w*w);
o-=d/r*q.w*f*30.;m=max(m,smoothstep(.03,.22,g*f));e+=C[i]*min(g,1.2)*exp(-w*w*9.)*.55;}}
vec3 c=vec3(at(p+o*1.35).r,at(p+o).g,at(p+o*.65).b);
float l=clamp(max(e.r,max(e.g,e.b)),0.,1.);
gl_FragColor=mix(vec4(e,l*.8),vec4(c+e,1.)*m,K);}`;
  const RF = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 v;uniform vec2 S;uniform vec4 Y;uniform vec3 C;uniform float t,h;
void main(){vec2 d=vec2(v.x,1.-v.y)*S-Y.xy;float r=length(d),a=atan(d.y,d.x);
float f=.5+.5*sin(a*7.+t*1.1)*sin(a*4.-t*.7)+.35*sin(a*13.-t*1.9);f=clamp(f,0.,1.);f*=f;
float k=clamp(1.-r/Y.z,0.,1.);k=Y.w*(k*k*f*1.1+k*k*k*.35)*smoothstep(h*.7,h*1.3+1.,r);
vec3 c=mix(C,vec3(1.),k*.35);gl_FragColor=vec4(c*k,k*.75);}`;
  let gl = null, pP, pW, pR, bq, bp, bi, tex, W = 1, H = 1, dpr = 1, q = 1;
  const data = new Float32Array(MAXP * 4 * NF);
  function prog(vs, fs, names) {
    const p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o);
      if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o));
      gl.attachShader(p, o);
    }
    names.forEach((n, i) => gl.bindAttribLocation(p, i, n));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {};
    return { p, u: n => u[n] || (u[n] = gl.getUniformLocation(p, n)) };
  }
  function init() {
    try {
      gl = cv.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false });
      if (!gl) return;
      pP = prog(PV, PF, ['a', 'b', 'c', 'k']); pW = prog(VS, WF, ['p']); pR = prog(VS, RF, ['p']);
      bq = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bq); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      bp = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bp); gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
      const ix = new Uint16Array(MAXP * 6);
      for (let i = 0; i < MAXP; i++) ix.set([0, 1, 2, 2, 1, 3].map(k => k + i * 4), i * 6);
      bi = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, bi); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ix, gl.STATIC_DRAW);
      tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      size();
    } catch (e) { gl = null; }
  }
  function size() {
    W = innerWidth; H = innerHeight; dpr = Math.min(q < 1 ? 1 : 1.5, window.devicePixelRatio || 1);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  }
  cv.addEventListener('webglcontextlost', e => { e.preventDefault(); gl = null; });
  cv.addEventListener('webglcontextrestored', init);
  addEventListener('resize', () => { if (gl) size(); });

  // ---- a copy of the page for the waves to bend: boxes, letters and drawings, as they stand right now ----
  const shot = document.createElement('canvas'), g = shot.getContext('2d', { alpha: false });
  let shotAt = -1e9, hasShot = false;
  const solid = c => c && c != 'transparent' && !/, 0\)$/.test(c);
  function svg(el, al, z) {
    for (const e of el.querySelectorAll('path,circle,rect,ellipse,text')) {
      const cs = getComputedStyle(e), m = e.getScreenCTM(); if (!m || cs.display == 'none') continue;
      let o = al * cs.opacity; for (let p = e.parentNode; p != el; p = p.parentNode) o *= getComputedStyle(p).opacity;
      if (o < .05) continue;
      g.globalAlpha = o; g.setTransform(z * m.a, z * m.b, z * m.c, z * m.d, z * m.e, z * m.f);
      const n = k => e[k].baseVal.value, url = c => /^url/.test(c) ? night() ? '#4d5469' : '#2b2e38' : c;
      if (e.tagName == 'text') {
        g.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`; g.fillStyle = url(cs.fill); g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(e.textContent, +e.getAttribute('x') || 0, +e.getAttribute('y') || 0); continue;
      }
      const p = new Path2D(e.tagName == 'path' ? e.getAttribute('d') : undefined);
      if (e.tagName == 'circle') p.arc(n('cx'), n('cy'), n('r'), 0, 6.2832);
      else if (e.tagName == 'ellipse') p.ellipse(n('cx'), n('cy'), n('rx'), n('ry'), 0, 0, 6.2832);
      else if (e.tagName == 'rect') p.roundRect ? p.roundRect(n('x'), n('y'), n('width'), n('height'), n('rx')) : p.rect(n('x'), n('y'), n('width'), n('height'));
      if (cs.fill != 'none') { g.fillStyle = url(cs.fill); g.fill(p); }
      if (cs.stroke != 'none') { g.strokeStyle = cs.stroke; g.lineWidth = parseFloat(cs.strokeWidth); g.lineCap = cs.strokeLinecap; g.stroke(p); }
    }
    g.setTransform(z, 0, 0, z, 0, 0);
  }
  const night = () => document.documentElement.dataset.theme == 'night';
  function walk(el, al, z, tilt) {
    const cs = getComputedStyle(el); al *= cs.opacity;
    if (cs.display == 'none' || cs.visibility == 'hidden' || al < .05) return;
    if (el.tagName == 'svg') return svg(el, al, z);
    const r = el.getBoundingClientRect(), w = el.offsetWidth, h = el.offsetHeight;
    if (el.id == 'sheet') { const m = /matrix\(([^,]+),([^,]+)/.exec(cs.transform); if (m) tilt = Math.atan2(+m[2], +m[1]); }
    const line = parseFloat(cs.borderTopWidth), side = parseFloat(cs.borderLeftWidth);
    if (w && h && (solid(cs.backgroundColor) || line || side)) {
      g.save(); g.globalAlpha = al; g.translate(r.left + r.width / 2, r.top + r.height / 2); if (tilt) g.rotate(tilt);
      g.beginPath(); const rad = Math.min(parseFloat(cs.borderTopLeftRadius) || 0, h / 2, w / 2);
      g.roundRect ? g.roundRect(-w / 2, -h / 2, w, h, rad) : g.rect(-w / 2, -h / 2, w, h);
      if (solid(cs.backgroundColor)) { g.fillStyle = cs.backgroundColor; g.fill(); }
      if (line && solid(cs.borderTopColor)) { g.strokeStyle = cs.borderTopColor; g.lineWidth = line; g.stroke(); }
      else if (side && !line) {      // the brackets
        g.strokeStyle = cs.borderLeftColor; g.lineWidth = side;
        for (const s of cs.borderRightWidth == '0px' ? [-1] : [-1, 1]) { g.beginPath(); g.ellipse(s * (w / 2 - h * .12), 0, h * .12, h / 2, 0, s < 0 ? 1.57 : -1.57, s < 0 ? 4.71 : 1.57); g.stroke(); }
      }
      if (el.id == 'sheet') {      // squared paper
        g.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue('--grid'); g.lineWidth = 1; g.beginPath();
        for (let x = 6.5; x < w; x += 19) { g.moveTo(x - w / 2, -h / 2); g.lineTo(x - w / 2, h / 2); }
        for (let y = 6.5; y < h; y += 19) { g.moveTo(-w / 2, y - h / 2); g.lineTo(w / 2, y - h / 2); }
        g.stroke();
      }
      g.restore();
    }
    for (const c of el.childNodes) {
      if (c.nodeType == 1) walk(c, al, z, tilt);
      else if (c.nodeType == 3 && c.data.trim()) {
        const ra = document.createRange(); ra.selectNodeContents(c); const b = ra.getBoundingClientRect(); if (!b.width) continue;
        g.save(); g.globalAlpha = al; g.translate(b.left + b.width / 2, b.top + b.height / 2); if (tilt) g.rotate(tilt);
        g.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`; g.fillStyle = cs.color; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(c.data, 0, 0); g.restore();
      }
    }
  }
  function snap(now) {
    shotAt = now;
    try {
      const z = q < 1 ? .75 : 1.25, w = Math.round(W * z), h = Math.round(H * z), keep = app.style.transform;
      if (shot.width != w || shot.height != h) { shot.width = w; shot.height = h; }
      app.style.transform = '';
      g.setTransform(z, 0, 0, z, 0, 0); g.globalAlpha = 1; g.drawImage(document.querySelector('#wood'), 0, 0, W, H);
      walk(app, 1, z, 0);
      const dim = document.querySelector('#dim'), o = +getComputedStyle(dim).opacity;      // the light over the table may be down
      if (o > .05) {
        const v = k => parseFloat(dim.style.getPropertyValue(k)) || 0, m = Math.min(W, H), f = g.createRadialGradient(v('--x'), v('--y'), 0, v('--x'), v('--y'), m * .95);
        f.addColorStop(0, 'rgba(10,4,0,.12)'); f.addColorStop(.36, 'rgba(10,4,0,.5)'); f.addColorStop(1, 'rgba(8,3,0,.82)'); g.globalAlpha = o; g.fillStyle = f; g.fillRect(0, 0, W, H);
      }
      for (const e of document.querySelectorAll('#fx>.cap,#fx>.sum')) walk(e, 1, z, 0);
      app.style.transform = keep;
      gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, shot);
      hasShot = true;
    } catch (e) { hasShot = false; }      // then the waves are rings of light alone
  }

  // ---- what is alive ----
  let P = [], waves = [], tails = [], rays = null, flash = 0, flashC = [1, 1, 1], shake = 0, zoom = 0, zx = 0, zy = 0, time = 0, last = 0, on = false, slow = 0, fixed = false;
  function go() { if (!on && gl) { on = true; last = performance.now(); requestAnimationFrame(frame); } }
  // one particle. s: size, e: size at the end, st: how much speed stretches it, g: pull down, dr: drag, k: kind,
  // o: how much a glow covers what is under it (1 paint, 0 pure light), wait: seconds before it is born
  function add(p) { if (P.length >= MAXP - 2) return; p.t = -(p.wait || 0); P.push(p); go(); }
  function burst(at, o) {
    if (!gl) return;
    const n = Math.max(1, Math.round((o.n || 12) * q * (calm ? .4 : 1))), v = o.v || [60, 260], l = o.life || [.35, .8], s = o.s || [2, 5];
    for (let i = 0; i < n; i++) {
      const a = o.dir == null ? R() * 6.2832 : o.dir + (R() - .5) * (o.spread || 1), sp = rnd(v[0], v[1]) * (o.even ? 1 : Math.sqrt(R())), r = o.r || 0;
      add({ x: at[0] + Math.cos(a) * r * R(), y: at[1] + Math.sin(a) * r * R(), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - (o.up || 0), g: o.g == null ? 260 : o.g, dr: o.dr == null ? 2.2 : o.dr,
        life: rnd(l[0], l[1]), s: rnd(s[0], s[1]), e: o.e == null ? .2 : o.e, c: pick(o.c || '#fff'), a: o.a || 1, k: o.k || 0, o: o.o == null ? .8 : o.o, st: o.st || 0, rot: R() * 6.28, vr: rnd(-14, 14), tw: o.tw || 0, wait: (o.wait || 0) + (o.late || 0) * R() });
    }
  }
  const sparks = (at, c, n, v, o) => burst(at, Object.assign({ n, c, v: [v * .3, v], s: [2.4, 4.6], life: [.3, .75], st: .022, g: 420, dr: 2.6 }, o));
  const shards = (at, c, n, v, o) => burst(at, Object.assign({ n, c, k: 1, v: [v * .3, v], s: [3, 8], e: .7, life: [.6, 1.2], g: 900, dr: 1, up: v * .4 }, o));
  const glow = (at, c, s, life, a) => { if (gl) add({ x: at[0], y: at[1], vx: 0, vy: 0, g: 0, dr: 0, life: life || .4, s, e: 1.5, c: pick(c), a: a || .9, k: 0, o: .6, st: 0, rot: 0, vr: 0, tw: 0 }); };
  const smoke = (at, n, v) => burst(at, { n, c: ['#2a211c', '#4a3a30', '#6b574a'], k: 3, v: [v * .2, v], s: [26, 60], e: 2, life: [.8, 1.7], g: -70, dr: 2.4, a: .55 });
  function confetti(n, c) {      // from above, all over
    if (!gl) return;
    n = Math.round(n * q * (calm ? .3 : 1));
    for (let i = 0; i < n; i++) add({ x: R() * W, y: -20, vx: rnd(-50, 50), vy: rnd(60, 260), g: 190, dr: .7, life: rnd(2, 3.4), s: rnd(3.5, 6.5), e: 1, c: pick(c), a: 1, k: 1, o: 1, st: 0, rot: R() * 6, vr: rnd(-9, 9), tw: 0, sway: rnd(1, 4), wait: R() * .8 });
  }
  const gather = (at, c, n, r, life) => {      // light drawn into a point
    if (gl) for (let i = 0; i < n * q; i++) { const a = R() * 6.28, d = r * rnd(.6, 1.2), x = at[0] + Math.cos(a) * d, y = at[1] + Math.sin(a) * d; add({ path: [x, y, x + Math.cos(a + 1.3) * d * .5, y + Math.sin(a + 1.3) * d * .5, at[0], at[1]], pow: 2, x, y, vx: 0, vy: 0, life: life * rnd(.6, 1), s: rnd(3, 6), e: .5, c: pick(c), a: 1, k: 0, o: .8, st: .01, rot: 0, vr: 0, tw: 0 }); }
  };
  // coins from one place to another in an arc; each(i) is called as every one of them lands
  function coins(from, to, n, o) {
    o = o || {};
    if (!gl) { for (let i = 0; i < n; i++) setTimeout(() => o.each && o.each(i), 300); return; }
    for (let i = 0; i < n; i++) {
      const x = from[0] + rnd(-1, 1) * (o.r || 6), y = from[1] + rnd(-1, 1) * (o.r || 6), up = o.up || 120;
      add({ path: [x, y, (x + to[0]) / 2 + rnd(-1, 1) * (o.wide || 60), Math.min(y, to[1]) - rnd(.4, 1) * up, to[0] + rnd(-4, 4), to[1] + rnd(-4, 4)], pow: 1, x, y, vx: 0, vy: 0, life: o.life || .55, s: o.s || 9, e: o.e || 1, c: [1, 1, 1], a: 1, k: 2, o: 1, st: 0, rot: 0, vr: 0, tw: 0, flip: rnd(9, 20), wait: (o.wait || 0) + i * (o.gap == null ? .035 : o.gap), done: () => o.each && o.each(i) });
    }
  }
  // a rocket, then a burst: a ball, a ring or a weeping willow
  function rocket(x, y, c, big, pop) {
    if (!gl) return;
    const x0 = x + rnd(-50, 50);
    add({ path: [x0, H + 10, x0, (H + y) / 2, x, y], pow: .7, x: x0, y: H, vx: 0, vy: 0, life: .5, s: 5, e: .6, c: [1, .95, .75], a: 1, k: 0, o: .7, st: .02, rot: 0, vr: 0, tw: 0, trail: '#ffd98a', done() {
      const kind = R() * 3 | 0, v = 190 + big * 26, n = 34 + big * 9;
      glow([x, y], c, 60 + big * 9, .3); if (big > 3) shock(x, y, .3, 420, c);
      sparks([x, y], [c, '#fff', c], n, v, kind == 1 ? { even: true, v: [v * .8, v * .86], g: 120, dr: 2, life: [.7, 1.1], tw: 1 } : kind == 2 ? { g: 210, dr: 1.5, life: [1, 1.7], s: [2, 3.6], c: [c, '#ffe9a8'], tw: 1 } : { life: [.5, 1.1], g: 170, tw: 1 });
      pop && pop();
    } });
  }
  function shock(x, y, a, v, c, wait) {      // a > 0 runs out, a < 0 falls in
    if (!gl || calm) return;
    if (waves.length > 5) waves.shift();
    waves.push({ x, y, a, v: v || 560, r: a < 0 ? 170 : 4, c: rgb(c || '#ffffff'), wait: wait || 0 }); go();
  }
  function shine(at, c, r, power, life, hole) { if (gl) { rays = { x: at[0], y: at[1], c: rgb(c), r, p: power, life, t: 0, hole: hole || 0 }; go(); } }
  const dark = () => { if (rays) rays.life = Math.min(rays.life, rays.t + .3); };
  function blink(a, c) { if (!gl) return; a *= calm ? .3 : 1; if (a >= flash) { flash = a; flashC = rgb(c || '#ffffff'); } go(); }
  function kick(a) { if (!calm) { shake = Math.min(26, Math.max(shake, a)); go(); } }
  function punch(at, a) { if (!calm) { zoom = Math.max(zoom, a); zx = at[0]; zy = at[1]; go(); } }
  function follow(el, c, s) { if (gl) { tails.push({ el, c, s: s || 7, x: null }); go(); } }      // a comet's tail behind a thing in flight

  // ---- the loop ----
  let n = 0;
  function quad(x, y, w, h, co, si, c, a, k, e) {
    if (n >= MAXP) return;
    let i = n++ * 4 * NF;
    for (let j = 0; j < 4; j++) {
      const u = j & 1 ? 1 : -1, v = j & 2 ? 1 : -1, px = u * w, py = v * h;
      data[i++] = x + px * co - py * si; data[i++] = y + px * si + py * co; data[i++] = u; data[i++] = v;
      data[i++] = c[0]; data[i++] = c[1]; data[i++] = c[2]; data[i++] = a; data[i++] = k; data[i++] = e;
    }
  }
  function step(dt) {
    for (const t of tails) {
      if (!t.el.isConnected) { t.off = true; continue; }
      const b = t.el.getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2, m = t.x == null ? 1 : Math.min(8, 1 + Math.hypot(x - t.x, y - t.y) / 9);
      for (let i = 0; i < m; i++) { const f = t.x == null ? 1 : (i + 1) / m; burst([t.x == null ? x : t.x + (x - t.x) * f, t.x == null ? y : t.y + (y - t.y) * f], { n: 1, c: [t.c, t.c, '#ffffff'], v: [0, 34], s: [t.s * .6, t.s * 1.5], life: [.18, .42], g: 0, dr: 3, r: 5 }); }
      t.x = x; t.y = y;
    }
    tails = tails.filter(t => !t.off);
    const born = P; P = [];
    for (const p of born) {
      p.t += dt; if (p.t < 0) { P.push(p); continue; }
      const f = p.t / p.life;
      if (f >= 1) { if (p.done) p.done(); continue; }
      const ox = p.x, oy = p.y;
      if (p.path) {
        const a = p.path, u = Math.pow(f, p.pow), w = 1 - u;
        p.x = w * w * a[0] + 2 * w * u * a[2] + u * u * a[4]; p.y = w * w * a[1] + 2 * w * u * a[3] + u * u * a[5];
        p.vx = (p.x - ox) / dt; p.vy = (p.y - oy) / dt;
        if (p.trail) burst([p.x, p.y], { n: 2, c: p.trail, v: [0, 30], s: [2, 4], life: [.2, .45], g: 60 });
      } else {
        const d = Math.exp(-p.dr * dt); p.vx *= d; p.vy = p.vy * d + p.g * dt;
        p.x += p.vx * dt + (p.sway ? Math.sin(p.t * p.sway) * 40 * dt : 0); p.y += p.vy * dt;
        if (p.y > H + 60) continue;
      }
      p.rot += p.vr * dt; P.push(p);
    }
    for (const w of waves) { if (w.wait > 0) { w.wait -= dt; continue; } w.r += w.v * dt * (w.a < 0 ? -.75 : 1); w.k = (w.k == null ? 1 : w.k) - dt * (w.a < 0 ? 0 : 1.55); if (w.r < 4) w.k = 0; }
    waves = waves.filter(w => w.wait > 0 || w.k > 0);
    if (rays) { rays.t += dt; if (rays.t > rays.life) rays = null; }
    flash = Math.max(0, flash - dt * 3.2);
    shake *= Math.pow(.004, dt); if (shake < .3) shake = 0;
    zoom *= Math.pow(.003, dt); if (zoom < .002) zoom = 0;
    app.style.transformOrigin = zoom ? `${zx}px ${zy}px` : '';
    app.style.transform = shake || zoom ? `translate(${(rnd(-1, 1) * shake).toFixed(1)}px,${(rnd(-1, 1) * shake).toFixed(1)}px) rotate(${(rnd(-1, 1) * shake * .06).toFixed(2)}deg) scale(${(1 + zoom).toFixed(4)})` : '';
  }
  const Q = new Float32Array(24), C = new Float32Array(18);
  function full(p) { gl.useProgram(p.p); gl.bindBuffer(gl.ARRAY_BUFFER, bq); for (let i = 1; i < 4; i++) gl.disableVertexAttribArray(i); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.uniform2f(p.u('S'), W, H); }
  function draw(now) {
    gl.viewport(0, 0, cv.width, cv.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    const live = waves.filter(w => !(w.wait > 0));
    if (live.length) {
      if (now - shotAt > (q < 1 ? 1e4 : 150)) snap(now);
      Q.fill(0); live.forEach((w, i) => { Q.set([w.x, w.y, w.r, w.a * (w.a < 0 ? 1 : w.k)], i * 4); C.set(w.c, i * 3); });
      full(pW); gl.uniform4fv(pW.u('Q[0]'), Q); gl.uniform3fv(pW.u('C[0]'), C); gl.uniform1f(pW.u('K'), hasShot ? 1 : 0); gl.uniform1i(pW.u('T'), 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    } else shotAt = -1e9;
    if (rays) {
      const f = rays.t / rays.life, a = rays.p * Math.min(1, rays.t * 6) * Math.min(1, (rays.life - rays.t) * 3);
      full(pR); gl.uniform4f(pR.u('Y'), rays.x, rays.y, rays.r * (.7 + .3 * Math.min(1, f * 3)), a); gl.uniform3fv(pR.u('C'), rays.c); gl.uniform1f(pR.u('t'), time); gl.uniform1f(pR.u('h'), rays.hole);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    n = 0;
    for (const p of P) {
      if (p.t < 0) continue;
      const f = p.t / p.life, s = p.s * (1 + (p.e - 1) * f), a = p.a * (p.path ? 1 : p.k == 3 ? Math.min(1, f * 8) * (1 - f) : Math.min(1, (1 - f) * 2.5)) * (p.tw && f > .4 ? .45 + .55 * Math.sin(p.t * 45 + p.rot) : 1);
      if (p.k == 0) {
        const sp = p.st ? Math.hypot(p.vx, p.vy) : 0, l = 1 + Math.min(7, sp * p.st), co = sp ? p.vx / sp : 1, si = sp ? p.vy / sp : 0;
        quad(p.x, p.y, s * 2.1 * l, s * 2.1, co, si, p.c, a, 0, p.o);
      } else if (p.k == 2) { const c = Math.cos(p.t * p.flip); quad(p.x, p.y, s, s * Math.max(.22, Math.abs(c)), 1, 0, p.c, a, 2, .8 + .25 * Math.abs(c)); }
      else if (p.k == 1) { const c = Math.cos(p.rot * 1.7); quad(p.x, p.y, s, s * Math.max(.15, Math.abs(c)) * 1.4, Math.cos(p.rot), Math.sin(p.rot), p.c, a, 1, .72 + .38 * Math.abs(c)); }
      else quad(p.x, p.y, s, s, 1, 0, p.c, a, p.k, 1);
    }
    if (flash > .01) quad(W / 2, H / 2, W, H, 1, 0, flashC, Math.min(.85, flash), 4, 1);
    if (n) {
      gl.useProgram(pP.p); gl.bindBuffer(gl.ARRAY_BUFFER, bp); gl.bufferSubData(gl.ARRAY_BUFFER, 0, data.subarray(0, n * 4 * NF)); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, bi);
      [[2, 0], [2, 2], [4, 4], [2, 8]].forEach(([w, at], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, w, gl.FLOAT, false, NF * 4, at * 4); });
      gl.uniform2f(pP.u('S'), W, H); gl.drawElements(gl.TRIANGLES, n * 6, gl.UNSIGNED_SHORT, 0);
    }
  }
  function frame(now) {
    if (!gl) { on = false; return; }
    const raw = (now - last) / 1000, dt = clamp(raw, .001, .05); last = now; time += dt;
    // a phone that cannot keep up gets fewer particles, a coarser glass and one copy of the page per wave
    if (raw < .4) slow = slow * .95 + (raw > .026 ? .05 : 0);
    if (q == 1 && slow > .6 && !fixed) { q = .55; size(); }
    step(dt); draw(now);
    if (P.length || waves.length || tails.length || rays || flash > 0 || shake || zoom) requestAnimationFrame(frame);
    else { on = false; gl.clear(gl.COLOR_BUFFER_BIT); }
  }
  // everything ends at once, and nothing that was on its way is called any more
  function clear() { P = []; waves = []; tails = []; rays = null; flash = shake = zoom = 0; app.style.transform = ''; if (gl) gl.clear(gl.COLOR_BUFFER_BIT); }
  init();
  window.FX = { burst, sparks, shards, glow, smoke, confetti, gather, coins, rocket, shock, shine, dark, blink, kick, punch, follow, clear, get ok() { return !!gl; }, get load() { return P.length; }, get q() { return q; }, set q(v) { q = v; fixed = true; if (gl) size(); }, snap: () => { snap(performance.now()); return shot; } };
})();
