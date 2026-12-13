// ATTENTION: your day as a sequence of 24 hour-tokens.
// Left: 4 heads (temp, rain, calendar, free time) and the causal attention map they make.
// Right: the time as tokens, and what "now" attends to: your next events, rain, sunset, as weighted arcs.
'use strict';
const CELL = 24, AX = 90, MX = 154, HY = 116, HROW = 26, MY = 262, MW = 24 * CELL;
const RL = 930, RR = 1830, TOPY = 88, TCX = (RL + RR) / 2;
const TIME_BASE = 352, PILL_Y = 744, PILL_H = 46, TKY = 872;
const at = { base: null, key: '', m: null, scan: -9, sec: -1 };
const HEADS = ['temp', 'rain', 'cal', 'free'];

const dayStart = d => +new Date(d.getFullYear(), d.getMonth(), d.getDate());
const wfmt = w => w >= 0.995 ? '1.0' : w.toFixed(2).replace(/^0/, '');

// ---------------- the model: heads -> scores -> softmax ----------------
function model(d) {
  const t0 = dayStart(d), now = nowMs(), q = d.getHours();
  const wx = hourly(24, t0);
  const temp = Array(24).fill(null), rain = Array(24).fill(0), cal = Array(24).fill(0), free = Array(24).fill(0), who = Array(24).fill(null);
  wx.forEach((h, i) => { temp[i] = h.temp; rain[i] = h.rain / 100; });
  for (const e of (AG || [])) {
    if (e.ad) continue;
    for (let k = 0; k < 24; k++) {
      const a = t0 + k * 36e5, b = a + 36e5;
      if (e.s < b && e.e > a) {
        const f = Math.min(1, (Math.min(b, e.e) - Math.max(a, e.s)) / 36e5 + 0.4);
        if (f > cal[k]) { cal[k] = f; who[k] = e; }
      }
    }
  }
  for (let k = 0; k < 24; k++) free[k] = k >= 8 && k < 23 && !cal[k] ? 0.7 : 0;
  const ts = temp.filter(x => x !== null), lo = Math.min(...ts), hi = Math.max(...ts);
  const tn = temp.map(x => x === null ? 0.5 : hi > lo ? (x - lo) / (hi - lo) : 0.5);
  const A = [];
  for (let r = 0; r < 24; r++) {
    const sc = [];
    for (let k = r; k < 24; k++) sc.push(2.6 * cal[k] + 1.8 * rain[k] + 1.1 * Math.abs(tn[k] - tn[r]) + 0.5 * free[k] + (k === r ? 1.3 : 0) - 0.2 * (k - r));
    const m = Math.max(...sc); let z = 0;
    const ex = sc.map(s => { const e = Math.exp(s - m); z += e; return e; });
    const row = Array(24).fill(0);
    for (let k = r; k < 24; k++) row[k] = ex[k - r] / z;
    A.push(row);
  }
  const heads = [tn.map((x, i) => temp[i] === null ? 0 : 0.15 + 0.85 * x), rain, cal, free];
  const sum = [
    ts.length ? `${Math.round(lo)}° → ${Math.round(hi)}°` : S.showWeather ? '—' : 'off',
    ts.length ? `max ${Math.round(Math.max(...rain) * 100)}%` : S.showWeather ? '—' : 'off',
    `${new Set(who.filter(Boolean)).size} events`,
    `${free.filter(Boolean).length}h free`,
  ];
  // what "now" attends to: the next things in your day
  const items = [];
  const evs = upcoming().filter(e => e.s < now + 864e5);
  for (const e of evs) {
    const on = e.s <= now;
    items.push({ at: Math.max(e.s, now), when: e.ad ? 'all day' : on ? 'on now' : shortTime(e.s), title: e.t, score: (on ? 2.9 : 2.3) + (e.ad ? -1.2 : 0) });
  }
  const hz = hourly(14);
  if (hz.length) {
    const r = hz.slice(1).find(h => h.rain >= 40);
    if (r) items.push({ at: r.at, when: shortTime(r.at), title: `rain ${r.rain}%`, score: 0.9 + r.rain / 100, wx: true });
    const cur = hz[0].temp, pk = hz.slice(1, 12).reduce((a, b) => (b.temp > a.temp ? b : a), hz[1] || hz[0]);
    const lw = hz.slice(1, 12).reduce((a, b) => (b.temp < a.temp ? b : a), hz[1] || hz[0]);
    if (pk && pk.temp - cur >= 3) items.push({ at: pk.at, when: shortTime(pk.at), title: `high ${Math.round(pk.temp)}°`, score: 0.5, wx: true });
    else if (lw && cur - lw.temp >= 3) items.push({ at: lw.at, when: shortTime(lw.at), title: `low ${Math.round(lw.temp)}°`, score: 0.5, wx: true });
  }
  const wi = weatherInfo();
  if (wi && wi.ph && wi.ph.left < 864e5) {
    const tm = now + wi.ph.left;
    items.push({ at: tm, when: shortTime(tm), title: wi.ph.day ? 'sunset' : 'sunrise', score: 0.8, wx: true });
  }
  items.sort((a, b) => a.at - b.at);
  let keep = items.filter(x => !x.wx).slice(0, 5);
  keep = [...keep, ...items.filter(x => x.wx)].slice(0, 6).sort((a, b) => a.at - b.at);
  const sc = keep.map(x => x.score - (x.at - now) / 36e5 / 4), mx = Math.max(...sc, 0);
  let z = 0; const ex = sc.map(s => { const e = Math.exp(s - mx); z += e; return e; });
  keep.forEach((x, i) => { x.w = ex[i] / z; });
  return { q, t0, A, heads, sum, cal, rain, temp, who, items: keep };
}

