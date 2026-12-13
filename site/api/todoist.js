// POST {"token": "<Todoist API token>", "today": "2026-12-13"}
// -> {"tasks": [{content, priority, due, overdue}]}   (today + overdue, overdue first)
// Stateless pass-through: the token is used for one request to api.todoist.com and dropped.
const { readBody, send, fetchText } = require('./_util');
const allow = u => u.protocol === 'https:' && u.hostname === 'api.todoist.com';

module.exports = async (req, res) => {
  if (req.method === 'OPTIONS') return send(res, 204, null);
  if (req.method !== 'POST') return send(res, 405, { error: 'POST only' });
  let body;
  try { body = await readBody(req); } catch (e) { return send(res, 400, { error: 'bad body' }); }
  const token = String(body.token || '').trim();
  if (!/^[A-Za-z0-9_-]{20,100}$/.test(token)) return send(res, 400, { error: 'token looks wrong' });
  const today = /^\d{4}-\d{2}-\d{2}$/.test(body.today || '') ? body.today : new Date().toISOString().slice(0, 10);
  const headers = { authorization: `Bearer ${token}` };
  const q = encodeURIComponent('today | overdue');
  let list;
  try {
    const j = JSON.parse(await fetchText(`https://api.todoist.com/api/v1/tasks/filter?query=${q}&limit=50`, { headers, allow, maxBytes: 2e6 }));
    list = Array.isArray(j) ? j : j.results || [];
  } catch (e) {
    if (e.status === 401 || e.status === 403) return send(res, 401, { error: 'token rejected' });
    if (e.status !== 404 && e.status !== 410) return send(res, 502, { error: 'todoist unreachable' });
    try {               // older REST v2, in case v1 is not available
      list = JSON.parse(await fetchText(`https://api.todoist.com/rest/v2/tasks?filter=${q}`, { headers, allow, maxBytes: 2e6 }));
    } catch (e2) { return send(res, 502, { error: 'todoist unreachable' }); }
  }
  const tasks = list.filter(t => !t.checked && !t.is_completed).map(t => {
    const due = t.due && (t.due.date || '').slice(0, 10);
    return { content: String(t.content || '').slice(0, 200), priority: t.priority || 1, due: due || null, overdue: !!due && due < today };
  }).sort((a, b) => (b.overdue - a.overdue) || (b.priority - a.priority));
  send(res, 200, { tasks });
};
