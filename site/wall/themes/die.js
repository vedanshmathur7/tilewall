// DIE: your desk as a chip, seen from above.
// Macros: L2$ = agenda, SENSOR = weather, REG FILE = tasks, PMU = day + sun + air, CLK = the clock (a PLL).
// Every second the clock edge leaves the PLL and runs down an H-tree to 64 flip-flops.
'use strict';
const GOLD = [196, 162, 96];
const DIE = { x: 40, y: 30, w: 1840, h: 1020 };
const MAC = {
  l2: { x: 100, y: 96, w: 485, h: 420, name: 'L2$', sub: 'AGENDA' },
  sen: { x: 625, y: 96, w: 485, h: 420, name: 'SENSOR', sub: 'WEATHER' },
  reg: { x: 100, y: 556, w: 485, h: 360, name: 'REG FILE', sub: 'TASKS' },
  pmu: { x: 625, y: 556, w: 485, h: 360, name: 'PMU', sub: 'DAY' },
  clk: { x: 1150, y: 96, w: 670, h: 820, name: 'CLK', sub: 'PLL · 1 Hz' },
};
const PIN = [MAC.clk.x, 536], ROOT = [605, 536];
const CC = [MAC.clk.x + MAC.clk.w / 2, 500];          // clock centre
const RS = 248, RH = 292, R0 = 168;                    // seconds ring, hour ring, hands start
const dz = { base: null, key: '', tree: null, leaves: [], edge: -9, sec: -1, head: null, wmodel: null };

// ---------------- H-tree: segments with the time the edge reaches them ----------------
function buildTree() {
  const segs = [], leaves = [];
  const lens = [255, 220, 125, 108, 62, 52];
  segs.push({ a: PIN, b: ROOT, t0: 0, t1: 0.16, lv: -1 });
  const rec = (x, y, l, t) => {
    if (l === lens.length) { leaves.push({ x, y, t }); return; }
    const L = lens[l], hor = l % 2 === 0, dur = 0.05 + L / 2600;
    for (const s of [-1, 1]) {
      const x2 = hor ? x + s * L : x, y2 = hor ? y : y + s * L;
      segs.push({ a: [x, y], b: [x2, y2], t0: t, t1: t + dur, lv: l });
      rec(x2, y2, l + 1, t + dur);
    }
  };
  rec(ROOT[0], ROOT[1], 0, 0.16);
  dz.tree = segs; dz.leaves = leaves;
}

// ---------------- static layer ----------------
function macroBox(c, m) {
  c.fillStyle = css(mix(G, 0.035)); c.fillRect(m.x, m.y, m.w, m.h);
  // SRAM-ish bitcell lattice
  c.fillStyle = css(mix(G, 0.06));
  for (let y = m.y + 6; y < m.y + m.h - 4; y += 6) for (let x = m.x + 6; x < m.x + m.w - 4; x += 6) c.fillRect(x, y, 1, 1);
  c.strokeStyle = css(mix(G, 0.28)); c.lineWidth = 1; c.strokeRect(m.x + 0.5, m.y + 0.5, m.w - 1, m.h - 1);
  c.strokeStyle = css(mix(TEXT, 0.1)); c.beginPath(); c.moveTo(m.x + 3.5, m.y + m.h - 3); c.lineTo(m.x + 3.5, m.y + 3.5); c.lineTo(m.x + m.w - 3, m.y + 3.5); c.stroke();
  // corner ticks
  c.strokeStyle = css(mix(G, 0.7));
  for (const [cx, cy, sx, sy] of [[m.x, m.y, 1, 1], [m.x + m.w, m.y, -1, 1], [m.x, m.y + m.h, 1, -1], [m.x + m.w, m.y + m.h, -1, -1]]) {
    c.beginPath(); c.moveTo(cx + sx * 0.5, cy + sy * 12); c.lineTo(cx + sx * 0.5, cy + sy * 0.5); c.lineTo(cx + sx * 12, cy + sy * 0.5); c.stroke();
  }
}
function macroHead(c, m, right) {
  // a dark plate behind the label, so traces never cut through text
  const lw = measure(m.name, FL, 500)[0] + measure(m.sub, FA, 400)[0] + 34;
  c.fillStyle = css(mix(G, 0.035)); c.fillRect(m.x + 8, m.y + 10, lw, 24);
  c.fillStyle = css(G); c.fillRect(m.x + 16, m.y + 18, 3, 10);
  txt(c, m.name, m.x + 26, m.y + 28, FL, 500, LABEL);
  txt(c, m.sub, m.x + 34 + measure(m.name, FL, 500)[0], m.y + 28, FA, 400, mix(G, 0.8));
  if (right) {
    const rw = measure(right, FA, 400)[0];
    c.fillStyle = css(mix(G, 0.035)); c.fillRect(m.x + m.w - rw - 24, m.y + 10, rw + 16, 24);
    txt(c, right, m.x + m.w - 16, m.y + 28, FA, 400, ANNOT, 'right');
  }
}
const plate = (c, x, y, w, h) => { c.fillStyle = css(mix(G, 0.035)); c.fillRect(x, y, w, h); };

