// DESCENT: your day as a training run.
// A wireframe loss landscape: left to right is time (4 hours back, 20 ahead). The glowing ball is now,
// rolling down a valley; your events are hills on its path, the back ridge is the temperature forecast,
// night is darker ground, rain falls where it will rain. Loss = the share of today's tasks still open.
'use strict';
const HZ = 452, FRONT = 1046, KD = 1.75, WW = 2350, HS = 300;     // projection
const PY = 0.34, BACK_H = 4, AHEAD_H = 20, WIN = (BACK_H + AHEAD_H) * 36e5;
const NR = 34, NS = 150, XL = -0.75, XR = 1.75;                    // rows, samples per row, x range
const ds = { base: null, key: '', m: null, ring: -9, sec: -1 };

const proj = (X, Y, Z) => { const D = 1 + KD * Y; return [960 + (X - 0.5) * WW / D, HZ + (FRONT - HZ) / D - Z * HS / D]; };

// ---------------- the landscape ----------------
function model(d) {
  const now = nowMs(), t0 = now - BACK_H * 36e5;
  const X = ms => (ms - t0) / WIN, T = x => t0 + x * WIN;
  const xNow = X(now);
  // events: hills on the path
  const hills = (AG || []).filter(e => !e.ad && e.e > t0 && e.s < t0 + WIN)
    .map(e => ({ e, x: X((e.s + e.e) / 2), w: Math.max(0.012, (e.e - e.s) / WIN / 2), on: e.s <= now && now < e.e }));
  // weather over the window (hourly, from the start of t0's hour)
  const h0 = new Date(t0); h0.setMinutes(0, 0, 0);
  const wx = hourly(26, +h0);
  const ts = wx.map(h => h.temp).filter(v => v !== null), lo = Math.min(...ts), hi = Math.max(...ts);
  const tAt = x => {                     // temperature 0..1 at x, interpolated
    if (!wx.length) return 0.4;
    const f = (T(x) - +h0) / 36e5, i = Math.max(0, Math.min(wx.length - 2, Math.floor(f))), u = Math.max(0, Math.min(1, f - i));
    const a = wx[i].temp, b = wx[i + 1] ? wx[i + 1].temp : a;
    if (a === null || b === null || hi <= lo) return 0.4;
    return ((a + (b - a) * u) - lo) / (hi - lo);
  };
  const rainAt = x => { if (!wx.length) return 0; const i = Math.round((T(x) - +h0) / 36e5); return wx[i] ? wx[i].rain / 100 : 0; };
  // night: from the sun times
  let nights = [];
  if (WX && WX.daily && S.showWeather) {
    const off = (WX.utc_offset_seconds || 0) * 1000, v = wview();
    if (v) {
      const ev = [...v.rises.map(r => [+r - off, 1]), ...v.sets.map(s => [+s - off, 0])].sort((a, b) => a[0] - b[0]);
      for (let i = 0; i < ev.length - 1; i++) if (ev[i][1] === 0 && ev[i + 1][1] === 1) nights.push([X(ev[i][0]), X(ev[i + 1][0])]);
      if (ev.length && ev[0][1] === 1) nights.push([-9, X(ev[0][0])]);
    }
  }
  const night = x => nights.some(([a, b]) => x >= a && x <= b);
  // terrain noise anchored to absolute hours, so the land scrolls as time passes
  const ah = x => T(x) / 36e5;
  const seed = 1.7;
  const pathZ = x => 0.36 - 0.2 * Math.tanh((x - xNow) * 2.2) + hills.reduce((s, h) => s + (h.on ? 0.16 : 0.24) * Math.exp(-(((x - h.x) / (h.w + 0.02)) ** 2)), 0);
  const hgt = (x, y) => {
    const a = ah(x);
    let z = 0.16 * Math.sin(a * 0.55 + y * 4.1 + seed) + 0.1 * Math.sin(a * 1.27 - y * 7.3 + 2 * seed)
      + 0.06 * Math.sin(a * 2.9 + y * 13 + 3 * seed) + 0.2;
    z += 0.5 * y * y * (0.7 + 0.3 * Math.sin(a * 0.41 + 1));                  // mountains toward the back
    z += smooth(0.62, 1, y) * (0.15 + 0.75 * tAt(x));                       // back ridge = temperature
    for (const h of hills) z += 0.18 * Math.exp(-(((x - h.x) / (h.w + 0.04)) ** 2) - (((y - PY) / 0.16) ** 2));
    const v = Math.exp(-(((y - PY) / 0.11) ** 2));                          // carve the valley
    return z * (1 - 0.9 * v) + v * pathZ(x);
  };
  return { now, t0, X, T, xNow, hills, wx, lo, hi, tAt, rainAt, night, pathZ, hgt };
}

