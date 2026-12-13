// Local stand-in for Vercel: serves site/ and runs site/api/*.js.  node dev/server.js [port]
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', 'site'), PORT = +process.argv[2] || 5177;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.woff2': 'font/woff2', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.zip': 'application/zip',
  '.sh': 'text/plain; charset=utf-8', '.py': 'text/plain; charset=utf-8', '.mp4': 'video/mp4', '.pdf': 'application/pdf' };
http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname.startsWith('/api/')) {
    const f = path.join(ROOT, 'api', path.basename(u.pathname) + '.js');
    if (!fs.existsSync(f)) { res.statusCode = 404; return res.end('no such api'); }
    try { return await require(f)(req, res); } catch (e) { res.statusCode = 500; return res.end(String(e)); }
  }
  const promo = u.pathname.startsWith('/promo/');            // promo pages live outside site/
  const root = promo ? path.join(__dirname, '..', 'promo') : ROOT;
  let p = path.join(root, decodeURIComponent(promo ? u.pathname.slice(6) : u.pathname));
  if (!p.startsWith(root)) { res.statusCode = 403; return res.end(); }
  if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html');
  if (!fs.existsSync(p)) { res.statusCode = 404; return res.end('not found'); }
  res.setHeader('content-type', TYPES[path.extname(p)] || 'application/octet-stream');
  fs.createReadStream(p).pipe(res);
}).listen(PORT, () => console.log(`http://localhost:${PORT}`));
