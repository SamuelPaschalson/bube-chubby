/**
 * Emails guests their access-card links:  POST /api/send-cards
 *   Authorization: Bearer <ADMIN_PASSWORD>
 *   { recipients: [{ email, name, link, plusOnes }], couple?, date?, deadlineNote? }
 *
 * Sends through Resend's batch endpoint in one request (up to 100 at a time).
 * Required server env vars (Vercel > Project > Settings > Environment Variables):
 *   ADMIN_PASSWORD   the same password you use for the Guest List page actions
 *   RESEND_API_KEY   from resend.com (Account > API Keys)
 *   MAIL_FROM        e.g.  Bube & Chubby <rsvp@yourdomain.com>
 *                    (the domain must be verified in Resend to email real guests)
 */
import crypto from 'node:crypto';
import { parseBody, cors } from './_lib.js';

const digest = (v) => crypto.createHash('sha256').update(String(v)).digest();
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function renderEmail({ name, link, plusOnes }, meta) {
  const couple = esc(meta.couple || 'The couple');
  const date = esc(meta.date || '');
  const bringing = plusOnes === 2 ? 'You may bring two guests.' : plusOnes === 1 ? 'You may bring one guest.' : '';
  return `<!DOCTYPE html><html><body style="margin:0;background:#f8e9e4;font-family:Georgia,serif;color:#3b2530">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:28px 16px">
    <table role="presentation" width="100%" style="max-width:520px;background:#fffdfb;border:1px solid #b98a45;border-radius:10px">
      <tr><td style="padding:34px 32px;text-align:center">
        <p style="margin:0 0 6px;letter-spacing:.24em;font-size:12px;color:#8e5a63;text-transform:uppercase">Your access card</p>
        <h1 style="margin:0 0 4px;font-size:30px;color:#6e2c45">${couple}</h1>
        ${date ? `<p style="margin:0 0 20px;font-size:15px;color:#3b2530">${date}</p>` : ''}
        <p style="margin:0 0 18px;font-size:16px;line-height:1.5">Dear ${esc(name) || 'guest'}, your RSVP has been approved. Here is your personal access card — please keep it on your phone and show it at the entrance, with a valid ID.</p>
        ${bringing ? `<p style="margin:0 0 18px;font-size:15px;color:#8e5a63">${bringing}</p>` : ''}
        <p style="margin:0 0 22px"><a href="${esc(link)}" style="background:#6e2c45;color:#fff;text-decoration:none;padding:14px 26px;border-radius:6px;font-size:15px;letter-spacing:.04em;display:inline-block">Open my access card</a></p>
        <p style="margin:0;font-size:13px;color:#8e5a63;word-break:break-all">${esc(link)}</p>
        <p style="margin:22px 0 0;font-size:13px;color:#8e5a63">This card is for you alone. Please do not forward it.</p>
      </td></tr>
    </table>
  </td></tr></table></body></html>`;
}

export default async function handler(req, res) {
  if (cors(req, res, 'POST')) return;
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed.' });

  const password = process.env.ADMIN_PASSWORD;
  if (!password) return res.status(503).json({ error: 'ADMIN_PASSWORD is not set on the server yet.' });
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return res.status(503).json({ error: 'RESEND_API_KEY is not set on the server yet.' });
  const from = process.env.MAIL_FROM;
  if (!from) return res.status(503).json({ error: 'MAIL_FROM is not set (e.g. "Bube & Chubby <rsvp@yourdomain.com>"). The domain must be verified in Resend.' });

  const given = String(req.headers.authorization ?? '').replace(/^Bearer\s+/i, '');
  let ok = false;
  try { ok = given.length > 0 && crypto.timingSafeEqual(digest(given), digest(password)); } catch { ok = false; }
  if (!ok) return res.status(401).json({ error: 'Wrong admin password.' });

  const b = parseBody(req.body);
  const recipients = Array.isArray(b.recipients) ? b.recipients : [];
  if (!recipients.length) return res.status(400).json({ error: 'No recipients were given.' });

  const meta = { couple: b.couple, date: b.date };
  const valid = [];
  const skipped = [];
  for (const r of recipients) {
    const email = String(r?.email ?? '').trim();
    const link = String(r?.link ?? '').trim();
    if (!EMAIL.test(email) || !link) { skipped.push({ email, name: r?.name, reason: 'missing or invalid email/link' }); continue; }
    valid.push(r);
  }
  if (!valid.length) return res.status(400).json({ error: 'None of the recipients had a valid email address.', skipped });

  const subject = String(b.subject || `Your access card — ${b.couple || 'our wedding'}`).slice(0, 200);
  const results = [];

  // Resend batch: up to 100 messages per request.
  for (let i = 0; i < valid.length; i += 100) {
    const chunk = valid.slice(i, i + 100);
    const payload = chunk.map((r) => ({
      from,
      to: [String(r.email).trim()],
      subject,
      html: renderEmail({ name: r.name, link: r.link, plusOnes: Number(r.plusOnes) || 0 }, meta),
    }));
    try {
      const resp = await fetch('https://api.resend.com/emails/batch', {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const text = await resp.text().catch(() => '');
      if (resp.ok) {
        chunk.forEach((r) => results.push({ email: r.email, ok: true }));
      } else {
        chunk.forEach((r) => results.push({ email: r.email, ok: false, error: `Resend ${resp.status}: ${text.slice(0, 300)}` }));
      }
    } catch (e) {
      chunk.forEach((r) => results.push({ email: r.email, ok: false, error: e.message }));
    }
  }

  const sent = results.filter((r) => r.ok).length;
  return res.status(200).json({ sent, total: valid.length, skipped, results });
}
