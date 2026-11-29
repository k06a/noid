// ---------- input: swipe to move, fire buttons, mouse, keyboard ----------
// Touch:  drag anywhere = move the ship, in both directions (relative, the finger never has to cover it).
//         Fire is always automatic; the cells of the math-gun cross fire their operation at once.
// Mouse:  ship follows the cursor.   Keys: arrows/WASD, 1-6 (math guns), P, M. A press on the cross that travels drags it.
const SENS = 1.3;
const inp = {
  dx: 0, dy: 0,   // relative movement accumulated this frame (logical px)
  mx: null, my: null, // absolute target (mouse), or null
  kx: 0, ky: 0,   // keyboard axes
  sy: 0,          // vertical scroll this frame for list screens: drag with a finger or the mouse, or the wheel
  sx: 0,          // the same sideways (drag only)
  down: null,     // {x,y,id} a press that began this frame; ptrs.get(id) follows it while it is held
  fire: false,    // fire held
  tap: null,      // {x,y} quick tap / click released this frame
  act: false,     // "do the obvious thing" (launch ball)
  pause: false, enter: false, num: 0, any: false, blur: false, autoT: 0,
  typing: false, chars: '',   // name entry: keys go to inp.chars instead of hotkeys ('\b' = backspace)
  touch: false, keys: {},
};
const autoFire = true;   // ordinary fire is always automatic; there is no switch for it
const ptrs = new Map();
let fireBtns = [];   // [{x,y,r}] set by the HUD while playing
let mathBtns = [];   // [{x,y,w,h,i}] the math-gun buttons: a press fires that gun at once

function toLogical(e) {
  const r = cv.getBoundingClientRect();
  return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H };
}
function onFireBtn(p) {
  for (const b of fireBtns) { const dx = p.x - b.x, dy = p.y - b.y; if (dx * dx + dy * dy < b.r * b.r) return true; }
  return false;
}
addEventListener('pointerdown', e => {
  audioUnlock();
  const p = toLogical(e), m = e.pointerType == 'mouse';
  if (!m) inp.touch = true; else { inp.mx = p.x; inp.my = p.y; }
  const mb = mathBtns.find(b => p.x >= b.x && p.x < b.x + b.w && p.y >= b.y && p.y < b.y + b.h);
  if (mb) mathPress(mb.i);
  const btn = !mb && onFireBtn(p);
  ptrs.set(e.pointerId, { x: p.x, y: p.y, x0: p.x, y0: p.y, t: performance.now(), mv: 0, m, btn, mb: !!mb, fire: mb ? false : m ? e.button == 0 : btn });
  inp.any = true; inp.down = { x: p.x, y: p.y, id: e.pointerId };
  if (e.cancelable) e.preventDefault();
}, { passive: false });
addEventListener('pointermove', e => {
  const p = toLogical(e), r = ptrs.get(e.pointerId);
  if (e.pointerType == 'mouse') { inp.mx = p.x; inp.my = p.y; if (r) { inp.sy += p.y - r.y; inp.sx += p.x - r.x; if (r.mb) crossDrag(r, p); r.mv += abs(p.x - r.x) + abs(p.y - r.y); r.x = p.x; r.y = p.y; } return; }
  if (!r) return;
  if (r.mb) { crossDrag(r, p); r.mv += abs(p.x - r.x) + abs(p.y - r.y); r.x = p.x; r.y = p.y; return; }      // a finger on the cross never steers
  inp.dx += (p.x - r.x) * SENS; inp.dy += (p.y - r.y) * SENS; inp.sy += p.y - r.y; inp.sx += p.x - r.x;
  inp.mx = null;
  r.mv += abs(p.x - r.x) + abs(p.y - r.y);
  r.x = p.x; r.y = p.y;
}, { passive: false });
// a press on the math-gun cross that travels turns into dragging the cross itself
function crossDrag(r, p) {
  if (!r.drag && hypot(p.x - r.x0, p.y - r.y0) > MATH_GRAB) r.drag = true;
  if (r.drag) mathDrag(p.x - r.x, p.y - r.y);
}
function pointerUp(e) {
  audioUnlock();
  const r = ptrs.get(e.pointerId);
  if (!r) return;
  if (r.drag) mathDrop();
  ptrs.delete(e.pointerId);
  if (performance.now() - r.t < 400 && r.mv < 9) {
    const p = toLogical(e);
    inp.tap = { x: p.x, y: p.y };
    if (!r.mb) inp.act = true;
  }
}
addEventListener('pointerup', pointerUp);
addEventListener('wheel', e => { inp.sy -= e.deltaY / SCALE; }, { passive: true });
addEventListener('pointercancel', e => ptrs.delete(e.pointerId));
addEventListener('touchend', audioUnlock);

addEventListener('keydown', e => {
  const c = e.code;
  if (c == 'Space' || c.startsWith('Arrow') || c == 'Tab') e.preventDefault();
  if (inp.typing) {
    if (e.key.length == 1) inp.chars += e.key; else if (c == 'Backspace') inp.chars += '\b'; else if (c == 'Enter') inp.enter = true; else if (c == 'Escape') inp.pause = true;
    e.preventDefault();
    return;
  }
  if (e.repeat) return;
  audioUnlock();
  inp.keys[c] = 1; inp.any = true;
  if (c == 'Escape' || c == 'KeyP') inp.pause = true;
  if (c == 'Enter' || c == 'Space') inp.enter = true;
  if (c == 'KeyM') setMute(!muted);
  if (/^(Digit|Numpad)[1-6]$/.test(c)) inp.num = +c.slice(-1);
});
addEventListener('keyup', e => { inp.keys[e.code] = 0; });
addEventListener('blur', () => { inp.keys = {}; ptrs.clear(); inp.blur = true; });
document.addEventListener('visibilitychange', () => { if (document.hidden) { inp.blur = true; ptrs.clear(); } });

function inputPoll() {
  const k = inp.keys;
  inp.kx = (k.ArrowRight || k.KeyD ? 1 : 0) - (k.ArrowLeft || k.KeyA ? 1 : 0);
  inp.ky = (k.ArrowDown || k.KeyS ? 1 : 0) - (k.ArrowUp || k.KeyW ? 1 : 0);
  let f = !!(k.Space || k.KeyZ || k.KeyX);
  for (const r of ptrs.values()) if (r.fire) f = true;
  inp.fire = f;
  if (inp.kx || inp.ky) inp.mx = null;
}
function inputEnd() {
  inp.dx = inp.dy = inp.sy = inp.sx = 0; inp.tap = inp.down = null; inp.act = false; inp.pause = false; inp.enter = false; inp.num = 0; inp.any = false; inp.blur = false; inp.chars = '';
}
// immediate-mode hit test for UI: was this rectangle tapped this frame?
// (m: the rectangle is given in mirrored coordinates, as everything is between mirOn() and mirOff())
function tapped(x, y, w, h, m = MIR) {
  const t = inp.tap;
  if (m) x = W - x - w;
  if (t && t.x >= x && t.x < x + w && t.y >= y && t.y < y + h) { inp.tap = null; inp.act = false; return true; }
  return false;
}
