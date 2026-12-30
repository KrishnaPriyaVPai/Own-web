// Contact form endpoint (/api/contact): sends the message through Resend.
// Runs as a Vercel function in production and is reused by server-5172.js locally.
// Needs RESEND_API_KEY; CONTACT_TO_EMAIL and CONTACT_FROM_EMAIL are optional.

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
    // Vercel parses the body already; the local Node server does not
    const body = (req.body !== undefined ? req.body : await readJsonBody(req)) || {};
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

module.exports = handleContact;