// ---------------- static layer (rebuilt each minute or when data changes) ----------------
function pillLayout(c, items) {
  const pad = 12, nowW = 64, gapMin = 16;
  let maxT = 170;
  const widthOf = (x, mt) => Math.max(76, Math.min(mt, Math.max(measure(x.when, FA, 400)[0], measure(x.title, 12, 400)[0]))) + 2 * pad;
  for (; maxT > 60; maxT -= 10) {
    const tot = nowW + items.reduce((a, x) => a + widthOf(x, maxT), 0) + gapMin * items.length;
    if (tot <= RR - RL) break;
  }
  const ws = items.map(x => widthOf(x, maxT));
  const free = RR - RL - nowW - ws.reduce((a, b) => a + b, 0);
  const gap = items.length ? Math.min(90, free / items.length) : 0;
  let x = RL + nowW + gap;
  return { nowW, maxT, pos: items.map((it, i) => { const p = { x, w: ws[i] }; x += ws[i] + gap; return p; }) };
}
function arcPath(c, x0, x1, y, h) { c.beginPath(); c.moveTo(x0, y); c.bezierCurveTo(x0, y - h, x1, y - h, x1, y); }
const arcH = dx => Math.min(205, 28 + 0.24 * dx);
const arcX0 = (i, n) => RL + 64 / 2 + (n > 1 ? -18 + 36 * i / (n - 1) : 0);
function bez(x0, x1, y, h, u) {             // point on the arc at u
  const m = 1 - u;
  return [m * m * m * x0 + 3 * m * m * u * x0 + 3 * m * u * u * x1 + u * u * u * x1, m * m * m * y + 3 * m * m * u * (y - h) + 3 * m * u * u * (y - h) + u * u * u * y];
}

