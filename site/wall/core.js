'use strict';
// Tilewall core: settings, time, weather, agenda/tasks, stopwatch, canvas, draw loop.
// A theme (themes/<name>.js) fills TH: build, apply(what), caches, tick(d,t), step(t), busy(t), draw(t), weather(d,t).
const TH = {};
const THEMES = ['gemm', 'attn', 'die', 'descent'];
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
};
const TAU = Math.PI * 2;
const Q = new URLSearchParams(location.search);

// ---------------- settings ----------------
const SITE = 'https://tilewall-app.vercel.app';          // replaced by build.sh
const HELPER = 'http://127.0.0.1:47811';                // the local helper (helper/): private mode
// served by the helper or the site: same origin. From file:// (Lively zip): the site, or the helper if asked (#api=local)
const API = /^https?:$/.test(location.protocol) ? location.origin
  : new URLSearchParams(location.hash.slice(1)).get('api') === 'local' || localStorage.getItem('tw.api') === 'local' ? HELPER : SITE;
const DEFAULTS = {
  accent: '#76b900', clock24: false, city: '', units: 0, motion: 0, matrixLive: true,
  showWeather: true, view: 0, fit: 0, nightDim: true, brightness: 100,
  tagline: 'make it fast. profile it. ship it.', subline: 'registers → shared → L2 → HBM',
  ics: [], todoist: '', tasks: '', demo: false, snap: false, theme: '', showAgenda: true, showTasks: true, wxfake: false,
};
const S = { ...DEFAULTS };
const DEFAULT_SUB = DEFAULTS.subline;
// #accent=00b4ff&c24=1&city=delhi&units=f&motion=calm|still&live=0&wx=0&view=clock|matrix&fit=fill
// &dim=0&bri=80&tag=...&sub=...&ics=<url>(repeat)&td=<todoist token>&tasks=a%0Ab&demo=1&snap=1
function readParams() {
  const h = new URLSearchParams(location.hash.slice(1));
  for (const [k, v] of Q) if (!h.has(k)) h.append(k, v);
  const n = { ...DEFAULTS };
  const b = (k, d) => h.has(k) ? h.get(k) !== '0' : d;
  if (h.get('accent')) n.accent = '#' + h.get('accent').replace('#', '');
  n.clock24 = b('c24', false);
  n.city = h.get('city') || '';
  n.units = h.get('units') === 'f' ? 1 : 0;
  n.motion = { calm: 1, still: 2 }[h.get('motion')] || 0;
  n.matrixLive = b('live', true);
  n.showWeather = b('wx', true);
  n.view = { clock: 1, matrix: 2, 1: 1, 2: 2 }[h.get('view')] || 0;
  n.fit = h.get('fit') === 'fill' ? 1 : 0;
  n.nightDim = b('dim', true);
  if (h.get('bri')) n.brightness = Math.min(100, Math.max(20, +h.get('bri') || 100));
  if (h.has('tag')) n.tagline = h.get('tag');
  if (h.has('sub')) n.subline = h.get('sub');
  n.ics = h.getAll('ics').filter(Boolean).slice(0, 4);
  n.todoist = h.get('td') || '';
  n.tasks = h.get('tasks') || '';
  n.demo = b('demo', false);
  n.snap = b('snap', false);
  n.showAgenda = b('ag', true);      // per screen: a second monitor can leave these out
  n.showTasks = b('tk', true);
  n.wxfake = b('wxfake', false);    // sample weather (screenshots, the promo video)
  n.theme = THEMES.includes(h.get('theme')) ? h.get('theme') : '';
  if (n.snap) { n.motion = 2; n.matrixLive = false; }
  return n;
}
Object.assign(S, readParams());
const HAS_PARAMS = location.hash.length > 1 || location.search.length > 1;
// the link's #theme wins; Lively has no link, so its dropdown choice is kept in localStorage
const themeOf = n => n.theme || (THEMES.includes(store.get('tw.theme')) ? store.get('tw.theme') : 'gemm');
const THEME = themeOf(S);
const FL = 14, FA = 11;            // label / annotation text sizes
let NIGHT = false, HIT = [], DATA_VER = 0;   // DATA_VER bumps whenever weather/agenda/tasks change       // night dimming; clickable regions [action, x, y, w, h] in design units