function buildBase(d) {
  const b = document.createElement('canvas'); b.width = cv.width; b.height = cv.height;
  const c = b.getContext('2d');
  c.fillStyle = css([7, 9, 8]); c.fillRect(0, 0, b.width, b.height);
  design(c);
  // die body + standard-cell rows
  c.fillStyle = css(BG); c.fillRect(DIE.x, DIE.y, DIE.w, DIE.h);
  const r = rng(42);
  for (let y = DIE.y + 76; y < DIE.y + DIE.h - 70; y += 10) {
    let x = DIE.x + 70;
    while (x < DIE.x + DIE.w - 70) {
      const w = 3 + Math.floor(r() * 16);
      c.fillStyle = css(mix(G, 0.03 + 0.05 * r())); c.fillRect(x, y, w, 7);
      x += w + 1 + (r() < 0.1 ? 6 : 0);
    }
  }
  // seal ring + bond pads
  c.strokeStyle = css(mix(GOLD, 0.45)); c.lineWidth = 2; c.strokeRect(DIE.x + 1, DIE.y + 1, DIE.w - 2, DIE.h - 2);
  c.strokeStyle = css(mix(GOLD, 0.22)); c.lineWidth = 1; c.strokeRect(DIE.x + 8.5, DIE.y + 8.5, DIE.w - 17, DIE.h - 17);
  const pad = (x, y) => {
    c.fillStyle = css(mix(GOLD, 0.32)); c.fillRect(x, y, 14, 14);
    c.fillStyle = css(mix(GOLD, 0.55)); c.fillRect(x + 3, y + 3, 8, 8);
  };
  for (let x = DIE.x + 40; x <= DIE.x + DIE.w - 54; x += 34) { pad(x, DIE.y + 22); pad(x, DIE.y + DIE.h - 36); }
  for (let y = DIE.y + 74; y <= DIE.y + DIE.h - 88; y += 34) { pad(DIE.x + 22, y); pad(DIE.x + DIE.w - 36, y); }
  // macros
  for (const m of Object.values(MAC)) macroBox(c, m);
  // clock tree (quiet), drawn under the text
  c.strokeStyle = css(mix(G, 0.2)); c.lineWidth = 1;
  c.beginPath(); for (const s of dz.tree) { c.moveTo(s.a[0] + 0.5, s.a[1] + 0.5); c.lineTo(s.b[0] + 0.5, s.b[1] + 0.5); } c.stroke();
  c.strokeStyle = css(mix(G, 0.34)); c.lineWidth = 2;
  c.beginPath(); c.moveTo(PIN[0], PIN[1]); c.lineTo(ROOT[0], ROOT[1]); c.stroke();
  for (const l of dz.leaves) { c.fillStyle = css(mix(G, 0.35)); c.fillRect(l.x - 2.5, l.y - 2.5, 5, 5); }
  c.fillStyle = css(mix(G, 0.8)); c.fillRect(PIN[0] - 5, PIN[1] - 5, 10, 10);

  drawL2(c, d); drawSensor(c, d); drawReg(c); drawPmu(c, d); drawClkStatic(c, d);
  // marking
  plate(c, 92, 932, 900, 66);
  c.fillStyle = css(G); c.fillRect(100, 940, 40, 3);
  txt(c, fitText(c, S.tagline, 20, 500, 880), 100, 968, 20, 500, TEXT);
  txt(c, fitText(c, subline('clk → h-tree → 64 flip-flops · every second'), 14, 400, 880), 100, 990, 14, 400, mix(G, 0.85));
  txt(c, 'TW-01 · tilewall compute series · rev A · 2026', MAC.clk.x + MAC.clk.w, 990, FA, 400, mix(GOLD, 0.7), 'right');
  // thin-film sheen: the colours you see on a real die shot
  c.globalCompositeOperation = 'lighter';
  const g1 = c.createLinearGradient(DIE.x, DIE.y, DIE.x + DIE.w, DIE.y + DIE.h);
  g1.addColorStop(0, 'rgba(40,0,70,0.10)'); g1.addColorStop(0.35, 'rgba(0,40,60,0.07)');
  g1.addColorStop(0.6, 'rgba(0,0,0,0)'); g1.addColorStop(0.85, 'rgba(70,40,0,0.08)'); g1.addColorStop(1, 'rgba(60,0,40,0.10)');
  c.fillStyle = g1; c.fillRect(DIE.x, DIE.y, DIE.w, DIE.h);
  const g2 = c.createRadialGradient(CC[0], CC[1], 40, CC[0], CC[1], 520);
  g2.addColorStop(0, css(mix(G, 0.08, [0, 0, 0]))); g2.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = g2; c.fillRect(MAC.clk.x, MAC.clk.y, MAC.clk.w, MAC.clk.h);
  c.globalCompositeOperation = 'source-over';
  dz.base = b;
}

