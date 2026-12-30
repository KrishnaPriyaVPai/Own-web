const http = require('http');
const fs = require('fs');
const path = require('path');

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

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function readJsonBody(req, limitBytes = 32768) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limitBytes) {
        reject(Object.assign(new Error('Payload too large'), { statusCode: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const text = Buffer.concat(chunks).toString('utf8');
        resolve(text ? JSON.parse(text) : {});
      } catch {
        reject(Object.assign(new Error('Invalid JSON'), { statusCode: 400 }));
      }
    });
    req.on('error', reject);
  });
}

async function handleContact(req, res) {
  if (req.method !== 'POST') {
    sendJson(res, 405, { ok: false, error: 'Method not allowed' });
    return;
  }

  const apiKey = (process.env.RESEND_API_KEY || '').trim();
  if (!apiKey) {
    sendJson(res, 500, { ok: false, error: 'Email service is not configured (missing RESEND_API_KEY).' });
    return;
  }

  try {
    const body = await readJsonBody(req);
    const name = String(body.name || '').trim().slice(0, 120);
    const email = String(body.email || '').trim().slice(0, 200);
    const phone = String(body.phone || '').trim().slice(0, 40);
    const message = String(body.message || '').trim().slice(0, 5000);

    if (!name || !email || !message || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      sendJson(res, 400, { ok: false, error: 'Please fill in your name, a valid email, and your message.' });
      return;
    }

    const toEmail = (process.env.CONTACT_TO_EMAIL || 'krishnapriyapaiv@gmail.com').trim();
    const fromEmail = (process.env.CONTACT_FROM_EMAIL || 'Portfolio Contact <onboarding@resend.dev>').trim();
    const subject = `Portfolio enquiry from ${name}`;

    const textBody =
      `Name: ${name}\n` +
      `Email: ${email}\n` +
      `Phone number: ${phone || '-'}\n\n` +
      `Message:\n${message}`;

    const htmlBody =
      `<p><strong>Name:</strong> ${escapeHtml(name)}</p>` +
      `<p><strong>Email:</strong> ${escapeHtml(email)}</p>` +
      `<p><strong>Phone number:</strong> ${escapeHtml(phone || '-')}</p>` +
      `<p><strong>Message:</strong></p>` +
      `<p style="white-space:pre-wrap;">${escapeHtml(message)}</p>`;

    const resendRes = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [toEmail],
        reply_to: email,
        subject,
        text: textBody,
        html: htmlBody,
      }),
    });

    const data = await resendRes.json().catch(() => ({}));
    if (!resendRes.ok) {
      console.error('[contact] Resend error:', resendRes.status, data);
      sendJson(res, 502, {
        ok: false,
        error: (data && (data.message || data.error)) || 'Could not send email right now. Please try again.',
      });
      return;
    }

    sendJson(res, 200, { ok: true, id: data.id || null });
  } catch (err) {
    const statusCode = err.statusCode || 500;
    console.error('[contact] Error:', err.message);
    if (!res.headersSent) {
      sendJson(res, statusCode, { ok: false, error: err.message || 'Server error. Please try again.' });
    }
  }
}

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
