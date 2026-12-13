// GEMM: the original Tilewall. Left: a tiled matrix multiply that keeps computing.
// Right: an analog clock drawn in the same tiles + weather. Top-left agenda, bottom tasks.
'use strict';
// ================= LEFT: the matrix multiply =================
const P = 36;
const MA = { x: 90, y: 360, nc: 6, nr: 14 }, MB = { x: 366, y: 100, nc: 18, nr: 6 }, MC = { x: 366, y: 360, nc: 18, nr: 14 };
const grid = m => { const xy = []; for (let i = 0; i < m.nc; i++) for (let j = 0; j < m.nr; j++) xy.push([m.x + i * P, m.y + j * P]); return xy; };
const wbase = r => 0.06 + 0.04 * r();
const A = new Tiles(grid(MA), P, 7, { base: wbase }), B = new Tiles(grid(MB), P, 8, { base: wbase }), C = new Tiles(grid(MC), P, 9, { base: wbase });
const ai = (i, j) => i * MA.nr + j, bi = (i, j) => i * MB.nr + j, ci = (i, j) => i * MC.nr + j;
const doneLevel = i => 0.11 + 0.055 * ((i * 2654435761 >>> 0) % 1000) / 1000;
const mm = { hc: 7, hr: 5, k: 3, packets: [], timer: null };

function mmStatic() {              // exactly the still wallpaper
  for (const g of [A, B, C]) g.v.forEach((_, i) => g.set(i, 0));
  const r = rng(11);
  for (let i = 0; i < MC.nc; i++) for (let j = 0; j < MC.nr; j++)
    if ((Math.floor(i / 4) + Math.floor(j / 4)) % 2 === 0 && r() < 0.5) C.set(ci(i, j), C.lvl(ci(i, j), 0.14));
  mm.hc = 7; mm.hr = 5; mm.k = 3;
  mmHighlight(null);
}
function mmHighlight(t) {           // A row hr, B column hc, current k tile hot
  const { hc, hr, k } = mm;
  for (let i = 0; i < MA.nc; i++) {
    const L = i === k ? 0.85 : 0.32, idx = ai(i, hr);
    t === null ? A.set(idx, A.lvl(idx, L)) : A.place(t, idx, [[0, 0.22, A.lvl(idx, L)]]);
  }
  for (let j = 0; j < MB.nr; j++) {
    const L = j === k ? 0.85 : 0.32, idx = bi(hc, j);
    t === null ? B.set(idx, B.lvl(idx, L)) : B.place(t, idx, [[0, 0.22, B.lvl(idx, L)]]);
  }
  const idx = ci(hc, hr), L = mm.live ? 0.3 + 0.7 * (k + 1) / 6 : 1.0;
  t === null ? C.set(idx, C.lvl(idx, L)) : C.place(t, idx, [[0.3, 0.2, C.lvl(idx, L)]]);
}
function mmLiveStart() {           // same picture, but rows above (7,5) are already computed
  for (const g of [A, B, C]) g.v.forEach((_, i) => g.set(i, 0));
  mm.live = true; mm.hc = 7; mm.hr = 5; mm.k = 3;
  for (let j = 0; j < MC.nr; j++) for (let i = 0; i < MC.nc; i++)
    if (j < mm.hr || (j === mm.hr && i < mm.hc)) C.set(ci(i, j), C.lvl(ci(i, j), doneLevel(ci(i, j))));
  mmHighlight(null);
}
function mmStep() {
  const t = tsec();
  if (mm.k < 5) {
    mm.k++;
    mmHighlight(t);
    mm.packets.push(t);
  } else {
    const { hc, hr } = mm, idx = ci(hc, hr);
    C.place(t, idx, [[0, 0.12, 1], [0.25, 0.6, C.lvl(idx, doneLevel(idx))]]);
    for (let i = 0; i < MA.nc; i++) A.place(t, ai(i, hr), [[0.1, 0.5, 0]]);
    for (let j = 0; j < MB.nr; j++) B.place(t, bi(hc, j), [[0.1, 0.5, 0]]);
    let nc = hc + 1, nr = hr;
    if (nc >= MC.nc) { nc = 0; nr++; }
    if (nr >= MC.nr) {             // whole C done: wipe it diagonally and start over
      nc = 0; nr = 0;
      for (let i = 0; i < MC.nc; i++) for (let j = 0; j < MC.nr; j++)
        C.place(t, ci(i, j), [[0.6 + (i + j) * 0.04, 0.12, C.lvl(ci(i, j), 0.5)], [0, 0.5, 0]]);
    }
    mm.hc = nc; mm.hr = nr; mm.k = 0;
    const t2 = t + (nr === 0 && nc === 0 ? 2.2 : 0.35);
    for (let i = 0; i < MA.nc; i++) A.place(t, ai(i, nr), [[t2 - t + i * 0.04, 0.2, A.lvl(ai(i, nr), i === 0 ? 0.85 : 0.32)]]);
    for (let j = 0; j < MB.nr; j++) B.place(t, bi(nc, j), [[t2 - t + j * 0.04, 0.2, B.lvl(bi(nc, j), j === 0 ? 0.85 : 0.32)]]);
    C.place(t, ci(nc, nr), [[t2 - t + 0.3, 0.2, C.lvl(ci(nc, nr), 0.3 + 0.7 / 6)]]);
  }
  busyUntil = Math.max(busyUntil, t + 0.7);
  kick();
}
function mmSetup() {
  clearInterval(mm.timer); mm.timer = null; mm.packets = [];
  if (S.matrixLive) {
    mmLiveStart();
    mm.timer = setInterval(() => { if (!document.hidden) mmStep(); }, S.motion === 1 ? 2400 : 1200);
  } else { mm.live = false; mmStatic(); }
}