// ---- L2$: the agenda as cache lines
function drawL2(c, d) {
  const m = MAC.l2, now = nowMs(), evs = upcoming();
  const t0 = +new Date(d.getFullYear(), d.getMonth(), d.getDate()), dayOf = ms => Math.floor((ms - t0) / 864e5);
  const left = evs.filter(e => dayOf(Math.max(e.s, now)) === 0).length;
  macroHead(c, m, agStatus || (AG ? (left ? `today · ${left} left` : 'today · free') : S.showAgenda ? 'no calendar' : 'off'));
  const x = m.x + 20, xr = m.x + m.w - 20;
  plate(c, x - 6, m.y + 52, m.w - 28, 18);
  ['set', 'v', 'when', 'line'].forEach((s, i) => txt(c, s, x + [0, 42, 64, 160][i], m.y + 66, FA, 400, mix(ANNOT, 0.75)));
  if (!AG) {
    plate(c, x - 6, m.y + 90, m.w - 28, 46);
    txt(c, S.showAgenda ? 'cold cache: add a calendar link in setup' : 'power-gated: agenda is off on this screen', x, m.y + 108, 12, 400, mix(TEXT, 0.7));
    if (S.showAgenda) txt(c, 'google · outlook · icloud · any ical', x, m.y + 128, FA, 400, ANNOT);
    return;
  }
  const nextUp = evs.find(e => e.s > now);
  let y = m.y + 98, i = 0;
  for (const e of evs) {
    if (y > m.y + m.h - 54) break;
    const dd = Math.max(0, dayOf(Math.max(e.s, now))), on = e.s <= now && now < e.e;
    plate(c, x - 6, y - 16, m.w - 28, 26);
    txt(c, '0x' + i.toString(16), x, y, FA, 400, ANNOT);
    c.fillStyle = css(on ? G : e === nextUp ? mix(G, 0.55) : mix(G, 0.22)); c.fillRect(x + 42, y - 9, 10, 10);
    const when = e.ad ? 'all day' : on ? 'now' : (dd === 0 ? '' : dd === 1 ? 'tmrw ' : new Date(e.s).toLocaleDateString('en-US', { weekday: 'short' }).toLowerCase() + ' ') + shortTime(e.s);
    txt(c, when, x + 64, y, FA, on ? 500 : 400, on ? G : ANNOT);
    txt(c, fitText(c, e.t, 12, 400, xr - x - 160), x + 160, y, 12, 400, on ? TEXT : mix(TEXT, 0.75));
    if (on && !e.ad) {
      const u = (now - e.s) / (e.e - e.s), w = xr - x - 160;
      c.fillStyle = css(mix(G, 0.25)); c.fillRect(x + 160, y + 5, w, 2);
      c.fillStyle = css(G); c.fillRect(x + 160, y + 5, w * u, 2);
    }
    y += 32; i++;
  }
  if (!evs.length) { plate(c, x - 6, y - 16, m.w - 28, 26); txt(c, 'all lines free · nothing ahead', x, y, 12, 400, mix(TEXT, 0.7)); }
  if (nextUp) {
    const mins = Math.round((nextUp.s - now) / 60000);
    const s = `next fetch: ${nextUp.t} in ${mins >= 60 ? `${Math.floor(mins / 60)}h${pad(mins % 60)}m` : `${mins}m`}`;
    plate(c, x - 6, m.y + m.h - 36, m.w - 28, 24);
    txt(c, fitText(c, s, FA, 400, m.w - 40), x, m.y + m.h - 19, FA, 400, mix(G, 0.85));
  }
}

