// POST {"urls": ["https://calendar.google.com/calendar/ical/.../basic.ics"]}
// -> {"events": [{title, start, end, allDay}], "errors": [...]}
// Stateless: fetches the calendars the caller names (only known calendar hosts), expands
// recurring events for the next 7 days, returns them. Nothing is stored or logged.
// The URL travels in the POST body, so it does not show up in request logs.
const IcalExpander = require('ical-expander');
const { readBody, send, fetchText } = require('./_util');

const HOSTS = [
  /^calendar\.google\.com$/, /^outlook\.(office365|office|live)\.com$/, /^([a-z0-9-]+\.)*icloud\.com$/,
  /^calendar\.proton\.me$/, /^calendar\.zoho\.(com|in|eu)$/, /^([a-z0-9-]+\.)*fastmail\.com$/,
  /^export\.calendar\.yandex\.ru$/, /^calendar\.yahoo\.com$/,
];
const allow = u => u.protocol === 'https:' && HOSTS.some(h => h.test(u.hostname));
const dateOnly = t => `${t.year}-${String(t.month).padStart(2, '0')}-${String(t.day).padStart(2, '0')}`;

function expand(text, from, to) {
  const ex = new IcalExpander({ ics: text, maxIterations: 2000 });
  const { events, occurrences } = ex.between(from, to);
  const out = [];
  const add = (item, s, e) => {
    if (!e) e = s;
    if (s.isDate) out.push({ title: item.summary || '(busy)', allDay: true, start: dateOnly(s), end: dateOnly(e.compare(s) > 0 ? e : s.clone().adjust(1, 0, 0, 0)) });
    else out.push({ title: item.summary || '(busy)', allDay: false, start: s.toJSDate().toISOString(), end: e.toJSDate().toISOString() });
  };
  for (const ev of events) add(ev, ev.startDate, ev.endDate);
  for (const oc of occurrences) add(oc.item, oc.startDate, oc.endDate);
  return out;
}

module.exports = async (req, res) => {
  if (req.method === 'OPTIONS') return send(res, 204, null);
  if (req.method !== 'POST') return send(res, 405, { error: 'POST only' });
  let body;
  try { body = await readBody(req); } catch (e) { return send(res, 400, { error: 'bad body' }); }
  const urls = (Array.isArray(body.urls) ? body.urls : []).slice(0, 4)
    .map(u => String(u).trim().replace(/^webcal:\/\//i, 'https://')).filter(Boolean);
  if (!urls.length) return send(res, 400, { error: 'no urls' });
  const now = Date.now(), from = new Date(now - 12 * 36e5), to = new Date(now + 7 * 864e5);
  const events = [], errors = [];
  await Promise.all(urls.map(async (u, i) => {
    try {
      let url;
      try { url = new URL(u); } catch (e) { throw new Error('not a link'); }
      if (!allow(url)) throw new Error('only Google, Outlook, iCloud, Proton, Zoho, Fastmail, Yahoo calendar links');
      const text = await fetchText(url.href, { allow });
      if (!/BEGIN:VCALENDAR/.test(text.slice(0, 2000))) throw new Error('not an iCal file');
      events.push(...expand(text, from, to));
    } catch (e) {
      errors.push({ index: i, error: e.status === 404 ? 'link not found (reset?)' : String(e.message || e) });
    }
  }));
  events.sort((a, b) => (a.start < b.start ? -1 : 1));
  send(res, 200, { events: events.slice(0, 80), errors });
};
module.exports.expand = expand;