function drawMatmulDynamic(c, t) {
  const { hc, hr, k } = mm;
  const rowY = MA.y + hr * P + P / 2, colX = MB.x + hc * P + P / 2;
  const tx = MC.x + hc * P, ty = MC.y + hr * P;
  c.strokeStyle = css(mix(G, 0.4)); c.lineWidth = 1;
  c.beginPath();
  c.moveTo(MA.x + MA.nc * P, rowY + 0.5); c.lineTo(tx, rowY + 0.5);
  c.moveTo(colX + 0.5, MB.y + MB.nr * P); c.lineTo(colX + 0.5, ty);
  c.stroke();
  // data packets: A[k] and B[k] travelling into the output tile
  mm.packets = mm.packets.filter(tp => t < tp + 0.5);
  for (const tp of mm.packets) {
    const u = Math.min(1, Math.max(0, (t - tp) / 0.45)), e = 1 - (1 - u) ** 3;
    const ax0 = MA.x + k * P + P / 2, ax1 = tx + P / 2, by0 = MB.y + k * P + P / 2, by1 = ty + P / 2;
    for (const [x, y] of [[ax0 + (ax1 - ax0) * e, rowY], [colX, by0 + (by1 - by0) * e]]) {
      c.fillStyle = css(mix(G, 1 - 0.5 * u)); c.fillRect(x - 3, y - 3, 6, 6);
      packetGlow.push([x, y, 1 - u]);
    }
  }
  // threadblock annotation
  const s = `blockIdx (${hc},${hr}) · smem tile 32x32 · k-tile ${k + 1}/6`;
  c.font = font(11, 400); c.fillStyle = css(ANNOT);
  if (hc <= 9) { c.textAlign = 'left'; c.fillText(s, tx + P + 10, ty + 19); }
  else { c.textAlign = 'right'; c.fillText(s, tx - 10, ty + 19); }
  c.textAlign = 'left';
}
let packetGlow = [];

function drawWallpaperText(c) {
  c.textAlign = 'left';
  c.font = font(14, 500); c.fillStyle = css(mix(TEXT, 0.6));
  c.fillText('B  [K x N]', MB.x, 88); c.fillText('A  [M x K]', MA.x, 348); c.fillText('C  [M x N]', MC.x, 348);
  c.fillStyle = css(G); c.fillRect(56, 910.5, 46, 3);
  const maxW = TKX - 90;
  c.fillStyle = css(TEXT); c.fillText(fitText(c, S.tagline, 22, 500, maxW), 56, 952);
  c.fillStyle = css(mix(G, 0.85)); c.fillText(fitText(c, S.subline, 16, 400, maxW), 56, 982);
  if (S.subline === DEFAULT_SUB) {
    c.font = font(16, 400);
    const offs = ['registers', 'shared', 'L2', 'HBM'].map(wd => c.measureText(S.subline.slice(0, S.subline.indexOf(wd))).width);
    c.font = font(11, 300); c.fillStyle = css(mix(TEXT, 0.35));
    ['~1', '~30', '~200', '~500 cycles'].forEach((s, i) => c.fillText(s, 56 + offs[i], 1003));
  }
}