// ---- SENSOR: weather + 12h thermal array
function drawSensor(c, d) {
  const m = MAC.sen, wi = weatherInfo(), x = m.x + 20, xr = m.x + m.w - 20;
  macroHead(c, m, wi ? (wi.where || wi.status) : 'off');
  if (!wi || !wi.temp) {
    plate(c, x - 6, m.y + 90, m.w - 28, 30);
    txt(c, wi ? `sensor ${wi.status}` : 'weather is off in settings', x, m.y + 110, 12, 400, mix(TEXT, 0.7));
    return;
  }
  plate(c, x - 6, m.y + 58, m.w - 28, 120);
  txt(c, wi.temp, x, m.y + 130, 64, 300, TEXT);
  const tw = measure(wi.temp, 64, 300)[0];
  txt(c, wi.cond, x + tw + 16, m.y + 102, FL, 400, LABEL);
  txt(c, wi.feels, x + tw + 16, m.y + 124, FA, 400, ANNOT);
  txt(c, wi.wind, x + tw + 16, m.y + 142, FA, 400, ANNOT);
  if (wi.air) txt(c, fitText(c, wi.air, FA, 400, xr - x), x, m.y + 168, FA, 400, wi.aqi > 150 ? G : ANNOT);
  const hz = hourly(12);
  if (!hz.length) return;
  const ts = hz.map(h => h.temp).filter(v => v !== null), lo = Math.min(...ts), hi = Math.max(...ts);
  plate(c, x - 6, m.y + 196, m.w - 28, 22);
  txt(c, 'THERMAL ARRAY', x, m.y + 212, FA, 500, LABEL);
  txt(c, `next 12h · ${Math.round(lo)}° → ${Math.round(hi)}° · rain %`, xr, m.y + 212, FA, 400, ANNOT, 'right');
  const cw = (xr - x) / 12, top = m.y + 232, ch = 110;
  hz.forEach((h, i) => {
    const v = h.temp === null ? 0 : hi > lo ? (h.temp - lo) / (hi - lo) : 0.5, cx = x + i * cw;
    c.fillStyle = css(heat(0.12 + 0.8 * v)); c.fillRect(cx + 2, top + ch * (1 - (0.25 + 0.75 * v)), cw - 4, ch * (0.25 + 0.75 * v));
    c.strokeStyle = css(mix(G, i === 0 ? 0.9 : 0.25)); c.strokeRect(cx + 2.5, top + 0.5, cw - 5, ch - 1);
    txt(c, h.temp === null ? '–' : `${Math.round(h.temp)}°`, cx + cw / 2, top - 4 + ch * (1 - (0.25 + 0.75 * v)) - 4, FA, 400, i === 0 ? TEXT : ANNOT, 'center');
    const rb = Math.min(1, h.rain / 100);
    c.fillStyle = css(mix(G, 0.15)); c.fillRect(cx + 2, top + ch + 8, cw - 4, 4);
    c.fillStyle = css(mix(WHITE, 0.3 + 0.6 * rb, G)); c.fillRect(cx + 2, top + ch + 8, (cw - 4) * rb, 4);
    plate(c, cx + 1, top + ch + 16, cw - 2, 16);
    txt(c, i === 0 ? 'now' : shortTime(h.at).replace(':00', ''), cx + cw / 2, top + ch + 28, 10, 400, i === 0 ? G : ANNOT, 'center');
  });
  const r = hz.slice(0, 6).find(h => h.rain >= 50);
  plate(c, x - 6, m.y + m.h - 36, m.w - 28, 24);
  txt(c, r ? `rain ${r.rain}% at ${shortTime(r.at)}` : 'no rain expected in the next 6h', x, m.y + m.h - 19, FA, 400, r ? G : ANNOT);
}

