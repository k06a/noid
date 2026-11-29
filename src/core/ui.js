// ---------- the interface kit: one button, one spacing scale, one touch size ----------
// Every screen is built from these, so a control looks and answers the same wherever it is.
//   spacing    UI.S inside a group, UI.G between controls, UI.GG between groups, UI.M from the edge of the column.
//              Everything sits in one column UI.W wide in the middle of the screen: uiX() is its left edge.
//   touch      a control answers over at least UI.T art pixels each way, however small it is drawn.
//   emphasis   B_MAIN   filled: the one way forward on a screen (start, next, OK)
//              B_PLAIN  outlined: everything else that acts (back, menu, cancel)
//              B_QUIET  dim outline: settings that are always there (language, sound, top ten)
//              B_DANGER pink: what cannot be taken back; never beside the main button, always asks first
//              B_NEWS   yellow, pulsing: something new is waiting (an update)
//   states     off (cannot be used now: grey, still answers so the screen can say why), on (chosen), held (finger down)
//   placement  a screen's actions are a bar at the foot of the column, uiFoot(): the way back at the start side,
//              the way forward at the end side and wider. A list of choices is a stack of cards of one height.
const UI = { H: 17, HS: 13, S: 2, G: 4, GG: 8, M: 4, T: 20, W: 172, BACK: 56 };
const B_PLAIN = 0, B_MAIN = 1, B_QUIET = 2, B_DANGER = 3, B_NEWS = 4;
const uiX = () => round((W - UI.W) / 2);
const uiFoot = () => H - UI.M - UI.H;
// is a finger (or the mouse button) down on this rectangle and not dragging?
function held(x, y, w, h) {
  if (MIR) x = W - x - w;
  for (const r of ptrs.values()) if (r.mv < 9 && r.x >= x && r.x < x + w && r.y >= y && r.y < y + h) return true;
  return false;
}
// the frame every control shares; returns the colour its label should have
function btnFrame(x, y, w, h, kind, o = {}) {
  const dn = !o.off && held(x, y, w, h);
  let bd, fill, ink;
  if (o.off) { bd = K['3']; fill = K['1']; ink = K['4']; }
  else if (kind == B_MAIN) { bd = fill = K[dn ? '7' : 'b']; ink = K['0']; }
  else if (o.on) { bd = K['7']; fill = K['2']; ink = K['7']; }
  else {
    const c = kind == B_DANGER ? 'i' : kind == B_NEWS ? (floor(timeNow * 3) % 2 ? 'o' : 'n') : kind == B_QUIET ? '4' : 'u';
    bd = K[c]; fill = K[dn ? '3' : '1']; ink = kind == B_QUIET ? K.u : kind == B_PLAIN ? K.v : K[c];
    if (dn) ink = K['7'];
  }
  panel(x, y, w, h, bd, fill);
  if (!o.off && (kind == B_MAIN || kind == B_NEWS)) glowRect(x, y, w, h, bd, kind == B_MAIN ? .22 : .12 + .1 * (floor(timeNow * 3) % 2));
  return ink;
}
// the button. Returns true when tapped (or when its hotkey fired). o: { hot, off, on, h, pad }
function btn(x, y, w, label, kind = B_PLAIN, o = {}) {
  x = round(x); y = round(y); w = round(w);
  const h = o.h || UI.H, py = o.pad === undefined ? max(0, ceil((UI.T - h) / 2)) : o.pad, px = max(0, ceil((UI.T - w) / 2));
  const hit = tapped(x - px, y - py, w + 2 * px, h + 2 * py) || !!o.hot;
  const ink = btnFrame(x, y, w, h, kind, o);
  fit(w - 6); text(label, x + w / 2, y + (h - 7) / 2, ink, 1);
  if (hit) sfx(o.off ? 'bad' : 'click', o.off ? 1.3 : 1, o.off ? .5 : 1);
  return hit;
}
// the foot of a screen: a way back (or null) at the start side, the way forward (or null) taking the rest.
// Returns 'back', 'go' or ''. back / go: [label, hotkey, kind?]
function footBar(back, go, y = uiFoot()) {
  const x = uiX(), bw = back && go ? UI.BACK : UI.W;
  let r = '';
  if (back && btn(x, y, bw, back[0], back[2] || B_PLAIN, { hot: back[1] })) r = 'back';
  if (go && !r && btn(back ? x + bw + UI.G : x, y, back ? UI.W - bw - UI.G : UI.W, go[0], go[2] === undefined ? B_MAIN : go[2], { hot: go[1], off: go[3] })) r = 'go';
  return r;
}
// the old call, still used by screens that have not moved to the kit: the colour picks the emphasis
function button(x, y, w, h, label, col = K.b, hot = false) {
  return btn(x, y, w, label, col == K.i ? B_DANGER : col == K.n || col == K.o ? B_NEWS : col == K.b ? B_MAIN : B_PLAIN, { hot, h, off: col == K['4'] });
}