// ================= RIGHT: the tile clock =================
const X0 = 1050, X1 = 1878, HH = 18, TT = 12, OXL = 366, OYL = 360;
const TOP = 88, BOT = 864, FOOT = 952, TIME_PX = 88, SW_PX = 26, GLIDE = 0.32, PULSE_LAP = 0.9;
const snap = (v, o, s) => o + Math.round((v - o) / s) * s;
const CXc = X0 + Math.floor((X1 - X0) / P) * P / 2;
const CYc = snap((MB.y + BOT) / 2, OYL, HH);
const R = 17 * HH, R2 = R + 2 * HH, R3 = R2 + 2 * HH, RX = X1 - 6 * P;
const K = {};                           // measured text metrics + the clock's tile groups
let ring, face, hours, rain, air, sun, faceAt, faceOrigin, ringAng;
const ringMark = Array.from({ length: 60 }, (_, k) => k % 15 === 0 ? 0.22 : k % 5 === 0 ? 0.13 : 0);

function buildClock() {
  const [adv, cap] = measure('0', TIME_PX, 300), [swAdv, swCap] = measure('0', SW_PX, 300);
  const sw = measure(':00', FL, 400)[0];
  const halfH = (cap + 22 + swCap + 22) / 2;
  Object.assign(K, { adv, cap, swAdv });
  K.timeBase = Math.round(CYc - halfH + cap);
  K.swBase = Math.round(K.timeBase + 22 + swCap);
  K.subBase = K.swBase + 22;
  const halfW = Math.max(5 * adv / 2 + 8 + sw, 26 * FA * 0.62 / 2);
  K.r0 = Math.ceil((Math.hypot(halfW, halfH) + HH / 2) / HH) * HH;
  const n = Math.floor(R / TT) + 2;
  const gx0 = snap(CXc - n * TT, OXL, TT), gy0 = snap(CYc - n * TT, OYL, TT);
  const fxy = [];
  for (let r = 0; r < 2 * n; r++) for (let c = 0; c < 2 * n; c++) {
    const px = gx0 + c * TT + TT / 2, py = gy0 + r * TT + TT / 2, d = Math.hypot(px - CXc, py - CYc);
    if (d >= K.r0 - TT / 2 && d <= R - 1.5 * HH) fxy.push([px - TT / 2, py - TT / 2]);
  }
  ringAng = Array.from({ length: 60 }, (_, k) => k * TAU / 60);
  ring = new Tiles(ringAng.map(a => [snap(CXc + R * Math.sin(a) - TT / 2, OXL, TT), snap(CYc - R * Math.cos(a) - TT / 2, OYL, TT)]), TT, 21);
  face = new Tiles(fxy, TT, 22, { ghost: true });
  faceAt = new Map(fxy.map((p, i) => [p[0] + ',' + p[1], i]));
  faceOrigin = [gx0, gy0];
  const hx = [], rx = [];
  for (let k = 0; k < 12; k++) {
    const a = k * TAU / 12;
    hx.push([snap(CXc + R2 * Math.sin(a) - HH, OXL, HH), snap(CYc - R2 * Math.cos(a) - HH, OYL, HH)]);
    rx.push([snap(CXc + R3 * Math.sin(a) - TT / 2, OXL, TT), snap(CYc - R3 * Math.cos(a) - TT / 2, OYL, TT)]);
  }
  hours = new Tiles(hx, P, 24, { glow: false });
  rain = new Tiles(rx, TT, 25, { glow: false });
  air = new Tiles(Array.from({ length: 20 }, (_, i) => [X0 + i * TT, BOT - TT]), TT, 26, { glow: false });
  sun = new Tiles(Array.from({ length: 18 }, (_, i) => [RX + i * TT, BOT - TT]), TT, 27);
  clk.hhmm = null; clk.sec = null; clk.hands = new Map(); clk.head = clk.headTo = null;
}
const groups = () => [A, B, C, face, ring, hours, rain, air, sun];
const clk = { hhmm: null, sec: null, hands: new Map(), tips: [], head: null, headTo: null, pulses: [], night: false, minmax: null };
let busyUntil = 0;