// ---- REG FILE: tasks as registers
function drawReg(c) {
  const m = MAC.reg, x = m.x + 20, xr = m.x + m.w - 20, list = TK || [];
  macroHead(c, m, tkStatus || (TK ? (list.length ? `${list.length} live` : 'all retired') : 'empty'));
  if (!TK) {
    plate(c, x - 6, m.y + 60, m.w - 28, 46);
    txt(c, S.showTasks ? 'no tasks: connect todoist or type a list' : 'power-gated: tasks are off on this screen', x, m.y + 78, 12, 400, mix(TEXT, 0.7));
    if (S.showTasks) txt(c, 'in setup', x, m.y + 98, FA, 400, ANNOT);
    return;
  }
  const n = list.length > 8 ? 7 : 8;
  list.slice(0, n).forEach((k, i) => {
    const y = m.y + 72 + i * 32;
    plate(c, x - 6, y - 16, m.w - 28, 26);
    txt(c, `r${i}`, x, y, FA, 400, ANNOT);
    c.fillStyle = css(k.over ? G : k.p === 4 ? mix(G, 0.55) : mix(G, 0.22)); c.fillRect(x + 34, y - 9, 10, 10);
    txt(c, fitText(c, k.t, 12, 400, xr - x - 60 - (k.over ? 60 : 0)), x + 56, y, 12, 400, k.over ? TEXT : mix(TEXT, 0.75));
    if (k.over) txt(c, 'overdue', xr, y, FA, 500, G, 'right');
  });
  if (list.length > 8) { const y = m.y + 72 + 7 * 32; plate(c, x - 6, y - 16, m.w - 28, 26); txt(c, `+${list.length - 7} more in memory`, x + 56, y, FA, 400, ANNOT); }
}

// ---- PMU: date, daylight, air
function drawPmu(c, d) {
  const m = MAC.pmu, x = m.x + 20, xr = m.x + m.w - 20, di = dateInfo(d);
  macroHead(c, m, `day ${di.doy}/${di.ylen} · week ${di.week}`);
  plate(c, x - 6, m.y + 52, m.w - 28, 66);
  txt(c, di.day, x, m.y + 88, 30, 500, TEXT);
  txt(c, di.date, x + measure(di.day, 30, 500)[0] + 12, m.y + 88, FL, 400, LABEL);
  txt(c, di.tz, x, m.y + 108, FA, 400, ANNOT);
  // the day as a power rail: 24h, daylight lit, now marked
  const wi = weatherInfo(), y = m.y + 150, w = xr - x;
  plate(c, x - 6, y - 18, m.w - 28, 74);
  txt(c, 'DAY RAIL', x, y - 4, FA, 500, LABEL);
  const t0 = +new Date(d.getFullYear(), d.getMonth(), d.getDate()), fx = ms => x + w * Math.min(1, Math.max(0, (ms - t0) / 864e5));
  c.fillStyle = css(mix(G, 0.1)); c.fillRect(x, y + 6, w, 14);
  if (wi && wi.ph) {
    const off = (WX.utc_offset_seconds || 0) * 1000;
    // daylight span for today, in local ms
    const v = wview(), rs = v.rises.map(r => +r - off), ss = v.sets.map(s => +s - off);
    const r0 = rs.find(r => r >= t0 && r < t0 + 864e5), s0 = ss.find(s => s >= t0 && s < t0 + 864e5);
    if (r0 && s0) { c.fillStyle = css(mix(G, 0.42)); c.fillRect(fx(r0), y + 6, fx(s0) - fx(r0), 14); }
    txt(c, wi.sun, xr, y - 4, FA, 400, ANNOT, 'right');
  }
  for (let h = 0; h <= 24; h += 6) { c.fillStyle = css(mix(TEXT, 0.4)); c.fillRect(x + w * h / 24, y + 22, 1, 5); txt(c, pad(h % 24), x + w * h / 24, y + 40, 10, 400, ANNOT, h === 0 ? 'left' : h === 24 ? 'right' : 'center'); }
  const nx = fx(nowMs());
  c.fillStyle = css(WHITE); c.fillRect(nx - 1, y + 2, 2, 22);
  // AQI as a 20-segment meter
  if (wi && wi.aqi != null) {
    const ay = m.y + 250;
    plate(c, x - 6, ay - 18, m.w - 28, 44);
    txt(c, 'AIR', x, ay - 4, FA, 500, LABEL);
    txt(c, `us aqi ${wi.aqi} · ${wi.aqiCat}`, xr, ay - 4, FA, 400, wi.aqi > 150 ? G : ANNOT, 'right');
    const n = Math.min(20, Math.ceil(wi.aqi / 25)), sw = w / 20;
    for (let i = 0; i < 20; i++) { c.fillStyle = css(i < n ? mix(G, 0.25 + 0.65 * i / 19) : mix(G, 0.08)); c.fillRect(x + i * sw + 1, ay + 6, sw - 3, 12); }
  }
}

