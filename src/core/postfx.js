// ---------- post-processing: bloom, gravitational lensing, shockwaves, CRT ----------
// The whole game is drawn into a tiny 2D canvas (180 x ~320..400). This module uploads it
// to WebGL every frame and runs three cheap passes. Without WebGL it just blits.
const fxs = { shake: 0, sx: 0, sy: 0, ab: 0, fl: 0, fc: [1, 1, 1], sh: [], lens: [], tint: [1, 1, 1], crt: 1, zx: 0, zy: 0, zm: 0,
  fov: 0, fovT: 0, turn: 0, turnT: 0 };     // speed view: how wide the lens is (0..1) and how hard we bank (-1..1)
function shake(a) { fxs.shake = min(7, max(fxs.shake, a)); }
function flash(a, c) { if (a >= fxs.fl) { fxs.fl = a; fxs.fc = c || [1, 1, 1]; } }
function aberr(a) { fxs.ab = max(fxs.ab, a); }
// punch-in zoom centred on a point (decays by itself)
function zoomPunch(x, y, a = .12) { fxs.zx = x; fxs.zy = y; fxs.zm = max(fxs.zm, a); }
function shock(x, y, a = 1, s = 150) { if (fxs.sh.length >= 6) fxs.sh.shift(); fxs.sh.push({ x, y, r: 1, a, s }); }
// A screen laid over the world (a menu, a rescue puzzle) hides the holes under it: `l.c` goes to 1 and the last pass
// cuts no black disc and no bright ring out of that screen. The hole still bends it, but as a soft bulge that turns
// nothing inside out, so everything written there stays readable. With a box (x, y, w, h) only holes under the box
// or right beside it are covered; without one, all of them.
function lensCover(a, x, y, w, h) {
  for (const l of fxs.lens) {
    const d = x == null ? 0 : hypot(max(x - l.x, 0, l.x - x - w), max(y - l.y, 0, l.y - y - h));
    l.c = max(l.c || 0, min(1, a * 2.5) * (1 - smooth(clamp((d - l.r * 1.2) / (l.r + 2), 0, 1))));
  }
}
function fxUpdate(dt) {
  fxs.shake *= pow(.0015, dt); if (fxs.shake < .06) fxs.shake = 0;
  fxs.sx = round(rnd(-1, 1) * fxs.shake); fxs.sy = round(rnd(-1, 1) * fxs.shake);
  fxs.ab = max(0, fxs.ab - dt * 4);
  fxs.fl = max(0, fxs.fl - dt * 3);
  fxs.zm *= pow(.0008, dt); if (fxs.zm < .002) fxs.zm = 0;
  fxs.fov += (fxs.fovT - fxs.fov) * min(1, dt * 3.5); if (fxs.fov < .003) fxs.fov = 0;
  fxs.turn += (fxs.turnT - fxs.turn) * min(1, dt * 5);
  for (const s of fxs.sh) { s.r += s.s * dt; s.a -= dt * 1.5; }
  fxs.sh = fxs.sh.filter(s => s.a > 0);
}
// The last pass bends the picture on its way to the screen: at screen point (x, y) it shows the scene point this returns.
// A finger is taken through the same bend (see input.js), so it presses what is drawn under it, on any screen that
// comes up over a bent world. This is the path of `p` in FF below, line for line: change them together.
function warpPt(x, y) {
  if (!PFX.ok) return { x, y };                      // no WebGL: the picture is shown as drawn
  x = fxs.zx + (x - fxs.zx) * (1 - fxs.zm); y = fxs.zy + (y - fxs.zy) * (1 - fxs.zm);
  if (fxs.fov > .002) {
    const cx = W * .5, cy = (H - 14) * .5, fx = (x - cx) / cx, fy = (y - cy) / ((H - 38) * .5);
    const w = clamp(1 - fx * fx, 0, 1) * clamp(1 - fy * fy, 0, 1) * fxs.fov;
    x += (x - cx) * .34 * w; y += (y - cy) * .34 * w;
    x += fxs.turn * w * (cy - y) * .22;
    y += fxs.turn * w * (x - cx) * .11;
  }
  for (let i = 0; i < 4 && i < fxs.lens.length; i++) {
    const l = fxs.lens[i]; if (!(l.r > 0)) continue;
    const dx = x - l.x - fxs.sx, dy = y - l.y - fxs.sy, r = hypot(dx, dy) + 1e-4;
    const z3 = l.s * l.r * l.r * l.r, f = 1 - smooth(clamp((r - l.r * 3) / (l.r * 3), 0, 1)), c = l.c || 0;
    const k = min(z3 / (r * r) * f, r * 2.5) * (1 - c) + z3 * r / (r * r * r + 4.1 * l.r * l.r * l.r) * f * c;
    x -= dx / r * k; y -= dy / r * k;
  }
  for (const s of fxs.sh) if (s.a > 0) {
    const dx = x - s.x, dy = y - s.y, r = hypot(dx, dy) + 1e-4, w = r - s.r, k = s.a * 7 * exp(-w * w / 45);
    x -= dx / r * k; y -= dy / r * k;
  }
  return { x, y };
}