function headAngle(t) {
  if (!clk.head) return null;
  const [a0, a1, t0] = clk.head, u = Math.min(1, Math.max(0, (t - t0) / GLIDE));
  return a0 + (a1 - a0) * (1 - (1 - u) ** 3);
}
function ringValue(i, t, head) {
  const phi = ringAng[i], w = TAU / 60;
  let v = ringMark[i];
  if (head !== null) {
    const d = ((head - phi) % TAU + TAU) % TAU;
    if (d > TAU - w) v = Math.max(v, 1 - (TAU - d) / w);
    else if (d < w) v = Math.max(v, 1 - 0.4 * d / w);
    else if (d < TAU * 0.22) v = Math.max(v, 0.62 * Math.exp(-(d - w) / (TAU * 0.035)));
  }
  for (const [tp, a0, amp] of clk.pulses) {
    const dd = Math.abs((((phi - a0 + Math.PI) % TAU) + TAU) % TAU - Math.PI);
    const x = (t - tp - dd / Math.PI * PULSE_LAP) / 0.13;
    if (x > -3 && x < 3) v = Math.max(v, amp * Math.exp(-x * x));
  }
  return v;
}
const animating = t => t < busyUntil || groups().some(g => g.anims.size) || mm.packets.length > 0;
function stepAll(t) {
  for (const g of groups()) if (g.anims.size) g.step(t);
  clk.pulses = clk.pulses.filter(p => t < p[0] + PULSE_LAP + 0.4);
  const head = headAngle(t);
  for (let i = 0; i < 60; i++) ring.v[i] = ringValue(i, t, head);
}

function rayCells(angle, r0, r1) {
  const [gx0, gy0] = faceOrigin, out = [];
  for (let r = r0; r <= r1; r += 2) {
    const px = CXc + r * Math.sin(angle), py = CYc - r * Math.cos(angle);
    const key = (gx0 + Math.floor((px - gx0) / TT) * TT) + ',' + (gy0 + Math.floor((py - gy0) / TT) * TT);
    const i = faceAt.get(key);
    if (i !== undefined && out[out.length - 1] !== i) out.push(i);
  }
  return out;
}
function setHands(d, t, animate) {
  const am = d.getMinutes() * TAU / 60, ah = ((d.getHours() % 12) + d.getMinutes() / 60) * TAU / 12;
  const r0 = K.r0, lm = R - 1.5 * HH, lh = r0 + 0.55 * (lm - r0);
  const nw = new Map(), order = new Map();
  const hc = rayCells(ah, r0, lh), mc = rayCells(am, r0, lm);
  hc.forEach((i, k) => { nw.set(i, Math.max(nw.get(i) || 0, k === hc.length - 1 ? 0.8 : 0.5)); order.set(i, k); });
  mc.forEach((i, k) => { nw.set(i, Math.max(nw.get(i) || 0, k === mc.length - 1 ? 1.0 : 0.32)); order.set(i, k); });
  for (const i of new Set([...nw.keys(), ...clk.hands.keys()])) {
    const target = nw.get(i) || 0;
    if (!animate) face.set(i, target);
    else if (nw.has(i) && (!clk.hands.has(i) || target > face.v[i] + 1e-3)) face.place(t, i, [[(order.get(i) || 0) * 0.016, 0.12, target]]);
    else if (target < face.v[i] - 1e-3) face.place(t, i, [[0, 0.4, target]]);
  }
  clk.hands = nw;
  clk.tips = [[ah, lh], [am, lm]];
}

function clockTick(d, t) {
  const animate = S.motion !== 2;
  const hhmm = d.getHours() * 100 + d.getMinutes(), first = clk.hhmm === null;
  if (hhmm !== clk.hhmm) {
    clk.hhmm = hhmm;
    setHands(d, t, animate && !first);
    if (animate && !first) {
      clk.pulses.push([t, d.getMinutes() * TAU / 60, d.getMinutes() === 0 ? 0.62 : 0.34]);
      busyUntil = Math.max(busyUntil, t + PULSE_LAP + 0.4);
    }
    setWeatherTiles(d, t, animate && !first && d.getMinutes() === 0);
  }
  if (d.getSeconds() !== clk.sec) {
    clk.sec = d.getSeconds();
    const to = clk.sec * TAU / 60;
    if (S.snap) { clk.head = null; clk.headTo = null; }
    else if (clk.headTo === null || S.motion !== 0) { clk.head = [to, to, t - GLIDE]; clk.headTo = to; }
    else {
      const aTo = clk.headTo + (((to - clk.headTo) % TAU) + TAU) % TAU;
      clk.head = [headAngle(t), aTo, t]; clk.headTo = aTo;
      busyUntil = Math.max(busyUntil, t + GLIDE);
    }
  }
  const nd = S.nightDim && d.getHours() >= 1 && d.getHours() < 6;
  clk.night = nd;
}