function buildBase(d) {
  const M = at.m = model(d);
  const b = document.createElement('canvas'); b.width = cv.width; b.height = cv.height;
  const c = b.getContext('2d');
  c.fillStyle = css(BG); c.fillRect(0, 0, b.width, b.height);
  design(c);
  // faint dot lattice everywhere: the "embedding space"
  c.fillStyle = css(mix(G, 0.07));
  for (let y = 22; y < 1080; y += CELL) for (let x = 10; x < 1920; x += CELL) c.fillRect(x, y, 1, 1);
  // ---- left header
  c.fillStyle = css(G); c.fillRect(AX - 11, TOPY - 10, 3, 10);
  txt(c, 'ATTENTION  [24 x 24]', AX, TOPY, FL, 500, LABEL);
  txt(c, '4 heads · causal mask · 1 token = 1 hour', MX + MW, TOPY, FA, 400, ANNOT, 'right');
  // ---- heads
  HEADS.forEach((nm, i) => {
    const y = HY + i * HROW;
    txt(c, `h${i} ${nm}`, AX - 2, y + 14, FA, 400, ANNOT);
    const vals = M.heads[i], mx = Math.max(...vals, 1e-6);
    for (let k = 0; k < 24; k++) {
      const v = i === 0 ? vals[k] : vals[k] / Math.max(mx, i === 1 ? 0.6 : 1);
      c.fillStyle = css(v > 0.001 ? heat(v * 0.9) : mix(G, 0.04));
      c.fillRect(MX + k * CELL + 1, y + 1, CELL - 2, 18);
    }
    txt(c, M.sum[i], MX + MW + 12, y + 14, FA, 400, ANNOT);
  });
  // ---- hour labels
  for (let k = 0; k < 24; k += 3) txt(c, pad(k), MX + k * CELL + CELL / 2, MY - 10, FA, 400, k === M.q ? G : ANNOT, 'center');
  if (M.q % 3) txt(c, pad(M.q), MX + M.q * CELL + CELL / 2, MY - 10, FA, 500, G, 'center');
  // ---- the attention map
  for (let r = 0; r < 24; r++) {
    const row = M.A[r], mx = Math.max(...row), past = r < M.q, cur = r === M.q;
    const f = cur ? 1 : past ? 0.5 : 0.72;
    for (let k = 0; k < 24; k++) {
      const x = MX + k * CELL, y = MY + r * CELL;
      if (k < r) { c.fillStyle = css(mix(G, 0.03)); c.fillRect(x + 1, y + 1, CELL - 2, CELL - 2); continue; }
      const v = Math.sqrt(row[k] / mx);
      c.fillStyle = css(mix(heat(v * (cur ? 1 : 0.9)), f));
      c.fillRect(x + 1, y + 1, CELL - 2, CELL - 2);
    }
    if (r % 3 === 0 && !cur) txt(c, pad(r), AX + 24, MY + r * CELL + 16, FA, 400, past ? mix(ANNOT, 0.6) : ANNOT, 'right');
  }
  // current query row: outline + label + glow
  const qy = MY + M.q * CELL;
  txt(c, 'now', AX + 24, qy + 16, FA, 500, G, 'right');
  c.strokeStyle = css(G); c.lineWidth = 1;
  c.strokeRect(MX + M.q * CELL + 0.5, qy + 0.5, (24 - M.q) * CELL - 1, CELL - 1);
  c.globalCompositeOperation = 'lighter';
  const row = M.A[M.q], rmx = Math.max(...row);
  for (let k = M.q; k < 24; k++) glowDot(c, MX + k * CELL + CELL / 2, qy + CELL / 2, 30, smooth(0.45, 1, row[k] / rmx) * 0.8);
  c.globalCompositeOperation = 'source-over';
  // "now attends to" line
  const top = [];
  const seen = new Set();
  for (let k = M.q + 1; k < 24; k++) top.push([row[k], k]);
  top.sort((a, b) => b[0] - a[0]);
  for (let i = 0; i < top.length; i++) { const w = M.who[top[i][1]]; if (w) { if (seen.has(w)) top.splice(i--, 1); else seen.add(w); } }
  const why = k => M.who[k] ? M.who[k].t : M.rain[k] >= 0.3 ? `rain ${Math.round(M.rain[k] * 100)}%` : M.temp[k] !== null ? `${Math.round(M.temp[k])}°` : 'free';
  const line = top.slice(0, 3).map(([w, k]) => `${shortTime(M.t0 + k * 36e5)} ${why(k)} ${wfmt(w)}`).join('  ·  ');
  txt(c, 'now →', AX, MY + MW + 30, FA, 500, G);
  txt(c, fitText(c, line || 'end of day', FA, 400, MX + MW + 70 - AX - 50), AX + 50, MY + MW + 30, FA, 400, ANNOT);
  // ---- tagline
  c.fillStyle = css(G); c.fillRect(56, 910.5, 46, 3);
  txt(c, fitText(c, S.tagline, 22, 500, 760), 56, 952, 22, 500, TEXT);
  txt(c, fitText(c, subline('attention is all you need · today'), 16, 400, 760), 56, 982, 16, 400, mix(G, 0.85));

  // ---- right: date + weather
  const di = dateInfo(d);
  c.fillStyle = css(G); c.fillRect(RL - 11, TOPY - 10, 3, 10);
  txt(c, 'Q  [1 x 24]', RL, TOPY, FL, 500, LABEL);
  txt(c, di.day, RL, TOPY + 38, 26, 500, TEXT);
  txt(c, di.date, RL + measure(di.day, 26, 500)[0] + 10, TOPY + 38, FL, 400, LABEL);
  txt(c, `day ${di.doy}/${di.ylen} · week ${di.week}`, RL, TOPY + 62, FA, 400, ANNOT);
  txt(c, di.tz, RL, TOPY + 80, FA, 400, ANNOT);
  const wi = weatherInfo();
  if (wi) {
    const lw = measure('WEATHER', FL, 500)[0];
    txt(c, wi.where || wi.status, RR, TOPY, FA, 400, ANNOT, 'right');
    const wx0 = RR - measure(wi.where || wi.status, FA, 400)[0] - 18 - lw;
    c.fillStyle = css(G); c.fillRect(wx0 - 11, TOPY - 10, 3, 10);
    txt(c, 'WEATHER', wx0, TOPY, FL, 500, LABEL);
    if (wi.temp) {
      txt(c, wi.cond, RR, TOPY + 38, FL, 400, LABEL, 'right');
      txt(c, wi.temp, RR - measure(wi.cond, FL, 400)[0] - 10, TOPY + 38, 26, 500, TEXT, 'right');
      [wi.feels, wi.wind, wi.air, wi.sun].filter(Boolean).forEach((s, i) => txt(c, s, RR, TOPY + 62 + i * 18, FA, 400, ANNOT, 'right'));
    }
  }
  // ---- agenda as keys: pills + arcs
  const items = M.items;
  c.fillStyle = css(G); c.fillRect(RL - 11, 540 - 10, 3, 10);
  txt(c, 'AGENDA', RL, 540, FL, 500, LABEL);
  const left = upcoming().filter(e => e.s < dayStart(d) + 864e5 && !e.ad).length;
  txt(c, agStatus || (AG ? (left ? `today · ${left} left · ` : 'today · free · ') : '') + 'softmax over the next 24h', RR, 540, FA, 400, ANNOT, 'right');
  const L = at.layout = pillLayout(c, items);
  const wmax = Math.max(...items.map(x => x.w), 1e-6);
  c.lineCap = 'round';
  items.forEach((it, i) => {
    const nx = arcX0(i, items.length), p = L.pos[i], x1 = p.x + p.w / 2, h = arcH(x1 - nx), wn = it.w / wmax;
    c.globalCompositeOperation = 'lighter';
    c.strokeStyle = css(mix(G, 0.12 * wn, [0, 0, 0])); c.lineWidth = 2 + 6 * wn; arcPath(c, nx, x1, PILL_Y, h); c.stroke();
    c.globalCompositeOperation = 'source-over';
    c.strokeStyle = css(mix(G, 0.22 + 0.78 * wn)); c.lineWidth = 0.8 + 2.4 * wn; arcPath(c, nx, x1, PILL_Y, h); c.stroke();
    const [px, py] = bez(nx, x1, PILL_Y, h, 0.5);
    txt(c, wfmt(it.w), px, py - 8, FA, wn > 0.6 ? 500 : 400, wn > 0.6 ? TEXT : ANNOT, 'center');
  });
  c.lineCap = 'butt';
  // the query pill
  rrect(c, RL, PILL_Y, L.nowW, PILL_H, 6); c.fillStyle = css(G); c.fill();
  txt(c, 'now', RL + L.nowW / 2, PILL_Y + 29, 13, 500, BG, 'center');
  items.forEach((it, i) => {
    const p = L.pos[i], wn = it.w / wmax;
    rrect(c, p.x + 0.5, PILL_Y + 0.5, p.w - 1, PILL_H - 1, 6);
    c.fillStyle = css(mix(G, 0.06 + 0.1 * wn)); c.fill();
    c.strokeStyle = css(mix(G, 0.3 + 0.6 * wn)); c.lineWidth = 1; c.stroke();
    txt(c, it.when, p.x + 12, PILL_Y + 18, FA, 400, it.when === 'on now' ? G : ANNOT);
    txt(c, fitText(c, it.title, 12, 400, p.w - 24), p.x + 12, PILL_Y + 36, 12, 400, wn > 0.5 ? TEXT : mix(TEXT, 0.75));
    c.fillStyle = css(G); c.fillRect(p.x + 12, PILL_Y + PILL_H - 4, (p.w - 24) * wn, 2);
  });
  if (!items.length) txt(c, AG ? 'nothing ahead in the next 24h' : S.showAgenda ? 'add a calendar link in setup to see what now attends to' : 'agenda is off on this screen', RL + L.nowW + 16, PILL_Y + 29, FA, 400, ANNOT);
  // ---- tasks as values
  if (TK || tkStatus) {
    const list = TK || [];
    c.fillStyle = css(G); c.fillRect(RL - 11, TKY - 10, 3, 10);
    txt(c, 'TASKS', RL, TKY, FL, 500, LABEL);
    txt(c, tkStatus || (list.length ? `${list.length} open` : 'all done'), RR, TKY, FA, 400, ANNOT, 'right');
    const cw = (RR - RL) / 2, n = list.length > 6 ? 5 : 6;
    list.slice(0, n).forEach((k, i) => {
      const x = RL + Math.floor(i / 3) * cw, y = TKY + 30 + (i % 3) * 24;
      c.fillStyle = css(k.over ? G : k.p === 4 ? mix(G, 0.55) : mix(G, 0.2)); c.fillRect(x, y - 9, 10, 10);
      txt(c, fitText(c, k.t, 12, 400, cw - 40), x + 20, y, 12, 400, k.over ? TEXT : mix(TEXT, 0.75));
    });
    if (list.length > 6) txt(c, `+${list.length - 5} more`, RL + cw + 20, TKY + 30 + 2 * 24, FA, 400, ANNOT);
  }
  at.base = b;
}