// ---------------- loss: share of today's tasks still open ----------------
function loss(d) {
  const day = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
  if (S.demo) {
    const t = +new Date(d.getFullYear(), d.getMonth(), d.getDate()), hist = [[t + 8 * 36e5, 9], [t + 9.2 * 36e5, 8], [t + 9.7 * 36e5, 7], [t + 10 * 36e5, 6]];
    return { max: 9, open: 6, hist, val: 6 / 9 };
  }
  if (!TK) return null;
  let L = store.get('tw.loss');
  if (!L || L.day !== day) L = { day, max: 0, hist: [] };
  const n = TK.length, lastN = L.hist.length ? L.hist[L.hist.length - 1][1] : null;
  L.max = Math.max(L.max, n);
  if (lastN !== n) { L.hist.push([nowMs(), n]); L.hist = L.hist.slice(-200); store.set('tw.loss', L); }
  return { max: L.max, open: n, hist: L.hist, val: L.max ? n / L.max : 0 };
}

// ---------------- static layer ----------------
function buildBase(d) {
  const M = ds.m = model(d);
  const b = document.createElement('canvas'); b.width = cv.width; b.height = cv.height;
  const c = b.getContext('2d');
  c.fillStyle = css(BG); c.fillRect(0, 0, b.width, b.height);
  design(c);
  // sky: a low glow over the horizon + faint stars of the lattice
  const sky = c.createLinearGradient(0, 120, 0, 700);
  sky.addColorStop(0, 'rgba(0,0,0,0)'); sky.addColorStop(0.8, css(mix(G, 0.09))); sky.addColorStop(1, css(mix(G, 0.04)));
  c.fillStyle = sky; c.fillRect(-200, 120, 2320, 600);
  const r = rng(7);
  for (let i = 0; i < 160; i++) { c.fillStyle = css(mix(TEXT, 0.05 + 0.12 * r())); c.fillRect(r() * 1920, 40 + r() * 520, 1, 1); }
  // the grid, back to front (painter's), each strip hides what's behind it
  const Ys = Array.from({ length: NR }, (_, j) => j / (NR - 1));
  const Xs = Array.from({ length: NS }, (_, i) => XL + (XR - XL) * i / (NS - 1));
  const Z = Ys.map(y => Xs.map(x => M.hgt(x, y)));
  const P = Ys.map((y, j) => Xs.map((x, i) => proj(x, y, Z[j][i])));
  const lineCol = (x, y, z) => {
    const fog = 1 - 0.62 * y, nt = M.night(x) ? 0.5 : 1;
    return mix(z > 0.95 ? mix(WHITE, 0.25, G) : G, Math.min(1, (0.16 + 0.55 * Math.min(1, z)) * fog * nt));
  };
  c.lineWidth = 1;
  for (let j = NR - 1; j >= 1; j--) {
    const a = P[j], f = P[j - 1];
    c.beginPath(); c.moveTo(a[0][0], a[0][1]);
    for (let i = 1; i < NS; i++) c.lineTo(a[i][0], a[i][1]);
    for (let i = NS - 1; i >= 0; i--) c.lineTo(f[i][0], f[i][1]);
    c.closePath();
    c.fillStyle = css(mix(G, 0.025 + 0.02 * (1 - Ys[j]))); c.fill();
    // column lines inside this strip
    for (let i = 0; i < NS; i += 3) {
      c.strokeStyle = css(lineCol(Xs[i], Ys[j], (Z[j][i] + Z[j - 1][i]) / 2));
      c.beginPath(); c.moveTo(a[i][0], a[i][1]); c.lineTo(f[i][0], f[i][1]); c.stroke();
    }
    // row line (the back edge of the strip)
    for (let i = 1; i < NS; i++) {
      c.strokeStyle = css(lineCol(Xs[i], Ys[j], Z[j][i]));
      c.beginPath(); c.moveTo(a[i - 1][0], a[i - 1][1]); c.lineTo(a[i][0], a[i][1]); c.stroke();
    }
  }
  // ground under the front row, down to the screen's edge
  c.beginPath(); c.moveTo(P[0][0][0], P[0][0][1]);
  for (let i = 1; i < NS; i++) c.lineTo(P[0][i][0], P[0][i][1]);
  c.lineTo(P[0][NS - 1][0], 1200); c.lineTo(P[0][0][0], 1200); c.closePath();
  c.fillStyle = css(mix(G, 0.045)); c.fill();
  for (let i = 1; i < NS; i++) {
    const a = P[0]; c.strokeStyle = css(lineCol(Xs[i], 0, Z[0][i]));
    c.beginPath(); c.moveTo(a[i - 1][0], a[i - 1][1]); c.lineTo(a[i][0], a[i][1]); c.stroke();
  }
  // rain: falling streaks over the hours it will rain
  for (let x = 0; x <= 1; x += 0.006) {
    const p = M.rainAt(x);
    if (p < 0.3) continue;
    for (let k = 0; k < 3; k++) {
      const y = 0.55 + 0.4 * ((x * 977 + k * 0.37) % 1), [sx, sy] = proj(x, y, M.hgt(x, y) + 0.9 + 0.5 * ((x * 331 + k) % 1));
      c.strokeStyle = css(mix(WHITE, 0.12 + 0.3 * p, BG)); c.beginPath(); c.moveTo(sx, sy); c.lineTo(sx - 2, sy + 14); c.stroke();
    }
  }
  // the path: travelled (bright) and ahead (dashed)
  const pathPt = x => proj(x, PY, M.pathZ(x) + 0.015);
  c.lineWidth = 2.2; c.strokeStyle = css(G);
  c.beginPath(); for (let x = -0.2; x <= M.xNow; x += 0.004) { const [px, py] = pathPt(x); x <= -0.2 + 1e-9 ? c.moveTo(px, py) : c.lineTo(px, py); } c.stroke();
  c.globalCompositeOperation = 'lighter';
  c.lineWidth = 8; c.strokeStyle = css(mix(G, 0.18, [0, 0, 0]));
  c.beginPath(); for (let x = -0.2; x <= M.xNow; x += 0.004) { const [px, py] = pathPt(x); x <= -0.2 + 1e-9 ? c.moveTo(px, py) : c.lineTo(px, py); } c.stroke();
  c.globalCompositeOperation = 'source-over';
  c.lineWidth = 1.4; c.setLineDash([5, 7]); c.strokeStyle = css(mix(G, 0.55));
  c.beginPath(); for (let x = M.xNow; x <= 1.15; x += 0.004) { const [px, py] = pathPt(x); x === M.xNow ? c.moveTo(px, py) : c.lineTo(px, py); } c.stroke();
  c.setLineDash([]);
  // hour ticks along the path
  const hr = new Date(M.t0); hr.setMinutes(0, 0, 0);
  for (let t = +hr + 36e5; t < M.t0 + WIN; t += 36e5) {
    const x = M.X(t), [px, py] = pathPt(x), h = new Date(t).getHours();
    if (Math.abs(x - M.xNow) < 0.02) continue;
    c.fillStyle = css(mix(G, h % 3 === 0 ? 0.8 : 0.4)); c.fillRect(px - 1, py - 1, 3, 3);
    if (h % 3 === 0) txt(c, shortTime(t).replace(':00', ''), px, py + 22, 10, 400, mix(ANNOT, M.night(x) ? 0.6 : 1), 'center');
  }
  // event flags: a leader line up from each hill
  let alt = 0;
  for (const h of M.hills.sort((a, b) => a.x - b.x)) {
    if (h.x < M.xNow - 0.03 && !h.on) continue;
    const [px, py] = pathPt(h.x), top = py - 120 - (alt++ % 2) * 42;
    c.strokeStyle = css(mix(G, h.on ? 0.8 : 0.45)); c.lineWidth = 1;
    c.beginPath(); c.moveTo(px + 0.5, py - 6); c.lineTo(px + 0.5, top + 6); c.stroke();
    c.fillStyle = css(h.on ? G : mix(G, 0.6)); c.fillRect(px - 4, top - 4, 9, 9);
    const when = h.on ? 'now' : shortTime(h.e.s), title = fitText(c, h.e.t, 12, 400, 190);
    const w = Math.max(measure(title, 12, 400)[0], measure(when, FA, 400)[0]) + 20;
    rrect(c, px + 10, top - 22, w, 40, 4); c.fillStyle = css(mix(G, 0.07)); c.fill(); c.strokeStyle = css(mix(G, h.on ? 0.7 : 0.3)); c.stroke();
    txt(c, when, px + 20, top - 6, FA, h.on ? 500 : 400, h.on ? G : ANNOT);
    txt(c, title, px + 20, top + 11, 12, 400, h.on ? TEXT : mix(TEXT, 0.8));
  }
  // temperature ridge: label the warmest point in the next 12h
  if (M.wx.length) {
    let best = null;
    for (let x = M.xNow; x <= Math.min(1, M.xNow + 0.5); x += 0.01) if (!best || M.tAt(x) > M.tAt(best)) best = x;
    const [rx, ry] = proj(best, 0.97, M.hgt(best, 0.97)), deg = Math.round(M.lo + (M.hi - M.lo) * M.tAt(best));
    c.fillStyle = css(WHITE); c.fillRect(rx - 2, ry - 2, 4, 4);
    txt(c, `ridge = temperature · peak ${deg}° at ${shortTime(M.T(best))}`, rx, ry - 14, FA, 400, LABEL, 'center');
  }

  // ---------------- text: top-left time block, top-right weather + loss ----------------
  c.fillStyle = css(G); c.fillRect(79, 78, 3, 10);
  txt(c, 'DESCENT', 90, 88, FL, 500, LABEL);
  const di = dateInfo(d);
  txt(c, `${di.day} · ${di.date}`, 90, 118 + 112, 18, 400, TEXT);
  txt(c, `epoch ${di.doy} · week ${di.week} · ${di.tz}`, 90, 252, FA, 400, ANNOT);
  // weather
  const wi = weatherInfo();
  if (wi) {
    c.fillStyle = css(G); c.fillRect(1830 - measure(wi.where || wi.status, FA, 400)[0] - 18 - measure('WEATHER', FL, 500)[0] - 11, 78, 3, 10);
    txt(c, 'WEATHER', 1830 - measure(wi.where || wi.status, FA, 400)[0] - 18 - measure('WEATHER', FL, 500)[0], 88, FL, 500, LABEL);
    txt(c, wi.where || wi.status, 1830, 88, FA, 400, ANNOT, 'right');
    if (wi.temp) {
      txt(c, wi.cond, 1830, 126, FL, 400, LABEL, 'right');
      txt(c, wi.temp, 1830 - measure(wi.cond, FL, 400)[0] - 10, 126, 26, 500, TEXT, 'right');
      [wi.feels, wi.wind, wi.air, wi.sun].filter(Boolean).forEach((s, i) => txt(c, s, 1830, 150 + i * 18, FA, 400, ANNOT, 'right'));
    }
  }
  // loss + tasks
  const L = loss(d), lx = 1420, ly = 270;
  if (L || tkStatus) {
    c.fillStyle = css(G); c.fillRect(lx - 11, ly - 10, 3, 10);
    txt(c, 'LOSS', lx, ly, FL, 500, LABEL);
    txt(c, tkStatus || (L.open ? `${L.open} of ${L.max} tasks open` : 'converged · all done'), 1830, ly, FA, 400, ANNOT, 'right');
    if (L) {
      txt(c, L.val.toFixed(2), lx, ly + 52, 40, 300, L.open ? TEXT : G);
      // the loss curve of today
      const gx = lx + 120, gw = 1830 - gx, gy = ly + 18, gh = 40, t0 = +new Date(d.getFullYear(), d.getMonth(), d.getDate());
      c.strokeStyle = css(mix(G, 0.15)); c.strokeRect(gx + 0.5, gy + 0.5, gw - 1, gh - 1);
      const fx = t => gx + gw * Math.min(1, Math.max(0, (t - t0) / 864e5)), fy = v => gy + gh - 4 - (gh - 8) * v;
      c.strokeStyle = css(G); c.lineWidth = 1.5; c.beginPath();
      let pv = null;
      for (const [t, n] of L.hist) { const v = n / Math.max(1, L.max); if (pv === null) c.moveTo(fx(t), fy(v)); else { c.lineTo(fx(t), fy(pv)); c.lineTo(fx(t), fy(v)); } pv = v; }
      if (pv !== null) c.lineTo(fx(nowMs()), fy(pv));
      c.stroke(); c.lineWidth = 1;
      txt(c, '00', gx, gy + gh + 14, 10, 400, ANNOT); txt(c, 'today', gx + gw / 2, gy + gh + 14, 10, 400, ANNOT, 'center'); txt(c, '24', gx + gw, gy + gh + 14, 10, 400, ANNOT, 'right');
    }
    const list = TK || [];
    list.slice(0, 4).forEach((k, i) => {
      const y = ly + 100 + i * 22;
      c.fillStyle = css(k.over ? G : k.p === 4 ? mix(G, 0.55) : mix(G, 0.22)); c.fillRect(lx, y - 9, 10, 10);
      txt(c, fitText(c, k.t, 12, 400, 1830 - lx - 24), lx + 20, y, 12, 400, k.over ? TEXT : mix(TEXT, 0.75));
    });
    if (list.length > 4) txt(c, `+${list.length - 4} more`, lx + 20, ly + 100 + 4 * 22, FA, 400, ANNOT);
  }
  // agenda status when there's nothing on the landscape
  if (!M.hills.length) txt(c, AG ? 'no events in the next 20h · clear terrain' : S.showAgenda ? 'add a calendar in setup: your events become hills on the path' : '', 960, HZ - 28, FA, 400, ANNOT, 'center');
  // tagline, bottom-left over a dark plate
  c.save(); c.translate(300, 1060); c.scale(3.2, 1);           // a soft elliptical plate: no hard edge
  const g2 = c.createRadialGradient(0, 0, 0, 0, 0, 160);
  g2.addColorStop(0, 'rgba(11,15,12,0.9)'); g2.addColorStop(0.55, 'rgba(11,15,12,0.7)'); g2.addColorStop(1, 'rgba(11,15,12,0)');
  c.fillStyle = g2; c.fillRect(-160, -160, 320, 320); c.restore();
  c.fillStyle = css(G); c.fillRect(56, 960.5, 46, 3);
  txt(c, fitText(c, S.tagline, 22, 500, 680), 56, 1002, 22, 500, TEXT);
  txt(c, fitText(c, subline('minimise the loss · one step at a time'), 16, 400, 680), 56, 1030, 16, 400, mix(G, 0.85));
  ds.base = b;
}