function setWeatherTiles(d, t, sweep) {
  if (!hours) return;
  const v = wview(), tv = Array(12).fill(0), rv = Array(12).fill(0);
  hours.outline = new Set(); clk.minmax = null;
  if (v && v.temps.length) {
    const ts = v.temps.filter(x => x !== null), lo = Math.min(...ts), hi = Math.max(...ts);
    v.hours.forEach((hr, off) => {
      const k = hr.getUTCHours() % 12, x = v.temps[off], p = v.rain[off];
      if (x !== null) tv[k] = 0.05 + 0.4 * (hi > lo ? (x - lo) / (hi - lo) : 0.5);
      rv[k] = 0.04 + 0.6 * (p || 0) / 100;
      if (off === 0) hours.outline = new Set([k]);
    });
    clk.minmax = [lo, hi];
  }
  const aq = (WX && WX.air) || {}, av = Array(20).fill(0);
  if (S.showWeather && aq.us_aqi != null) for (let i = 0; i < Math.min(20, Math.ceil(aq.us_aqi / 25)); i++) av[i] = 0.18 + 0.5 * i / 19;
  const sv = Array(18).fill(0), ph = v ? sunPhase(v) : null;
  if (ph) { const k = Math.min(17, Math.floor(ph.frac * 18)); for (let i = 0; i < k; i++) sv[i] = ph.day ? 0.12 : 0.04; sv[k] = ph.day ? 1 : 0.45; }
  for (const [g, vals] of [[hours, tv], [rain, rv], [air, av], [sun, sv]])
    vals.forEach((x, i) => {
      if (sweep && g === hours) { g.place(t, i, [[i * 0.06, 0.1, 0.95], [0, 0.5, x]]); busyUntil = Math.max(busyUntil, t + 1.5); }
      else g.set(i, x);
    });
}

const AGX = 90, AGR = 340, AGB = 324;

function drawAgenda(c, d, glows) {
  if (!AG && !agStatus) return;
  const now = nowMs(), evs = upcoming();
  const t0 = +new Date(d.getFullYear(), d.getMonth(), d.getDate()), dayOf = ms => Math.floor((ms - t0) / 864e5);
  c.fillStyle = css(G); c.fillRect(AGX - 11, TOP - 10, 3, 10);
  txt(c, 'AGENDA', AGX, TOP, FL, 500, LABEL);
  const left = evs.filter(e => dayOf(Math.max(e.s, now)) === 0).length;
  txt(c, agStatus || (left ? `today · ${left} left` : evs.length ? 'today · free' : 'nothing ahead'), AGR, TOP, FA, 400, ANNOT, 'right');
  let y = TOP + 34, day = 0;
  const nextUp = evs.find(e => e.s > now);
  for (const e of evs) {
    const dd = Math.max(0, dayOf(Math.max(e.s, now)));
    if (dd > 6) break;
    if (dd !== day) {
      if (y + 30 > AGB) break;
      y += 4;
      const dt = new Date(t0 + dd * 864e5 + 3 * 36e5);
      txt(c, dd === 1 ? 'tomorrow' : `${dt.toLocaleDateString('en-US', { weekday: 'short' }).toLowerCase()} ${dt.getDate()}`, AGX, y, FA, 500, LABEL);
      y += 22; day = dd;
    }
    if (y > AGB) break;
    const on = e.s <= now && now < e.e;
    adhocTile(c, AGX, y - 10, TT, on ? 1 : e === nextUp ? 0.42 : 0.1, glows);
    txt(c, e.ad ? 'all day' : on ? 'now' : shortTime(e.s), AGX + 20, y, FA, on ? 500 : 400, on ? G : ANNOT);
    txt(c, fitText(c, e.t, 12, 400, AGR - AGX - 74), AGX + 74, y, 12, 400, on ? TEXT : mix(TEXT, 0.72));
    if (on && !e.ad) {                                 // how much of it is done
      const u = (now - e.s) / (e.e - e.s), w = AGR - AGX - 74;
      c.fillStyle = css(mix(G, 0.25)); c.fillRect(AGX + 74, y + 5, w, 2);
      c.fillStyle = css(G); c.fillRect(AGX + 74, y + 5, w * u, 2);
    }
    y += 22;
  }
}
const TKX = 640, TKR = 1010, TKY = 920;
function drawTasks(c, glows) {
  if (!TK && !tkStatus) return;
  const list = TK || [];
  c.fillStyle = css(G); c.fillRect(TKX - 11, TKY - 10, 3, 10);
  txt(c, 'TASKS', TKX, TKY, FL, 500, LABEL);
  txt(c, tkStatus || (list.length ? `${list.length} open` : 'all done'), TKR, TKY, FA, 400, ANNOT, 'right');
  const n = list.length > 4 ? 3 : 4;
  list.slice(0, n).forEach((k, i) => {
    const y = TKY + 28 + i * 22;
    adhocTile(c, TKX, y - 10, TT, k.over ? 0.75 : k.p === 4 ? 0.42 : 0.1, glows);
    txt(c, fitText(c, k.t, 12, 400, TKR - TKX - 20), TKX + 20, y, 12, 400, k.over ? TEXT : mix(TEXT, 0.72));
  });
  if (list.length > 4) txt(c, `+${list.length - 3} more`, TKX + 20, TKY + 28 + 3 * 22, FA, 400, ANNOT);
}