// ---- CLK: rings and labels that change once a minute
function drawClkStatic(c, d) {
  const m = MAC.clk;
  macroHead(c, m, 'locked · jitter 0 ps');
  // loop-filter rings
  c.strokeStyle = css(mix(G, 0.13)); c.lineWidth = 1;
  for (const rr of [R0 - 14, RS + 16]) { c.beginPath(); c.arc(CC[0], CC[1], rr, 0, TAU); c.stroke(); }
  for (let k = 0; k < 12; k++) {
    const a = k * TAU / 12;
    c.beginPath(); c.moveTo(CC[0] + (RS + 16) * Math.sin(a), CC[1] - (RS + 16) * Math.cos(a)); c.lineTo(CC[0] + (RH - 18) * Math.sin(a), CC[1] - (RH - 18) * Math.cos(a)); c.stroke();
  }
  // seconds ring sites
  for (let k = 0; k < 60; k++) {
    const a = k * TAU / 60, x = CC[0] + RS * Math.sin(a), y = CC[1] - RS * Math.cos(a), big = k % 5 === 0;
    c.fillStyle = css(mix(G, k % 15 === 0 ? 0.5 : big ? 0.3 : 0.14));
    c.fillRect(x - (big ? 5 : 4), y - (big ? 5 : 4), big ? 10 : 8, big ? 10 : 8);
  }
  // hour ring: next 12h forecast, heat-coloured
  const hz = hourly(12), ts = hz.map(h => h.temp).filter(v => v !== null), lo = Math.min(...ts), hi = Math.max(...ts);
  const byHour = new Map(hz.map((h, i) => [new Date(h.at).getHours() % 12, [h, i]]));
  for (let k = 0; k < 12; k++) {
    const a = k * TAU / 12, x = CC[0] + RH * Math.sin(a), y = CC[1] - RH * Math.cos(a), e = byHour.get(k);
    const v = e && e[0].temp !== null ? (hi > lo ? (e[0].temp - lo) / (hi - lo) : 0.5) : null;
    c.fillStyle = css(v === null ? mix(G, 0.1) : heat(0.12 + 0.6 * v)); c.fillRect(x - 13, y - 13, 26, 26);
    if (k % 3 === 0) txt(c, String(k || 12), CC[0] + (RH + 27) * Math.sin(a), CC[1] - (RH + 27) * Math.cos(a) + 4, 10, 400, ANNOT, 'center');
    if (e && e[1] === 0) { c.strokeStyle = css(WHITE); c.lineWidth = 1; c.strokeRect(x - 16.5, y - 16.5, 33, 33); }
    if (e && e[0].rain >= 30) { c.fillStyle = css(mix(WHITE, 0.4 + 0.5 * e[0].rain / 100, G)); const rx = CC[0] + (RH - 30) * Math.sin(a), ry = CC[1] - (RH - 30) * Math.cos(a); c.fillRect(rx - 3, ry - 3, 6, 6); }
  }
  // hands: chains of flip-flops from R0 outward
  const am = d.getMinutes() * TAU / 60, ah = ((d.getHours() % 12) + d.getMinutes() / 60) * TAU / 12;
  for (const [a, r1, sz, col] of [[ah, RH - 44, 9, mix(G, 0.75)], [am, RS - 22, 7, G]]) {
    for (let r = R0; r <= r1; r += sz + 4) {
      const x = CC[0] + r * Math.sin(a), y = CC[1] - r * Math.cos(a), tip = r + sz + 4 > r1;
      c.fillStyle = css(tip ? WHITE : col); c.fillRect(x - sz / 2, y - sz / 2, sz, sz);
    }
  }
  c.globalCompositeOperation = 'lighter';
  for (const [a, r1] of [[ah, RH - 44], [am, RS - 22]]) glowDot(c, CC[0] + r1 * Math.sin(a), CC[1] - r1 * Math.cos(a), 26, 0.8);
  c.globalCompositeOperation = 'source-over';
  const mmx = ts.length ? ` · ${Math.round(lo)}° → ${Math.round(hi)}°` : '';
  txt(c, `hour ring · next 12h forecast${mmx}`, m.x + 20, m.y + m.h - 20, FA, 400, ANNOT);
}