// ---------------- colours ----------------
const BG = [11, 15, 12], OUT = [34, 46, 36], LABEL = [142, 146, 141], ANNOT = [131, 135, 130], TEXT = [230, 234, 228];
const LV = [0.059, 0.076, 0.094, 0.135];
let G = [118, 185, 0];
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const mix = (c, a, b = BG) => [0, 1, 2].map(i => Math.round(b[i] + (c[i] - b[i]) * a));
const css = c => `rgb(${c[0]},${c[1]},${c[2]})`;
const smooth = (a, b, x) => { const u = Math.min(1, Math.max(0, (x - a) / (b - a))); return u * u * (3 - 2 * u); };
const pad = n => String(n).padStart(2, '0');
function rng(seed) {                    // mulberry32: same pattern every time
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// ---------------- time (?at=2026-12-13T10:08:37 freezes the start, for screenshots) ----------------
const T_OFF = Q.get('at') ? Date.parse(Q.get('at')) - Date.now() : 0;
const nowMs = () => Date.now() + T_OFF;
const tsec = () => performance.now() / 1000;

// ---------------- tiles ----------------
class Tiles {
  constructor(xy, size, seed, opt = {}) {
    const r = rng(seed);
    this.xy = xy; this.size = size; this.glow = opt.glow !== false; this.ghost = !!opt.ghost;
    this.base = xy.map(() => this.ghost ? 0 : opt.base ? opt.base(r) : (r() < 0.12 ? LV[3] : LV[Math.floor(r() * 3)]));
    this.v = xy.map(() => 0);
    this.anims = new Map();
    this.outline = new Set();
  }
  lvl(i, L) { const b = this.base[i]; return Math.max(0, (L - b) / (1 - b)); }   // brightness level -> v
  place(t, i, segs) {                  // segs: [delay, duration, target v], chained
    let ta = t, va = this.v[i]; const out = [];
    for (const [d, dur, tg] of segs) { ta += d; out.push([ta, ta + dur, va, tg]); ta += dur; va = tg; }
    this.anims.set(i, out);
  }
  set(i, v) { this.anims.delete(i); this.v[i] = v; }
  step(t) {
    for (const [i, segs] of this.anims) {
      let v = this.v[i];
      while (segs.length && t >= segs[0][1]) v = segs.shift()[3];
      if (segs.length && t >= segs[0][0]) {
        const [a, b, va, vb] = segs[0]; const u = (t - a) / (b - a);
        v = va + (vb - va) * (1 - (1 - u) ** 2);
      }
      if (!segs.length) this.anims.delete(i);
      this.v[i] = v;
    }
  }
}

function paintTile(ctx, g, i, v) {
  const c = g.size, [x, y] = g.xy[i], b = g.base[i];
  const fill = mix(G, b + (1 - b) * v);
  const k = g.ghost ? Math.min(1, v * 3) : 1;
  ctx.fillStyle = css(mix(mix(OUT, 0.5, fill), k)); ctx.fillRect(x + 1, y + 1, c - 1, c - 1);
  ctx.fillStyle = css(fill); ctx.fillRect(x + 2, y + 2, c - 3, c - 3);
  ctx.fillStyle = css(mix(mix(OUT, 0.5), k));
  ctx.fillRect(x + c - 1, y + 1, 1, c - 1); ctx.fillRect(x + 1, y + c - 1, c - 2, 1);
}

// ---------------- canvas + view ----------------
const cv = document.getElementById('c');
const ctx = cv.getContext('2d');
let DPR = 1, W = 1920, H = 1080, SC = 1, OX = 0, OY = 0;
const meas = document.createElement('canvas').getContext('2d');
const font = (size, w) => `${w} ${size}px JBM, Consolas, "Courier New", monospace`;
function measure(s, size, w) { meas.font = font(size, w); const m = meas.measureText(s); return [m.width, m.actualBoundingBoxAscent]; }

function setupCanvas() {
  DPR = window.devicePixelRatio || 1;
  W = window.innerWidth; H = window.innerHeight;
  cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
  const V = TH.views || [[0, 0, 1920, 1080]], [vx, vy, vw, vh] = V[S.view] || V[0];
  SC = (S.fit ? Math.max : Math.min)(W / vw, H / vh);
  OX = (W - vw * SC) / 2 - vx * SC; OY = (H - vh * SC) / 2 - vy * SC;
}
const design = c => c.setTransform(SC * DPR, 0, 0, SC * DPR, OX * DPR, OY * DPR);
const screen = c => c.setTransform(DPR, 0, 0, DPR, 0, 0);

// ---------------- weather (Open-Meteo, no key) ----------------
const WMO = {0: 'clear', 1: 'mainly clear', 2: 'partly cloudy', 3: 'overcast', 45: 'fog', 48: 'rime fog',
  51: 'light drizzle', 53: 'drizzle', 55: 'dense drizzle', 56: 'freezing drizzle', 57: 'freezing drizzle',
  61: 'light rain', 63: 'rain', 65: 'heavy rain', 66: 'freezing rain', 67: 'freezing rain',
  71: 'light snow', 73: 'snow', 75: 'heavy snow', 77: 'snow grains', 80: 'rain showers',
  81: 'rain showers', 82: 'violent showers', 85: 'snow showers', 86: 'snow showers',
  95: 'thunderstorm', 96: 'thunderstorm, hail', 99: 'thunderstorm, hail'};
let WX = null, wxTimer = null, wxStatus = 'waiting';
async function getJSON(url) {
  const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 15000);
  try { const r = await fetch(url, { signal: ctl.signal }); if (!r.ok) throw new Error(r.status); return await r.json(); }
  finally { clearTimeout(tm); }
}
async function locate() {
  const q = (S.city || '').trim();
  const ll = q.match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
  if (ll) return { lat: +ll[1], lon: +ll[2], name: `${(+ll[1]).toFixed(2)}, ${(+ll[2]).toFixed(2)}` };
  if (q) {
    const key = 'gemm.geo.' + q.toLowerCase(), hit = store.get(key);
    if (hit) return hit;
    const j = await getJSON(`https://geocoding-api.open-meteo.com/v1/search?count=1&language=en&format=json&name=${encodeURIComponent(q)}`);
    if (!j.results || !j.results.length) { wxStatus = `city "${q}" not found`; throw new Error('city'); }
    const r = j.results[0], loc = { lat: r.latitude, lon: r.longitude, name: r.name.toLowerCase() };
    store.set(key, loc); return loc;
  }
  const c = store.get('gemm.iploc');
  if (c && Date.now() - c.at < 7 * 864e5) return c;
  let loc;
  try { const j = await getJSON('https://ipinfo.io/json'); const [a, b] = j.loc.split(',').map(Number); loc = { lat: a, lon: b, name: (j.city || '').toLowerCase() }; }
  catch (e) { const j = await getJSON('https://ipapi.co/json/'); loc = { lat: j.latitude, lon: j.longitude, name: (j.city || '').toLowerCase() }; }
  loc.at = Date.now(); store.set('gemm.iploc', loc); return loc;
}
async function fetchWeather() {
  if (!S.showWeather) return;
  const unit = S.units ? 'fahrenheit' : 'celsius';
  try {
    const loc = await locate();
    const q = `latitude=${loc.lat}&longitude=${loc.lon}&timezone=auto`;
    const data = await getJSON(`https://api.open-meteo.com/v1/forecast?${q}` +
      '&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m,wind_direction_10m,is_day' +
      `&hourly=temperature_2m,precipitation_probability&daily=sunrise,sunset&past_days=1&forecast_days=3&temperature_unit=${unit}&wind_speed_unit=kmh`);
    try { data.air = (await getJSON(`https://air-quality-api.open-meteo.com/v1/air-quality?${q}&current=us_aqi,pm2_5`)).current; }
    catch (e) { data.air = WX && WX.air; }
    data.loc = loc; data.fetched_at = Date.now(); data.unit = unit; data.q = (S.city || '').trim().toLowerCase();
    store.set('gemm.wx', data);
    WX = data; WX.offline = false; wxStatus = ''; DATA_VER++;
  } catch (e) {
    const old = store.get('gemm.wx');
    if (old && old.unit === unit && old.q === (S.city || '').trim().toLowerCase()) { WX = old; WX.offline = true; }
    if (wxStatus === 'waiting' || wxStatus === '') wxStatus = 'offline';
    DATA_VER++;
  }
  themeWeather();
  needDraw = true; kick();
}
const themeWeather = () => { if (TH.weather && built) TH.weather(new Date(nowMs()), tsec(), false); };
// a plausible warm day, in local time: for screenshots and the promo, so the weather matches the frozen clock
function fakeWeather() {
  const n = new Date(nowMs()), off = -n.getTimezoneOffset() * 60, iso = d => isoKey(new Date(+d + off * 1000));
  const d0 = new Date(n.getFullYear(), n.getMonth(), n.getDate() - 1), time = [], temp = [], rain = [];
  for (let i = 0; i < 96; i++) {
    const t = new Date(+d0 + i * 36e5), h = t.getHours();
    time.push(iso(t));
    temp.push(Math.round((24 + 6 * Math.sin((h - 9) / 24 * TAU)) * 10) / 10);
    rain.push(h === 16 || h === 17 ? 60 : h === 15 || h === 18 ? 30 : 5);
  }
  const at = (dd, h, m) => iso(new Date(n.getFullYear(), n.getMonth(), n.getDate() + dd, h, m)).slice(0, 14) + pad(m);
  const h = n.getHours() + n.getMinutes() / 60;
  return {
    current: { temperature_2m: Math.round(24 + 6 * Math.sin((h - 9) / 24 * TAU)), apparent_temperature: Math.round(25 + 6 * Math.sin((h - 9) / 24 * TAU)),
      relative_humidity_2m: 58, weather_code: 2, wind_speed_10m: 11, wind_direction_10m: 120, is_day: h > 6.6 && h < 17.9 ? 1 : 0 },
    hourly: { time, temperature_2m: temp, precipitation_probability: rain },
    daily: { sunrise: [-1, 0, 1, 2].map(dd => at(dd, 6, 38)), sunset: [-1, 0, 1, 2].map(dd => at(dd, 17, 56)) },
    utc_offset_seconds: off, air: { us_aqi: 82, pm2_5: 26 }, loc: { name: (S.city || 'bengaluru').toLowerCase() },
    fetched_at: nowMs(), unit: 'celsius', q: '', offline: false,
  };
}
function restartWeather() {
  clearInterval(wxTimer); WX = null; wxStatus = 'waiting'; DATA_VER++;
  if (S.wxfake && S.showWeather) { WX = fakeWeather(); wxStatus = ''; themeWeather(); wxTimer = setInterval(() => { WX = fakeWeather(); DATA_VER++; }, 15 * 60 * 1000); return; }
  if (!S.showWeather) { themeWeather(); return; }
  const old = store.get('gemm.wx');
  if (old && old.unit === (S.units ? 'fahrenheit' : 'celsius') && old.q === (S.city || '').trim().toLowerCase()) WX = old;
  fetchWeather();
  wxTimer = setInterval(fetchWeather, 15 * 60 * 1000);
}
const isoKey = d => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(d.getUTCHours())}:00`;
const parseLoc = s => new Date(s + 'Z');            // location-local times as fake-UTC dates
const hm = d => `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
function wview() {
  const w = WX;
  if (!S.showWeather || !w || !w.current) return null;
  const loc = new Date(nowMs() + (w.utc_offset_seconds || 0) * 1000);
  const times = w.hourly.time, i0 = times.indexOf(isoKey(loc));
  const v = { loc, hours: [], temps: [], rain: [], rises: w.daily.sunrise.map(parseLoc), sets: w.daily.sunset.map(parseLoc) };
  if (i0 >= 0) {
    v.hours = times.slice(i0, i0 + 12).map(parseLoc);
    v.temps = w.hourly.temperature_2m.slice(i0, i0 + 12);
    v.rain = w.hourly.precipitation_probability.slice(i0, i0 + 12);
  }
  return v;
}
function sunPhase(v) {
  const ev = [...v.rises.map(d => [d, 'rise']), ...v.sets.map(d => [d, 'set'])].sort((a, b) => a[0] - b[0]);
  const prev = ev.filter(e => e[0] <= v.loc), next = ev.filter(e => e[0] > v.loc);
  if (!prev.length || !next.length) return null;
  const a = prev[prev.length - 1], b = next[0];
  return { day: a[1] === 'rise', start: a[0], end: b[0], frac: (v.loc - a[0]) / Math.max(1, b[0] - a[0]), left: b[0] - v.loc };
}