// ---------------- per-frame: time tokens, scan, pulses ----------------
function tokenBoxes(d) {
  const tp = timeParts(d), sz = 112;
  const toks = [tp.h, ':', tp.m];
  const [adv, cap] = measure('0', sz, 300);
  const padX = 20, gap = 14;
  const ws = toks.map(s => s.length * adv + 2 * padX);
  const side = 64, total = ws.reduce((a, b) => a + b, 0) + gap * 3 + side;
  let x = TCX - total / 2;
  const top = TIME_BASE - cap - 26, h = cap + 52;
  const out = toks.map((s, i) => { const o = { s, x, w: ws[i], top, h, sz }; x += ws[i] + gap; return o; });
  return { out, side: { x, top, h }, tp, cap };
}
function drawTokens(c, d) {
  const T = tokenBoxes(d), blink = d.getSeconds() % 2 === 0;
  T.out.forEach((o, i) => {
    rrect(c, o.x + 0.5, o.top + 0.5, o.w - 1, o.h - 1, 8);
    c.fillStyle = css(mix(G, i === 1 ? 0.05 : 0.07)); c.fill();
    c.strokeStyle = css(mix(G, 0.42)); c.lineWidth = 1; c.stroke();
    txt(c, o.s, o.x + o.w / 2, TIME_BASE, o.sz, 300, i === 1 ? (blink ? G : mix(G, 0.55)) : TEXT, 'center');
    // a tiny "embedding" under each token: 8 values, seeded by the token
    const r = rng([...o.s].reduce((a, ch) => a * 31 + ch.charCodeAt(0), 7) + i * 101);
    const ew = 8 * 9 - 2, ex = o.x + (o.w - ew) / 2;
    for (let j = 0; j < 8; j++) { c.fillStyle = css(heat(0.15 + 0.8 * r())); c.fillRect(ex + j * 9, o.top + o.h + 10, 7, 5); }
    txt(c, `pos ${i}`, o.x + o.w / 2, o.top + o.h + 32, FA, 400, mix(ANNOT, 0.7), 'center');
  });
  const sd = T.side;
  if (T.tp.ap) { rrect(c, sd.x + 0.5, sd.top + 0.5, 63, 30, 6); c.strokeStyle = css(mix(G, 0.5)); c.stroke(); txt(c, T.tp.ap, sd.x + 32, sd.top + 21, FL, 500, G, 'center'); }
  if (!S.snap) { rrect(c, sd.x + 0.5, sd.top + 38.5, 63, 30, 6); c.strokeStyle = css(mix(G, 0.3)); c.stroke(); txt(c, ':' + T.tp.s, sd.x + 32, sd.top + 59, FL, 400, LABEL, 'center'); }
  // stopwatch + insight under the tokens
  const y1 = T.out[0].top + T.out[0].h + 72, y2 = y1 + 24;
  HIT = [];
  if (!S.snap) {
    if (SW.state === 'reset') {
      const s = 'stopwatch · click to start', w = measure(s, FA, 400)[0];
      txt(c, s, TCX, y1, FA, 400, ANNOT, 'center'); HIT.push(['toggle', TCX - w / 2 - 6, y1 - 14, w + 12, 20]);
    } else {
      const run = swRunning(), e = swElapsed(), ds = swFmt(e, true), laps = SW.laps || [], dw = measure(ds, 22, 300)[0];
      txt(c, ds, TCX, y1 + 2, 22, 300, run ? TEXT : LABEL, 'center');
      const lab = laps.length ? `lap ${laps.length} · ${swFmt(laps[laps.length - 1] - (laps.length > 1 ? laps[laps.length - 2] : 0), true)}` : run ? 'running' : 'paused';
      txt(c, lab, TCX + dw / 2 + 10, y1, FA, 400, run ? G : ANNOT);
      const ctl = run ? 'lap' : 'reset', cw = measure(ctl, FA, 400)[0];
      txt(c, ctl, TCX - dw / 2 - 12, y1, FA, 500, mix(G, 0.75), 'right');
      HIT.push(['toggle', TCX - dw / 2 - 4, y1 - 22, dw + 8, 28], [ctl, TCX - dw / 2 - 18 - cw, y1 - 14, cw + 12, 20]);
    }
  }
  txt(c, insight(d), TCX, S.snap ? y1 : y2, FA, 400, ANNOT, 'center');
}