// ---------------- per-frame ----------------
function headAng(t) {
  if (!dz.head) return null;
  const [a0, a1, t0] = dz.head, u = Math.min(1, Math.max(0, (t - t0) / 0.28));
  return a0 + (a1 - a0) * (1 - (1 - u) ** 3);
}
function drawLive(c, d, t) {
  const m = MAC.clk, tp = timeParts(d);
  // time
  const sz = 100, [adv, cap] = measure('0', sz, 300), s = `${tp.h}:${tp.m}`, w = s.length * adv;
  const x0 = CC[0] - w / 2, base = CC[1] + cap / 2 - 8;
  txt(c, tp.h, x0, base, sz, 300, TEXT);
  txt(c, ':', x0 + tp.h.length * adv, base, sz, 300, d.getSeconds() % 2 === 0 ? G : mix(G, 0.55));
  txt(c, tp.m, x0 + (tp.h.length + 1) * adv, base, sz, 300, TEXT);
  if (tp.ap) txt(c, tp.ap, x0 + w + 8, base - cap + 12, FL, 500, G);
  if (!S.snap) txt(c, ':' + tp.s, x0 + w + 8, base, FL, 400, LABEL);
  txt(c, 'CLK OUT', CC[0], base - cap - 26, FA, 500, mix(G, 0.8), 'center');
  // stopwatch + insight
  const y1 = base + 50, y2 = y1 + 24;
  HIT = [];
  if (!S.snap) {
    if (SW.state === 'reset') {
      const st = 'stopwatch · click to start', sw = measure(st, FA, 400)[0];
      txt(c, st, CC[0], y1, FA, 400, ANNOT, 'center'); HIT.push(['toggle', CC[0] - sw / 2 - 6, y1 - 14, sw + 12, 20]);
    } else {
      const run = swRunning(), e = swElapsed(), ds = swFmt(e, true), laps = SW.laps || [], dw = measure(ds, 22, 300)[0];
      txt(c, ds, CC[0], y1 + 2, 22, 300, run ? TEXT : LABEL, 'center');
      const lab = laps.length ? `lap ${laps.length}` : run ? 'running' : 'paused';
      txt(c, lab, CC[0] + dw / 2 + 10, y1, FA, 400, run ? G : ANNOT);
      const ctl = run ? 'lap' : 'reset', cw = measure(ctl, FA, 400)[0];
      txt(c, ctl, CC[0] - dw / 2 - 12, y1, FA, 500, mix(G, 0.75), 'right');
      HIT.push(['toggle', CC[0] - dw / 2 - 4, y1 - 22, dw + 8, 28], [ctl, CC[0] - dw / 2 - 18 - cw, y1 - 14, cw + 12, 20]);
    }
  }
  txt(c, insight(d), CC[0], S.snap ? y1 : y2, FA, 400, ANNOT, 'center');
  // cycle counter
  const cyc = d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds();
  txt(c, S.snap ? 'cycles/day 86,400' : `cycle ${cyc.toLocaleString('en-US')} / 86,400`, m.x + m.w - 20, m.y + m.h - 20, FA, 400, ANNOT, 'right');
  c.globalCompositeOperation = 'lighter';
  // seconds head + trail
  const head = headAng(t);
  if (head !== null) {
    for (let j = 0; j < 10; j++) {
      const a = head - j * TAU / 60, x = CC[0] + RS * Math.sin(a), y = CC[1] - RS * Math.cos(a), f = j === 0 ? 1 : 0.55 * Math.exp(-j / 2.5);
      c.fillStyle = css(mix(j === 0 ? WHITE : G, f, [0, 0, 0])); c.fillRect(x - 5, y - 5, 10, 10);
      if (j === 0) glowDot(c, x, y, 30, 0.9);
    }
  }
  // the clock edge running down the tree
  const u = t - dz.edge;
  if (u >= 0 && u < 0.78 && dz.tree) {
    for (const sg of dz.tree) {
      if (u < sg.t0) continue;
      const p = Math.min(1, (u - sg.t0) / (sg.t1 - sg.t0)), fade = u > sg.t1 ? Math.max(0, 1 - (u - sg.t1) / 0.2) : 1;
      if (fade <= 0) continue;
      const x2 = sg.a[0] + (sg.b[0] - sg.a[0]) * p, y2 = sg.a[1] + (sg.b[1] - sg.a[1]) * p;
      c.strokeStyle = css(mix(G, 0.3 * fade, [0, 0, 0])); c.lineWidth = sg.lv < 0 ? 6 : 3;
      c.beginPath(); c.moveTo(sg.a[0], sg.a[1]); c.lineTo(x2, y2); c.stroke();
      c.strokeStyle = css(mix(mix(WHITE, 0.4, G), 0.6 * fade, [0, 0, 0])); c.lineWidth = sg.lv < 0 ? 2 : 1;
      c.beginPath(); c.moveTo(sg.a[0], sg.a[1]); c.lineTo(x2, y2); c.stroke();
      if (p < 1) glowDot(c, x2, y2, 14, 0.7 * fade);
    }
    for (const l of dz.leaves) {
      const v = u < l.t ? 0 : Math.exp(-(u - l.t) / 0.15);
      if (v < 0.02) continue;
      c.fillStyle = css(mix(WHITE, v, [0, 0, 0])); c.fillRect(l.x - 3, l.y - 3, 6, 6);
      glowDot(c, l.x, l.y, 18, v * 0.8);
    }
    glowDot(c, PIN[0], PIN[1], 40, Math.max(0, 1 - u / 0.3));
  }
  c.globalCompositeOperation = 'source-over';
}

