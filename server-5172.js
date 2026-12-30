const http = require('http');
const fs = require('fs');
const path = require('path');
const handleContact = require('./api/contact');

const root = __dirname;
const port = Number(process.env.PORT) || 5172;

// Load local .env (kept out of static serving and git)
try {
  const envFile = fs.readFileSync(path.join(root, '.env'), 'utf8');
  for (const rawLine of envFile.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (key && process.env[key] === undefined) process.env[key] = val;
  }
} catch {
  // .env is optional when environment variables are set externally
}

const mime = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.pdf': 'application/pdf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
};

http
  .createServer(async (req, res) => {
    let urlPath = '/';
    try {
      urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
    } catch {
      urlPath = '/';
    }

    if (urlPath === '/api/contact') {
      await handleContact(req, res);
      return;
    }

    const requested = urlPath === '/' ? '/index.html' : urlPath;
    const normalizedRel = path.normalize(requested).replace(/^([/\\])+/, '');
    const filePath = path.resolve(root, normalizedRel);
    const relToRoot = path.relative(root, filePath);

    // Prevent path traversal and block private/config files from web access
    if (relToRoot.startsWith('..') || path.isAbsolute(relToRoot)) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Forbidden');
      return;
    }

    const segments = relToRoot.split(path.sep);
    const isHiddenOrPrivate =
      segments.some((s) => s.startsWith('.')) ||
      segments[0] === 'node_modules' ||
      (relToRoot.endsWith('.js') && segments[0] !== 'assets');

    if (isHiddenOrPrivate) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end('Not found');
      return;
    }

    fs.readFile(filePath, (err, data) => {
      if (err) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
        res.end('Not found');
        return;
      }
      res.setHeader('Content-Type', mime[path.extname(filePath).toLowerCase()] || 'application/octet-stream');
      res.setHeader('Cache-Control', 'no-store');
      res.statusCode = 200;
      res.end(data);
    });
  })
  .listen(port, '127.0.0.1', () => {
    console.log(`http://localhost:${port}`);
  });