function insight(d) {
  const soon = upcoming().find(e => !e.ad && e.s > nowMs() && e.s - nowMs() <= 30 * 60000);
  if (soon) return `${fitText(meas, soon.t, FA, 400, 200)} in ${Math.max(1, Math.round((soon.s - nowMs()) / 60000))}m`;
  const v = wview(), w = WX || {};
  const day = d.toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase();
  if (!v) return wxStatus && S.showWeather ? `${day} · ${wxStatus}` : `${day} · ${d.getDate()} ${d.toLocaleDateString('en-US', { month: 'short' }).toLowerCase()}`;
  for (let i = 0; i < Math.min(6, v.hours.length); i++) {
    const p = v.rain[i];
    if (p != null && p >= 50) return v.hours[i].getUTCHours() === v.loc.getUTCHours() ? `rain ${p}% this hour` : `rain ${p}% at ${hm(v.hours[i])}`;
  }
  const ph = sunPhase(v);
  if (ph && ph.left <= 90 * 60000) { const m = Math.floor(ph.left / 60000);
    return `${ph.day ? 'sunset' : 'sunrise'} in ${m >= 60 ? `${Math.floor(m / 60)}h${pad(m % 60)}m` : `${m}m`}`; }
  const aqi = (w.air || {}).us_aqi;
  if (aqi != null && aqi > 200) return `air very unhealthy · aqi ${aqi}`;
  if (v.temps.length && v.temps[0] != null)
    for (let i = 1; i < Math.min(7, v.temps.length); i++) {
      const x = v.temps[i];
      if (x != null && Math.abs(x - v.temps[0]) >= 5) return `${x > v.temps[0] ? 'warming' : 'cooling'} to ${Math.round(x)}° by ${hm(v.hours[i])}`;
    }
  if (aqi != null && aqi > 150) return `air unhealthy · aqi ${aqi}`;
  return `${Math.round(w.current.temperature_2m)}° · ${WMO[w.current.weather_code] || '—'}`;
}

