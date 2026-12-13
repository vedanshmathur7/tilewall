// Shared helpers for the API functions. Nothing here stores or logs request data.
async function readBody(req) {
  if (req.body !== undefined && req.body !== null) {
    if (typeof req.body === 'string') return JSON.parse(req.body || '{}');
    if (Buffer.isBuffer(req.body)) return JSON.parse(req.body.toString('utf8') || '{}');
    return req.body;
  }
  let raw = '';
  for await (const chunk of req) { raw += chunk; if (raw.length > 20000) throw new Error('body too large'); }
  return JSON.parse(raw || '{}');
}
function send(res, code, obj) {
  res.statusCode = code;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('access-control-allow-origin', '*');          // the wallpaper may run from file:// (Lively)
  res.setHeader('access-control-allow-headers', 'content-type');
  res.setHeader('access-control-allow-methods', 'POST, OPTIONS');
  res.setHeader('cache-control', 'no-store');
  res.end(obj === null ? '' : JSON.stringify(obj));
}
async function fetchText(url, { headers = {}, maxBytes = 8e6, timeoutMs = 9000, allow } = {}) {
  const ctl = new AbortController();
  const tm = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    for (let hop = 0; hop < 4; hop++) {
      if (allow && !allow(new URL(url))) throw new Error('host not allowed');
      const r = await fetch(url, { headers, redirect: 'manual', signal: ctl.signal });
      if (r.status >= 300 && r.status < 400 && r.headers.get('location')) { url = new URL(r.headers.get('location'), url).href; continue; }
      if (!r.ok) { const e = new Error(`upstream ${r.status}`); e.status = r.status; throw e; }
      const reader = r.body.getReader(); const parts = []; let n = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        n += value.length; if (n > maxBytes) { ctl.abort(); throw new Error('too large'); }
        parts.push(value);
      }
      return Buffer.concat(parts.map(p => Buffer.from(p))).toString('utf8');
    }
    throw new Error('too many redirects');
  } finally { clearTimeout(tm); }
}
module.exports = { readBody, send, fetchText };