function draw(t) {
  const d = new Date(nowMs());
  const key = `${d.getHours()}:${d.getMinutes()}|${DATA_VER}|${S.clock24}|${cv.width}x${cv.height}`;
  if (key !== at.key || !at.base) { at.key = key; buildBase(d); }
  screen(ctx); ctx.drawImage(at.base, 0, 0, W, H);
  design(ctx);
  drawTokens(ctx, d);
  // the query scans its row; pulses fly along the arcs
  const u = (t - at.scan) / 0.62, M = at.m;
  if (u >= 0 && u < 1.4 && M) {
    const q = M.q, qy = MY + q * CELL;
    const kf = q + Math.min(1, u) * (24 - q - 0.001), k = Math.floor(kf), a = u < 1 ? 1 : 1 - (u - 1) / 0.4;
    ctx.globalCompositeOperation = 'lighter';
    for (let j = Math.max(q, k - 4); j <= k; j++) {
      const fall = (1 - (kf - j) / 5) * a;
      ctx.fillStyle = css(mix(WHITE, 0.35 * fall, [0, 0, 0])); ctx.fillRect(MX + j * CELL + 1, qy + 1, CELL - 2, CELL - 2);
    }
    glowDot(ctx, MX + kf * CELL + CELL / 2, qy + CELL / 2, 34, 0.9 * a);
    const L = at.layout, wmax = Math.max(...M.items.map(x => x.w), 1e-6), e = 1 - (1 - Math.min(1, u * 0.9)) ** 2;
    M.items.forEach((it, i) => {
      const nx = arcX0(i, M.items.length), p = L.pos[i], x1 = p.x + p.w / 2, [px, py] = bez(nx, x1, PILL_Y, arcH(x1 - nx), e), wn = it.w / wmax;
      ctx.fillStyle = css(mix(WHITE, 0.4 + 0.6 * wn, [0, 0, 0])); ctx.fillRect(px - 2, py - 2, 4, 4);
      glowDot(ctx, px, py, 10 + 14 * wn, (0.35 + 0.65 * wn) * a);
    });
    ctx.globalCompositeOperation = 'source-over';
  }
}

Object.assign(TH, {
  views: [[0, 0, 1920, 1080], [890, 46, 970, 970], [40, 56, 800, 960]],   // full, time + agenda, attention map
  build() {},
  caches() { at.base = null; at.key = ''; },
  tick(d, t) {
    if (d.getSeconds() === at.sec) return;
    at.sec = d.getSeconds();
    const every = S.motion === 0 ? 2 : S.motion === 1 ? 6 : 0;
    if (every && !S.snap && at.sec % every === 0) at.scan = t;
  },
  busy: t => t < at.scan + 0.62 * 1.4,
  draw,
});