// ---------------- agenda (any iCal link, via /api/ics) + tasks (Todoist via /api/todoist, or a plain list) ----------------
let AG = null, agStatus = '', TK = null, tkStatus = '', agTimer = null, demoBase = null;
const localDate = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
function demoData() {
  const n = demoBase = demoBase || nowMs(), m = 60000, d0 = new Date(n);
  const at = (dd, h, mi) => { const d = new Date(d0); d.setDate(d.getDate() + dd); d.setHours(h, mi, 0, 0); return +d; };
  AG = [
    { t: 'standup', s: n - 20 * m, e: n + 25 * m },
    { t: 'CUDA reading group', s: n + 70 * m, e: n + 130 * m },
    { t: 'gym', s: n + 190 * m, e: n + 250 * m },
    { t: '1:1 with mentor', s: at(1, 10, 30), e: at(1, 11, 0) },
    { t: 'ship tilewall v2', s: at(1, 16, 0), e: at(1, 17, 0) },
    { t: 'hackathon', ad: true, s: at(2, 0, 0), e: at(3, 0, 0) },
  ];
  TK = [{ t: 'profile the softmax kernel', over: true }, { t: 'read the FlashAttention-2 paper', p: 4 },
    { t: '2 graph problems (DSA)' }, { t: 'reply to recruiter' }, { t: 'clean desk' }, { t: 'call home' }];
  agStatus = tkStatus = '';
}
async function postJSON(path, body) {
  const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 20000);
  try {
    const r = await fetch(API + path, { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'text/plain' }, signal: ctl.signal });
    const j = await r.json(); if (!r.ok) throw new Error(j.error || r.status); return j;
  } finally { clearTimeout(tm); }
}
async function fetchAgenda() {
  if (S.demo) { demoData(); widgetsOff(); DATA_VER++; needDraw = true; kick(); return; }
  const q = S.ics.join(' ');
  if (S.ics.length && S.showAgenda) {
    try {
      const j = await postJSON('/api/ics', { urls: S.ics });
      if (j.raw) j.events = await expandHere(j.raw);       // the local helper sends the files; expand them here
      AG = j.events.map(e => e.allDay ? { t: e.title, ad: true, s: +localDate(e.start), e: +localDate(e.end) }
        : { t: e.title, s: Date.parse(e.start), e: Date.parse(e.end) });
      agStatus = j.errors && j.errors.length && !j.events.length ? 'calendar error' : '';
      store.set('tw.ag', { q, AG });
    } catch (e) {
      const c = store.get('tw.ag');
      if (c && c.q === q) { AG = c.AG; agStatus = 'offline'; } else { AG = null; agStatus = 'calendar error'; }
      retrySoon();
    }
  } else { AG = null; agStatus = ''; }
  const local = S.tasks.split(/\n|;/).map(x => x.trim()).filter(Boolean).map(t => ({ t }));
  let remote = [];
  if (S.todoist && S.showTasks) {
    try {
      remote = (await postJSON('/api/todoist', { token: S.todoist, today: (d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`)(new Date(nowMs())) })).tasks.map(x => ({ t: x.content, p: x.priority, over: x.overdue }));
      tkStatus = ''; store.set('tw.tk', remote);
    } catch (e) { remote = store.get('tw.tk') || []; tkStatus = 'todoist error'; retrySoon(); }
  } else tkStatus = '';
  TK = (S.todoist || local.length) ? [...remote, ...local] : null;
  widgetsOff();
  DATA_VER++; needDraw = true; kick();
}
// after a failed fetch (offline at login, the helper still starting) try again in 30 s, not 10 min
let retryT = null;
function retrySoon() { if (!retryT) retryT = setTimeout(() => { retryT = null; fetchAgenda(); }, 30000); }
let icsLib = null;
function expandHere(raw) {
  icsLib = icsLib || new Promise((ok, no) => {
    const sc = document.createElement('script'); sc.src = 'ical-local.js'; sc.onload = ok; sc.onerror = no; document.head.append(sc);
  });
  return icsLib.then(() => {
    const n = Date.now();
    return window.TW_ICS.expand(raw, n - 12 * 36e5, n + 7 * 864e5).sort((a, b) => (a.start < b.start ? -1 : 1)).slice(0, 80);
  });
}
function widgetsOff() {
  if (!S.showAgenda) { AG = null; agStatus = ''; }
  if (!S.showTasks) { TK = null; tkStatus = ''; }
}
function restartAgenda() {
  clearInterval(agTimer); AG = TK = null; agStatus = tkStatus = ''; demoBase = null;
  fetchAgenda(); agTimer = setInterval(fetchAgenda, 10 * 60 * 1000);
}
function txt(c, s, x, y, size, w, color, align = 'left') {
  c.font = font(size, w); c.fillStyle = css(color); c.textAlign = align; c.fillText(s, x, y); c.textAlign = 'left';
}
function fitText(c, s, size, w, maxW) {
  c.font = font(size, w);
  if (c.measureText(s).width <= maxW) return s;
  while (s.length > 1 && c.measureText(s + '…').width > maxW) s = s.slice(0, -1);
  return s.trimEnd() + '…';
}

function adhocTile(c, x, y, size, L, glows) {        // one tile outside the fixed groups
  paintTile(c, { size, xy: [[x, y]], base: [L], ghost: false }, 0, 0);
  if (L >= 0.55) glows.push([x, y, size, smooth(0.55, 0.8, L)]);
}
const shortTime = ms => { const d = new Date(ms);
  return S.clock24 ? `${pad(d.getHours())}:${pad(d.getMinutes())}` : `${d.getHours() % 12 || 12}:${pad(d.getMinutes())}${d.getHours() < 12 ? 'a' : 'p'}`; };

function upcoming() { const now = nowMs(); return (AG || []).filter(e => e.e > now).sort((a, b) => a.s - b.s); }

// ---------------- stopwatch (click it, or use the buttons in Lively) ----------------
let SW = store.get('gemm.sw') || { state: 'reset' };
const swRunning = () => SW.state === 'running';
const swElapsed = () => Math.max(0, (SW.elapsed || 0) + (swRunning() ? (nowMs() - SW.since) / 1000 : 0));
const swFmt = (e, tenths) => e >= 3600 ? `${Math.floor(e / 3600)}:${pad(Math.floor(e % 3600 / 60))}:${pad(Math.floor(e % 60))}`
  : `${Math.floor(e / 60)}:${pad(Math.floor(e % 60))}` + (tenths ? `.${Math.floor(e * 10) % 10}` : '');
function swAction(a) {
  if (a === 'toggle') {
    if (swRunning()) SW = { ...SW, state: 'paused', elapsed: swElapsed(), since: null };
    else SW = { ...SW, state: 'running', since: nowMs(), elapsed: SW.state === 'reset' ? 0 : SW.elapsed || 0, laps: SW.state === 'reset' ? [] : SW.laps || [] };
  } else if (a === 'lap' && swRunning()) SW = { ...SW, laps: [...(SW.laps || []), swElapsed()] };
  else if (a === 'reset') SW = { state: 'reset' };
  store.set('gemm.sw', SW);
  needDraw = true; kick();
}

// ---------------- caches: static layer, glow sprites, vignette ----------------
let vigCv = null, built = false;
const sprites = new Map();
function sprite(size) {
  if (sprites.has(size)) return sprites.get(size);
  const m = 24, k = SC * DPR, c = document.createElement('canvas');
  c.width = c.height = Math.ceil((size + 2 * m) * k);
  const g = c.getContext('2d'); g.scale(k, k);
  g.filter = `blur(${8 * k}px)`; g.fillStyle = css(mix(G, 0.45, [0, 0, 0])); g.fillRect(m, m, size, size);
  const s = { c, m }; sprites.set(size, s); return s;
}

// ---------------- loop: draws only when something changes ----------------
let rafOn = false, needDraw = true, lastDraw = 0, PAUSED = false;
// a page that embeds the wall (the site's demos) can pause it while it is off screen: frame.contentWindow.TW_PAUSE(true)
window.TW_PAUSE = p => { PAUSED = !!p; if (!PAUSED) { needDraw = true; kick(); } };
function kick() { if (!rafOn) { rafOn = true; requestAnimationFrame(frame); } }
function frame(ts) {
  rafOn = false;
  if (!built || PAUSED) return;
  const t = tsec(), busy = TH.busy(t), sw = swRunning();
  const gap = busy ? (S.motion === 0 ? (Q.get('fps') === '60' ? 16 : 33) : 66) : 100;   // ?fps=60 for the promo render
  if (needDraw || ((busy || sw) && ts - lastDraw >= gap - 4)) {
    needDraw = false; lastDraw = ts;
    if (TH.step) TH.step(t); TH.draw(t); finish();
  }
  if (TH.busy(tsec()) || sw) kick();
}
function tick() {
  const d = new Date(nowMs());
  NIGHT = S.nightDim && d.getHours() >= 1 && d.getHours() < 6;
  TH.tick(d, tsec());
}
function onSecond() {
  if (built && !document.hidden && !PAUSED) { tick(); needDraw = true; kick(); }
  setTimeout(onSecond, 1000 - nowMs() % 1000 + 8);
}

// ---------------- clicks (Lively passes mouse clicks on empty desktop) ----------------
cv.addEventListener('pointerdown', e => {
  const x = (e.clientX - OX) / SC, y = (e.clientY - OY) / SC;
  for (const [a, hx, hy, hw, hh] of HIT) if (x >= hx && x <= hx + hw && y >= hy && y <= hy + hh) { swAction(a); return; }
});

// ---------------- apply settings ----------------
let applyTimer = null;
function applySoon(what) { applySoon.w = applySoon.w || new Set(); applySoon.w.add(what); clearTimeout(applyTimer); applyTimer = setTimeout(applyNow, 60); }
function applyNow() {
  const w = applySoon.w || new Set(); applySoon.w = new Set();
  if (!ready) return;
  G = hex(/^#[0-9a-f]{6}$/i.test(S.accent) ? S.accent : '#76b900');
  setupCanvas();
  if (TH.apply) TH.apply(w);
  if (w.has('weather')) restartWeather();
  if (w.has('agenda')) restartAgenda();
  sprites.clear(); buildVignette(); TH.caches();
  tick();
  needDraw = true; kick();
}
// Lively calls this for every setting on load and whenever you change one in "Customise".
function livelyPropertyListener(name, val) {
  switch (name) {
    case 'accent': S.accent = String(val).slice(0, 7); break;
    case 'clock24': S.clock24 = !!val; break;
    case 'city': if (S.city === val) return; S.city = val; applySoon('weather'); return;
    case 'units': if (S.units === +val) return; S.units = +val; applySoon('weather'); return;
    case 'showWeather': S.showWeather = !!val; applySoon('weather'); return;
    case 'motion': if (S.motion === +val) return; S.motion = +val; applySoon('motion'); return;
    case 'matrixLive': if (S.matrixLive === !!val) return; S.matrixLive = !!val; applySoon('matrix'); return;
    case 'view': S.view = +val; break;
    case 'fit': S.fit = +val; break;
    case 'nightDim': S.nightDim = !!val; break;
    case 'brightness': S.brightness = +val; break;
    case 'tagline': S.tagline = String(val); break;
    case 'subline': S.subline = String(val); break;
    case 'swToggle': swAction('toggle'); return;
    case 'swLap': swAction('lap'); return;
    case 'swReset': swAction('reset'); return;
    case 'ics': S.ics = String(val).split(/\s+/).filter(Boolean).slice(0, 4); applySoon('agenda'); return;
    case 'todoist': S.todoist = String(val).trim(); applySoon('agenda'); return;
    case 'tasks': S.tasks = String(val); applySoon('agenda'); return;
    case 'theme': {
      const nm = THEMES[+val] || 'gemm';
      if (nm !== THEME && !S.theme) { store.set('tw.theme', nm); location.reload(); }
      return;
    }
    case 'showAgenda': S.showAgenda = !!val; applySoon('agenda'); return;
    case 'showTasks': S.showTasks = !!val; applySoon('agenda'); return;
    case 'privateMode': {
      const want = val ? 'local' : '';
      if (want !== (localStorage.getItem('tw.api') || '')) { localStorage.setItem('tw.api', want); location.reload(); }
      return;
    }
    case 'refreshWeather': store.set('gemm.iploc', null); applySoon('weather'); return;
    default: return;
  }
  applySoon('look');
}
window.livelyPropertyListener = livelyPropertyListener;
// /setup changes the fragment of its preview: re-read it, restart only what changed
window.addEventListener('hashchange', () => {
  const n = readParams(), o = { ...S };
  if (themeOf(n) !== THEME) { location.reload(); return; }
  Object.assign(S, n);
  const ch = ks => ks.some(k => JSON.stringify(o[k]) !== JSON.stringify(n[k]));
  if (ch(['city', 'units', 'showWeather', 'wxfake'])) applySoon('weather');
  if (ch(['motion', 'snap'])) applySoon('motion');
  if (ch(['matrixLive'])) applySoon('matrix');
  if (ch(['ics', 'todoist', 'tasks', 'demo', 'showAgenda', 'showTasks'])) applySoon('agenda');
  applySoon('look');
});

// ---------------- start ----------------
let ready = false;
window.addEventListener('resize', () => applySoon('look'));
document.addEventListener('visibilitychange', () => { if (!document.hidden) { needDraw = true; kick(); } });
// the theme's script is loaded after this file; then we start
function boot() {
  Promise.all([300, 400, 500].map(w => document.fonts.load(font(20, w)))).catch(() => {}).then(() => {
    ready = true;
    G = hex(/^#[0-9a-f]{6}$/i.test(S.accent) ? S.accent : '#76b900');
    TH.build();
    setupCanvas();
    if (TH.apply) TH.apply(new Set(['motion', 'matrix']));
    buildVignette(); TH.caches();
    built = true;
    restartWeather();
    restartAgenda();
    tick();
    needDraw = true; kick();
    requestAnimationFrame(() => requestAnimationFrame(() => { window.TW_READY = true; }));   // first frame is on screen
    onSecond();
  });
}
const thScript = document.createElement('script');
thScript.src = `themes/${THEME}.js`;
thScript.onload = boot;
document.body.appendChild(thScript);

// soft dark corners, like the original wallpaper
function buildVignette() {
  vigCv = document.createElement('canvas'); vigCv.width = cv.width; vigCv.height = cv.height;
  const v = vigCv.getContext('2d');
  const w = cv.width, h = cv.height, rx = 0.75 * w, sig = w / 8;
  v.translate(w / 2, h / 2); v.scale(1, (0.85 * h) / rx);
  const gr = v.createRadialGradient(0, 0, 0, 0, 0, rx + 3 * sig);
  for (let s = 0; s <= 24; s++) {
    const d = (s / 24) * (rx + 3 * sig), z = (rx - d) / sig;
    const phi = 0.5 * (1 + Math.tanh(0.8 * z * (1 + 0.044715 * z * z) * 1.0));   // ~normal CDF
    gr.addColorStop(s / 24, `rgba(5,7,6,${(1 - phi).toFixed(3)})`);
  }
  v.fillStyle = gr; v.fillRect(-w, -h * 3, w * 2, h * 6);
}
// every theme ends its frame here: vignette, brightness, night dimming
function finish() {
  screen(ctx);
  // a companion layout (clock only, matrix only...): fade whatever lies outside it
  const V = TH.views || [[0, 0, 1920, 1080]];
  if (S.view && V[S.view]) {
    const [vx, vy, vw, vh] = V[S.view], x = OX + vx * SC, y = OY + vy * SC, w = vw * SC, h = vh * SC, f = 36 * SC;
    for (let i = 0; i < 8; i++) {
      const k = (i + 1) / 8, inset = f * (1 - k);
      ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.rect(x - inset, y - inset, w + 2 * inset, h + 2 * inset);
      ctx.fillStyle = "rgba(9,12,10,0.24)"; ctx.fill('evenodd');
    }
  }
  if (TH.vignette !== false) ctx.drawImage(vigCv, 0, 0, W, H);
  const f = (S.brightness / 100) * (NIGHT ? 0.55 : 1);
  if (f < 0.999) { ctx.fillStyle = `rgba(0,0,0,${(1 - f).toFixed(3)})`; ctx.fillRect(0, 0, W, H); }
}

// ================= shared helpers for the newer themes =================
// soft round glow in the accent colour; draw with globalCompositeOperation 'lighter'
function dotSprite(r) {
  const key = 'd' + r;
  if (sprites.has(key)) return sprites.get(key);
  const k = SC * DPR, c = document.createElement('canvas'), n = Math.ceil(2 * r * k);
  c.width = c.height = n;
  const g = c.getContext('2d'), gr = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
  gr.addColorStop(0, css(mix(G, 0.55, [0, 0, 0]))); gr.addColorStop(0.35, css(mix(G, 0.2, [0, 0, 0]))); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, n, n);
  sprites.set(key, c); return c;
}
function glowDot(c, x, y, r, a) { if (a <= 0.01) return; c.globalAlpha = Math.min(1, a); c.drawImage(dotSprite(r), x - r, y - r, 2 * r, 2 * r); c.globalAlpha = 1; }
// heat ramp: dark -> accent -> near white
const WHITE = [244, 248, 240];
function heat(v) {
  v = Math.max(0, Math.min(1, v));
  return v < 0.72 ? mix(G, 0.05 + 0.95 * smooth(0, 0.72, v) ** 1.1) : mix(WHITE, (v - 0.72) / 0.28 * 0.62, G);
}
function rrect(c, x, y, w, h, r) {
  c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}
// date strings
function dateInfo(d) {
  const day = d.toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase();
  const date = `${d.getDate()} ${d.toLocaleDateString('en-US', { month: 'short' }).toLowerCase()} ${d.getFullYear()}`;
  const y0 = new Date(d.getFullYear(), 0, 1), doy = Math.floor((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - y0) / 864e5) + 1;
  const ylen = new Date(d.getFullYear(), 1, 29).getMonth() === 1 ? 366 : 365;
  const th = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())); th.setUTCDate(th.getUTCDate() + 4 - (th.getUTCDay() || 7));
  const week = Math.ceil(((th - Date.UTC(th.getUTCFullYear(), 0, 1)) / 864e5 + 1) / 7);
  const off = -d.getTimezoneOffset(), oz = `${off < 0 ? '-' : '+'}${pad(Math.floor(Math.abs(off) / 60))}:${pad(Math.abs(off) % 60)}`;
  let tzn = ''; try { tzn = new Intl.DateTimeFormat('en-IN', { timeZoneName: 'short' }).formatToParts(d).find(p => p.type === 'timeZoneName').value; } catch (e) {}
  return { day, date, doy, ylen, week, tz: `${/^(GMT|UTC)/.test(tzn) ? 'utc' : tzn} ${oz} · ${S.clock24 ? '24h' : '12h'}` };
}
function timeParts(d) {
  const h = S.clock24 ? pad(d.getHours()) : String(d.getHours() % 12 || 12);
  return { h, m: pad(d.getMinutes()), s: pad(d.getSeconds()), ap: S.clock24 ? '' : d.getHours() < 12 ? 'am' : 'pm' };
}
// weather as ready-made strings (null when off / not loaded)
function weatherInfo() {
  const w = WX;
  if (!S.showWeather) return null;
  if (!w || !w.current) return { status: wxStatus || 'waiting' };
  const f = new Date(w.fetched_at), fetched = `${pad(f.getHours())}:${pad(f.getMinutes())}`;
  const cur = w.current, deg = S.units ? '°f' : '°', dirs = 'n ne e se s sw w nw'.split(' ');
  const o = {
    where: w.offline ? `offline · ${fetched}` : `${(w.loc && w.loc.name) || ''} · ${fetched}`,
    temp: `${Math.round(cur.temperature_2m)}°`, t: cur.temperature_2m, code: cur.weather_code, day: cur.is_day !== 0,
    cond: (WMO[cur.weather_code] || '—') + (cur.is_day === 0 ? ' · night' : ''),
    feels: `feels ${Math.round(cur.apparent_temperature)}${deg} · humidity ${cur.relative_humidity_2m}%`,
    wind: `wind ${Math.round(cur.wind_speed_10m)} km/h ${dirs[Math.round(cur.wind_direction_10m / 45) % 8]}`,
  };
  const a = (w.air || {}).us_aqi;
  if (a != null) {
    o.aqi = a; o.aqiCat = a <= 50 ? 'good' : a <= 100 ? 'moderate' : a <= 150 ? 'sensitive' : a <= 200 ? 'unhealthy' : a <= 300 ? 'very unhealthy' : 'hazardous';
    o.air = `air · us aqi ${a} · ${o.aqiCat}` + (w.air.pm2_5 != null ? ` · pm2.5 ${Math.round(w.air.pm2_5)}` : '');
  }
  const v = wview(), ph = v ? sunPhase(v) : null;
  if (ph) {
    const dd = ms => `${Math.floor(ms / 36e5)}h${pad(Math.floor(ms % 36e5 / 6e4))}m`;
    o.ph = ph;
    o.sun = ph.day ? `sunset ${hm(ph.end)} · ${dd(ph.left)} left` : `sunrise ${hm(ph.end)} · in ${dd(ph.left)}`;
    o.span = ph.day ? `daylight ${hm(ph.start)} → ${hm(ph.end)}` : `night ${hm(ph.start)} → ${hm(ph.end)}`;
  }
  return o;
}
// n hours of weather starting at `from` (ms, default: start of this hour). location time ~ local time.
function hourly(n = 24, from = null) {
  const w = WX, out = [];
  if (from === null) { const b = new Date(nowMs()); b.setMinutes(0, 0, 0); from = +b; }
  if (!S.showWeather || !w || !w.hourly) return out;
  const i0 = w.hourly.time.indexOf(isoKey(new Date(from + (w.utc_offset_seconds || 0) * 1000)));
  if (i0 < 0) return out;
  for (let i = 0; i < n && i0 + i < w.hourly.time.length; i++)
    out.push({ at: from + i * 36e5, temp: w.hourly.temperature_2m[i0 + i], rain: w.hourly.precipitation_probability[i0 + i] || 0 });
  return out;
}
// tagline / subline: a theme may bring its own default subline
const subline = def => S.subline === DEFAULT_SUB ? def : S.subline;