function draw(t) {
  const d = new Date(nowMs());
  const key = `${d.getHours()}:${d.getMinutes()}|${DATA_VER}|${S.clock24}|${cv.width}x${cv.height}`;
  if (key !== dz.key || !dz.base) { dz.key = key; buildBase(d); }
  screen(ctx); ctx.drawImage(dz.base, 0, 0, W, H);
  design(ctx);
  drawLive(ctx, d, t);
}

Object.assign(TH, {
  views: [[0, 0, 1920, 1080], [1126, 72, 718, 868], [62, 72, 1072, 950]],   // full, clock block, the four macros
  vignette: true,
  build: buildTree,
  caches() { dz.base = null; dz.key = ''; },
  tick(d, t) {
    const s = d.getSeconds();
    if (s === dz.sec) return;
    dz.sec = s;
    const to = s * TAU / 60;
    if (S.snap) dz.head = null;
    else if (!dz.head || S.motion !== 0) dz.head = [to, to, t - 1];
    else { const cur = headAng(t), a1 = dz.head[1] + ((((to - dz.head[1]) % TAU) + TAU) % TAU); dz.head = [cur, a1, t]; }
    const every = S.motion === 0 ? 1 : S.motion === 1 ? 5 : 0;
    if (every && !S.snap && s % every === 0) dz.edge = t;
  },
  busy: t => t < dz.edge + 0.78 || (dz.head && t < dz.head[2] + 0.28),
  draw,
});