// ---------------- texts ----------------
function clockTexts(d) {
  const tx = [], put = (s, x, base, size = FA, w = 400, color = ANNOT, align = 'left') => tx.push([s, x, base, size, w, color, align]);
  const h24 = S.clock24, hs = h24 ? pad(d.getHours()) : String(d.getHours() % 12 || 12);
  const start = CXc - (hs.length + 3) * K.adv / 2;
  put(hs, start, K.timeBase, TIME_PX, 300, TEXT);
  put(':', start + hs.length * K.adv, K.timeBase, TIME_PX, 300, d.getSeconds() % 2 === 0 ? G : mix(G, 0.62));
  put(pad(d.getMinutes()), start + (hs.length + 1) * K.adv, K.timeBase, TIME_PX, 300, TEXT);
  const sx = start + (hs.length + 3) * K.adv + 8;
  if (!h24) put(d.getHours() < 12 ? 'am' : 'pm', sx, K.timeBase - K.cap + 11, FL, 500, G);
  if (!S.snap) put(`:${pad(d.getSeconds())}`, sx, K.timeBase, FL, 400, LABEL);
  // stopwatch
  HIT = [];
  if (S.snap) {
  } else if (SW.state === 'reset') {
    const s = 'stopwatch · click to start';
    put(s, CXc, K.swBase, FA, 400, ANNOT, 'center');
    const w = measure(s, FA, 400)[0]; HIT.push(['toggle', CXc - w / 2 - 6, K.swBase - 14, w + 12, 20]);
  } else {
    const run = swRunning(), e = swElapsed(), ds = swFmt(e, true), laps = SW.laps || [];
    const dw = measure(ds, SW_PX, 300)[0];
    put(ds, CXc, K.swBase, SW_PX, 300, run ? TEXT : LABEL, 'center');
    const lab = laps.length ? `lap ${laps.length} · ${swFmt(laps[laps.length - 1] - (laps.length > 1 ? laps[laps.length - 2] : 0), true)}` : run ? 'running' : 'paused';
    put(lab, CXc + dw / 2 + 10, K.swBase, FA, 400, run ? G : ANNOT);
    const ctl = run ? 'lap' : 'reset', cw = measure(ctl, FA, 400)[0];
    put(ctl, CXc - dw / 2 - 12, K.swBase, FA, 500, mix(G, 0.75), 'right');
    HIT.push(['toggle', CXc - dw / 2 - 4, K.swBase - 24, dw + 8, 30], [ctl, CXc - dw / 2 - 18 - cw, K.swBase - 16, cw + 12, 22]);
  }
  put(insight(d), CXc, K.subBase, FA, 400, ANNOT, 'center');
  // top-left: date
  put('T  [12h x 60m]', X0, TOP, FL, 500, LABEL);
  const day = d.toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase();
  put(day, X0, TOP + 38, 26, 500, TEXT);
  put(`${d.getDate()} ${d.toLocaleDateString('en-US', { month: 'short' }).toLowerCase()} ${d.getFullYear()}`, X0 + measure(day, 26, 500)[0] + 10, TOP + 38, FL, 400, LABEL);
  const y0 = new Date(d.getFullYear(), 0, 1), doy = Math.floor((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - y0) / 864e5) + 1;
  const ylen = new Date(d.getFullYear(), 1, 29).getMonth() === 1 ? 366 : 365;
  const th = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())); th.setUTCDate(th.getUTCDate() + 4 - (th.getUTCDay() || 7));
  const week = Math.ceil(((th - Date.UTC(th.getUTCFullYear(), 0, 1)) / 864e5 + 1) / 7);
  put(`day ${doy}/${ylen} · week ${week}`, X0, TOP + 62);
  const off = -d.getTimezoneOffset(), oz = `${off < 0 ? '-' : '+'}${pad(Math.floor(Math.abs(off) / 60))}:${pad(Math.abs(off) % 60)}`;
  let tzn = ''; try { tzn = new Intl.DateTimeFormat('en-IN', { timeZoneName: 'short' }).formatToParts(d).find(p => p.type === 'timeZoneName').value; } catch (e) {}
  put(`${/^(GMT|UTC)/.test(tzn) ? 'utc' : tzn} ${oz} · ${h24 ? '24h' : '12h'}`, X0, TOP + 62 + HH);
  // hand connectors
  clk.lines = clk.tips.map(([a, r]) => [CXc + K.r0 * Math.sin(a), CYc - K.r0 * Math.cos(a), CXc + r * Math.sin(a), CYc - r * Math.cos(a)]);
  if (!S.showWeather) return tx;
  // top-right: weather
  put('WEATHER', RX, TOP, FL, 500, LABEL);
  const w = WX;
  if (!w || !w.current) { put(wxStatus || 'waiting', X1, TOP, FA, 400, ANNOT, 'right'); return tx; }
  const f = new Date(w.fetched_at), fetched = `${pad(f.getHours())}:${pad(f.getMinutes())}`;
  put(w.offline ? `offline · ${fetched}` : `${(w.loc && w.loc.name) || ''} · ${fetched}`, X1, TOP, FA, 400, ANNOT, 'right');
  const cur = w.current, deg = S.units ? '°f' : '°';
  const cond = (WMO[cur.weather_code] || '—') + (cur.is_day === 0 ? ' · night' : '');
  put(cond, X1, TOP + 38, FL, 400, LABEL, 'right');
  put(`${Math.round(cur.temperature_2m)}°`, X1 - measure(cond, FL, 400)[0] - 10, TOP + 38, 26, 500, TEXT, 'right');
  put(`feels ${Math.round(cur.apparent_temperature)}${deg} · humidity ${cur.relative_humidity_2m}%`, X1, TOP + 62, FA, 400, ANNOT, 'right');
  const dirs = 'n ne e se s sw w nw'.split(' ');
  put(`wind ${Math.round(cur.wind_speed_10m)} km/h ${dirs[Math.round(cur.wind_direction_10m / 45) % 8]}`, X1, TOP + 62 + HH, FA, 400, ANNOT, 'right');
  const mmx = clk.minmax;
  put(`dial · next 12h${mmx && mmx[0] !== mmx[1] ? ` · ${Math.round(mmx[0])}° → ${Math.round(mmx[1])}°` : ''}`, X1, BOT - 3 * HH - 2, FA, 400, ANNOT, 'right');
  const a = (w.air || {}).us_aqi;
  if (a != null) {
    const cat = a <= 50 ? 'good' : a <= 100 ? 'moderate' : a <= 150 ? 'sensitive' : a <= 200 ? 'unhealthy' : a <= 300 ? 'very unhealthy' : 'hazardous';
    put(`air · us aqi ${a} · ${cat}`, X0, BOT - 2 * HH - 2);
    if (w.air.pm2_5 != null) put(`pm2.5 ${Math.round(w.air.pm2_5)} µg/m³`, X0, BOT - HH - 2);
  }
  const v = wview(), ph = v ? sunPhase(v) : null;
  if (ph) {
    const dd = ms => `${Math.floor(ms / 36e5)}h${pad(Math.floor(ms % 36e5 / 6e4))}m`;
    if (ph.day) { put(`daylight ${hm(ph.start)} → ${hm(ph.end)}`, X1, BOT - 2 * HH - 2, FA, 400, ANNOT, 'right');
      put(`sunset ${hm(ph.end)} · ${dd(ph.left)} left`, X1, BOT - HH - 2, FA, 400, ANNOT, 'right'); }
    else { put(`night ${hm(ph.start)} → ${hm(ph.end)}`, X1, BOT - 2 * HH - 2, FA, 400, ANNOT, 'right');
      put(`sunrise ${hm(ph.end)} · in ${dd(ph.left)}`, X1, BOT - HH - 2, FA, 400, ANNOT, 'right'); }
  }
  return tx;
}