const PFX = (() => {
  let gl = null, ctx2 = null, pB, pF, tS, tG, tA, tB, fA, fB, fbH = 0, fbW = 0;
  const VS = 'attribute vec2 p;varying vec2 v;void main(){v=p*.5+.5;gl_Position=vec4(p,0.,1.);}';
  // separable blur; with X=1 it first extracts saturated-bright pixels and adds the glow layer
  const FB = `precision mediump float;varying vec2 v;uniform sampler2D S,G;uniform vec2 D;uniform float X;
vec3 f(vec2 o){vec2 u=v+o;vec3 c=texture2D(S,u).rgb;
if(X>.5){float m=max(c.r,max(c.g,c.b)),n=min(c.r,min(c.g,c.b));float k=m*(.3+.7*(m-n)/(m+.001));c=c*smoothstep(.6,.95,k)+texture2D(G,u).rgb;}
return c;}
void main(){gl_FragColor=vec4(f(vec2(0.))*.18+(f(D*1.5)+f(-D*1.5))*.17+(f(D*3.5)+f(-D*3.5))*.125+(f(D*5.5)+f(-D*5.5))*.075+(f(D*7.5)+f(-D*7.5))*.04,1.);}`;
  const FF = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 v;uniform sampler2D S,B;uniform vec2 R,O;uniform float HRS;uniform vec4 L[4];uniform float C[4];uniform vec4 Q[6];uniform vec4 F;uniform vec3 M;uniform vec3 TN;uniform vec3 Z;uniform vec2 V;
vec2 sb(vec2 p){p*=HRS;vec2 r=R*HRS;vec2 sc=max(O/r,vec2(1.));vec2 i=floor(p),c=p-i-.5;vec2 rg=.5-.5/sc;vec2 t=(c-clamp(c,-rg,rg))*sc+.5;vec2 u=(i+t)/r;return vec2(u.x,1.-u.y);}
void main(){
vec2 p=vec2(v.x,1.-v.y)*R;
p=Z.xy+(p-Z.xy)*(1.-Z.z);
vec2 fq=vec2(0.);
if(V.x>.002){
float T=12.,Bt=R.y-26.;vec2 c=vec2(R.x*.5,(T+Bt)*.5),hs=vec2(R.x*.5,(Bt-T)*.5);
fq=(p-c)/hs;
float w=clamp(1.-fq.x*fq.x,0.,1.)*clamp(1.-fq.y*fq.y,0.,1.)*V.x;
p+=(p-c)*.34*w;
p.x+=V.y*w*(c.y-p.y)*.22;
p.y+=V.y*w*(p.x-c.x)*.11;
fq*=w;}
float hole=0.,ring=0.;
for(int i=0;i<4;i++){vec4 l=L[i];if(l.z>0.){vec2 d=p-l.xy;float r=length(d)+.0001;
float o=C[i],z=l.w*l.z*l.z*l.z,f=1.-smoothstep(l.z*3.,l.z*6.,r);
p-=d/r*mix(min(z/(r*r)*f,r*2.5),z*r/(r*r*r+4.1*l.z*l.z*l.z)*f,o);
hole=max(hole,(1.-o)*(1.-smoothstep(l.z-.7,l.z+.7,r)));
float e=(r-l.z*1.16)/1.3;ring+=(1.-o)*exp(-e*e);}}
for(int i=0;i<6;i++){vec4 q=Q[i];if(q.w>0.){vec2 d=p-q.xy;float r=length(d)+.0001;float w=r-q.z;p-=d/r*q.w*7.*exp(-w*w/45.);}}
vec2 a=vec2(M.x,0.)+fq*3.;
vec3 c=vec3(texture2D(S,sb(p+a)).r,texture2D(S,sb(p)).g,texture2D(S,sb(p-a)).b);
vec2 ub=vec2(p.x/R.x,1.-p.y/R.y);
vec3 b=texture2D(B,ub).rgb;
c+=b*1.15;
c*=1.-hole;c+=ring*vec3(1.,.72,.4);
c*=TN;
c*=1.-M.y*(.5+.5*cos(p.y*6.2831853));
vec2 cc=v-.5;c*=1.-M.z*dot(cc,cc);
c=mix(c,F.rgb,F.a);
gl_FragColor=vec4(c,1.);}`;

  function prog(fs) {
    const mk = (t, s) => {
      const sh = gl.createShader(t); gl.shaderSource(sh, s); gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh));
      return sh;
    };
    const p = gl.createProgram();
    gl.attachShader(p, mk(gl.VERTEX_SHADER, VS)); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs));
    gl.bindAttribLocation(p, 0, 'p');
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {};
    return { p, u: n => u[n] || (u[n] = gl.getUniformLocation(p, n)) };
  }
  function tex() {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }
  function fbo(t) {
    const f = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    return f;
  }
  function init() {
    try {
      gl = cv.getContext('webgl', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
      if (!gl) throw 0;
      pB = prog(FB); pF = prog(FF);
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      tS = tex(); tG = tex(); tA = tex(); tB = tex();
      fA = fbo(tA); fB = fbo(tB);
      fbH = 0;
    } catch (e) {
      gl = null;
      try { ctx2 = cv.getContext('2d'); } catch (e2) { /* nothing we can do */ }
    }
  }
  init();
  cv.addEventListener('webglcontextlost', e => e.preventDefault());
  cv.addEventListener('webglcontextrestored', init);

  const L = new Float32Array(16), Q = new Float32Array(24), C = new Float32Array(4);
  function present() {
    if (fxs.pin) Object.assign(fxs, JSON.parse(fxs.pin));      // a test holds the bend still (NOID.warp)
    if (!gl) {
      if (!ctx2) return;
      ctx2.imageSmoothingEnabled = false;
      ctx2.globalCompositeOperation = 'source-over';
      ctx2.drawImage(scene, 0, 0, cv.width, cv.height);
      ctx2.globalCompositeOperation = 'lighter';
      ctx2.globalAlpha = .5;
      ctx2.drawImage(glowCv, 0, 0, cv.width, cv.height);
      ctx2.globalAlpha = 1;
      return;
    }
    if (fbH != H || fbW != W) {
      fbH = H; fbW = W;
      for (const t of [tA, tB]) { gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); }
    }
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tS);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, scene);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tG);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, glowCv);
    // bloom: extract + blur X -> A, blur Y -> B
    gl.useProgram(pB.p);
    gl.viewport(0, 0, W, H);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fA);
    gl.uniform1i(pB.u('S'), 0); gl.uniform1i(pB.u('G'), 1);
    gl.uniform2f(pB.u('D'), 1 / W, 0); gl.uniform1f(pB.u('X'), 1);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fB);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, tA);
    gl.uniform1i(pB.u('S'), 2);
    gl.uniform2f(pB.u('D'), 0, 1 / H); gl.uniform1f(pB.u('X'), 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    // composite to screen
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, cv.width, cv.height);
    gl.useProgram(pF.p);
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, tB);
    gl.uniform1i(pF.u('S'), 0); gl.uniform1i(pF.u('B'), 3);
    gl.uniform2f(pF.u('R'), W, H); gl.uniform1f(pF.u('HRS'), HR); gl.uniform2f(pF.u('O'), cv.width, cv.height);
    L.fill(0); Q.fill(0); C.fill(0);
    fxs.lens.slice(0, 4).forEach((l, i) => { L[i * 4] = l.x + fxs.sx; L[i * 4 + 1] = l.y + fxs.sy; L[i * 4 + 2] = l.r; L[i * 4 + 3] = l.s; C[i] = l.c || 0; });
    fxs.sh.forEach((s, i) => { Q[i * 4] = s.x; Q[i * 4 + 1] = s.y; Q[i * 4 + 2] = s.r; Q[i * 4 + 3] = max(0, s.a); });
    gl.uniform4fv(pF.u('L[0]'), L); gl.uniform1fv(pF.u('C[0]'), C); gl.uniform4fv(pF.u('Q[0]'), Q);
    gl.uniform4f(pF.u('F'), fxs.fc[0], fxs.fc[1], fxs.fc[2], min(.85, fxs.fl));
    const pxs = cv.height / H;
    gl.uniform3f(pF.u('M'), fxs.ab, fxs.crt && pxs >= 3 ? .2 : 0, fxs.crt ? .55 : 0);
    gl.uniform3f(pF.u('TN'), fxs.tint[0], fxs.tint[1], fxs.tint[2]);
    gl.uniform3f(pF.u('Z'), fxs.zx, fxs.zy, fxs.zm);
    gl.uniform2f(pF.u('V'), fxs.fov, fxs.turn);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  return { present, resize() { fbH = fbW = 0; }, get ok() { return !!gl; } };
})();