// ---------------- per-frame ----------------
function drawLive(c, d, t) {
  const M = ds.m, tp = timeParts(d);
  // the time, big
  const sz = 112, [adv, cap] = measure('0', sz, 300), w = (tp.h.length + 3) * adv;
  txt(c, tp.h, 86, 118 + 72, sz, 300, TEXT);
  txt(c, ':', 86 + tp.h.length * adv, 190, sz, 300, d.getSeconds() % 2 === 0 ? G : mix(G, 0.55));
  txt(c, tp.m, 86 + (tp.h.length + 1) * adv, 190, sz, 300, TEXT);
  if (tp.ap) txt(c, tp.ap, 86 + w + 10, 190 - cap + 12, FL, 500, G);
  const cyc = d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds();
  if (!S.snap) txt(c, ':' + tp.s, 86 + w + 10, 190, FL, 400, LABEL);
  txt(c, S.snap ? `step ${(d.getHours() * 3600 + d.getMinutes() * 60).toLocaleString('en-US')}` : `step ${cyc.toLocaleString('en-US')} / 86,400`, 90, 270, FA, 400, mix(G, 0.85));
  // stopwatch + insight
  HIT = [];
  const y1 = 304, y2 = 328;
  if (!S.snap) {
    if (SW.state === 'reset') {
      const s = 'stopwatch · click to start', sw = measure(s, FA, 400)[0];
      txt(c, s, 90, y1, FA, 400, ANNOT); HIT.push(['toggle', 84, y1 - 14, sw + 12, 20]);
    } else {
      const run = swRunning(), e = swElapsed(), dsx = swFmt(e, true), laps = SW.laps || [], dw = measure(dsx, 22, 300)[0];
      const ctl = run ? 'lap' : 'reset', cw = measure(ctl, FA, 400)[0];
      txt(c, ctl, 90, y1, FA, 500, mix(G, 0.75));
      txt(c, dsx, 90 + cw + 12, y1 + 2, 22, 300, run ? TEXT : LABEL);
      txt(c, laps.length ? `lap ${laps.length}` : run ? 'running' : 'paused', 90 + cw + 24 + dw, y1, FA, 400, run ? G : ANNOT);
      HIT.push([ctl, 84, y1 - 14, cw + 12, 20], ['toggle', 90 + cw + 8, y1 - 22, dw + 8, 28]);
    }
  }
  txt(c, insight(d), 90, S.snap ? y1 : y2, FA, 400, ANNOT);
  if (!M) return;
  // the ball
  const z = M.pathZ(M.xNow), [bx, by] = proj(M.xNow, PY, z + 0.06), [gx, gy] = proj(M.xNow, PY, z);
  c.globalCompositeOperation = 'lighter';
  const u = t - ds.ring;
  if (u >= 0 && u < 1.1) {                         // a ring rolls out over the ground each tick
    const rr = 0.008 + u * 0.03, a = Math.max(0, 1 - u / 1.1) ** 1.5;
    c.strokeStyle = css(mix(G, 0.8 * a, [0, 0, 0])); c.lineWidth = 1.5;
    c.beginPath();
    for (let k = 0; k <= 48; k++) {
      const th = k / 48 * TAU, x = M.xNow + rr * Math.cos(th), y = PY + rr * 1.6 * Math.sin(th), [px, py] = proj(x, y, M.hgt(x, y) + 0.01);
      k ? c.lineTo(px, py) : c.moveTo(px, py);
    }
    c.stroke();
  }
  glowDot(c, gx, gy, 46, 0.6);
  glowDot(c, bx, by, 34, 0.9);
  c.globalCompositeOperation = 'source-over';
  const gr = c.createRadialGradient(bx - 3, by - 3, 1, bx, by, 9);
  gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.5, css(mix(WHITE, 0.6, G))); gr.addColorStop(1, css(G));
  c.fillStyle = gr; c.beginPath(); c.arc(bx, by, 9, 0, TAU); c.fill();
  // -∇L: where you're heading next
  const nxt = upcoming().find(e => !e.ad && e.s > nowMs());
  const lab = nxt ? `next → ${fitText(c, nxt.t, FA, 400, 160)} in ${(m => m >= 60 ? `${Math.floor(m / 60)}h${pad(m % 60)}m` : `${m}m`)(Math.max(1, Math.round((nxt.s - nowMs()) / 60000)))}` : 'now';
  c.strokeStyle = css(mix(G, 0.7)); c.lineWidth = 1;
  c.beginPath(); c.moveTo(bx + 12, by - 10); c.lineTo(bx + 34, by - 34); c.lineTo(bx + 44, by - 34); c.stroke();
  txt(c, lab, bx + 48, by - 30, FA, 500, G);
}

function draw(t) {
  const d = new Date(nowMs());
  const key = `${d.getHours()}:${d.getMinutes()}|${DATA_VER}|${S.clock24}|${cv.width}x${cv.height}`;
  if (key !== ds.key || !ds.base) { ds.key = key; buildBase(d); }
  screen(ctx); ctx.drawImage(ds.base, 0, 0, W, H);
  design(ctx);
  drawLive(ctx, d, t);
}

Object.assign(TH, {
  build() {},
  caches() { ds.base = null; ds.key = ''; },
  tick(d, t) {
    const s = d.getSeconds();
    if (s === ds.sec) return;
    ds.sec = s;
    const every = S.motion === 0 ? 2 : S.motion === 1 ? 6 : 0;
    if (every && !S.snap && s % every === 0) ds.ring = t;
  },
  busy: t => t < ds.ring + 1.1,
  draw,
});