function buildCaches() {
  baseCv = document.createElement('canvas'); baseCv.width = cv.width; baseCv.height = cv.height;
  const b = baseCv.getContext('2d');
  b.fillStyle = css(BG); b.fillRect(0, 0, cv.width, cv.height);
  design(b);
  for (const g of groups()) if (!g.ghost) for (let i = 0; i < g.xy.length; i++) paintTile(b, g, i, 0);
  drawWallpaperText(b);
}

// ---------------- draw ----------------
function draw(t) {
  const d = new Date(nowMs());
  screen(ctx);
  ctx.drawImage(baseCv, 0, 0, W, H);
  design(ctx);
  const gs = groups();
  for (const g of gs) for (let i = 0; i < g.v.length; i++) if (g.v[i] > 0.001) paintTile(ctx, g, i, g.v[i]);
  // current-hour outline, header bars
  ctx.fillStyle = ctx.strokeStyle = css(G); ctx.lineWidth = 1;
  for (const i of hours.outline) { const [x, y] = hours.xy[i]; ctx.strokeRect(x + 0.5, y + 0.5, P, P); }
  ctx.fillRect(X0 - 11, TOP - 10, 3, 10);
  if (S.showWeather) ctx.fillRect(RX - 11, TOP - 10, 3, 10);
  packetGlow = [];
  drawMatmulDynamic(ctx, t);
  const adhoc = [];
  drawAgenda(ctx, d, adhoc);
  drawTasks(ctx, adhoc);
  const tx = clockTexts(d);
  ctx.strokeStyle = css(mix(G, 0.36)); ctx.beginPath();
  for (const [x0, y0, x1, y1] of clk.lines) { ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); }
  ctx.stroke();
  for (const [s, x, base, size, w, color, align] of tx) {
    ctx.font = font(size, w); ctx.fillStyle = css(color); ctx.textAlign = align; ctx.fillText(s, x, base);
  }
  ctx.textAlign = 'left';
  // glow: additive, only around bright tiles
  ctx.globalCompositeOperation = 'lighter';
  for (const g of gs) {
    if (!g.glow) continue;
    const sp = sprite(g.size);
    for (let i = 0; i < g.v.length; i++) {
      if (g.v[i] < 0.2) continue;
      const b = g.base[i], gf = smooth(0.55, 0.8, b + (1 - b) * g.v[i]);
      if (gf > 0.01) { const [x, y] = g.xy[i]; ctx.globalAlpha = gf; ctx.drawImage(sp.c, x - sp.m, y - sp.m, g.size + 2 * sp.m, g.size + 2 * sp.m); }
    }
  }
  for (const [x, y, size, a] of adhoc) { const sp = sprite(size); ctx.globalAlpha = a; ctx.drawImage(sp.c, x - sp.m, y - sp.m, size + 2 * sp.m, size + 2 * sp.m); }
  const ps = sprite(6);
  for (const [x, y, a] of packetGlow) { ctx.globalAlpha = a; ctx.drawImage(ps.c, x - 3 - ps.m, y - 3 - ps.m, 6 + 2 * ps.m, 6 + 2 * ps.m); }
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
}

let baseCv = null;
Object.assign(TH, {
  views: [[0, 0, 1920, 1080], [1010, 46, 900, 850], [36, 50, 1000, 990]],   // full, clock only, matrix only
  build: buildClock,
  apply(w) { if (w.has('motion') || w.has('matrix')) { mmSetup(); clk.headTo = null; } },
  caches: buildCaches,
  tick: clockTick,
  step: stepAll,
  busy: animating,
  draw,
  weather: setWeatherTiles,
});
