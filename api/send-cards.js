/**
 * Emails guests their access-card links:  POST /api/send-cards
 *   Authorization: Bearer <ADMIN_PASSWORD>
 *   { recipients: [{ email, name, link, plusOnes }], couple?, date?, subject? }
 *
 * Sends through a Gmail account over SMTP (no custom domain needed).
 * Required server env vars (Vercel > Project > Settings > Environment Variables):
 *   ADMIN_PASSWORD      the password you type on the Guest List page to send
 *   GMAIL_USER          the full Gmail address mail is sent from
 *   GMAIL_APP_PASSWORD  a 16-char App Password (Google Account > Security >
 *                       2-Step Verification > App passwords). NOT your login password.
 *
 * The admin page sends in small batches, so each request stays within the
 * serverless time limit. Gmail allows ~500 messages a day, plenty here.
 */
import crypto from 'node:crypto';
import nodemailer from 'nodemailer';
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
  const user = process.env.GMAIL_USER;
  const pass = process.env.GMAIL_APP_PASSWORD;
  if (!user || !pass) return res.status(503).json({ error: 'GMAIL_USER and GMAIL_APP_PASSWORD are not set on the server yet.' });

  const given = String(req.headers.authorization ?? '').replace(/^Bearer\s+/i, '');
  let ok = false;
  try { ok = given.length > 0 && crypto.timingSafeEqual(digest(given), digest(password)); } catch { ok = false; }
  if (!ok) return res.status(401).json({ error: 'Wrong admin password.' });

  const b = parseBody(req.body);
  const recipients = Array.isArray(b.recipients) ? b.recipients : [];
  if (!recipients.length) return res.status(400).json({ error: 'No recipients were given.' });

  const meta = { couple: b.couple, date: b.date };
  const fromName = String(b.couple || 'Our wedding').replace(/[\r\n"]/g, '');
  const from = `"${fromName}" <${user}>`;
  const subject = String(b.subject || `Your access card — ${b.couple || 'our wedding'}`).replace(/[\r\n]/g, ' ').slice(0, 200);

  let transporter;
  try {
    transporter = nodemailer.createTransport({
      service: 'gmail',
      pool: true,
      maxConnections: 3,
      auth: { user, pass },
    });
  } catch (e) {
    return res.status(502).json({ error: `Could not start the mailer: ${e.message}` });
  }

  const results = [];
  for (const r of recipients) {
    const email = String(r?.email ?? '').trim();
    const name = String(r?.name ?? '').trim();
    const link = String(r?.link ?? '').trim();
    if (!EMAIL.test(email) || !link) { results.push({ email, ok: false, error: 'missing or invalid email/link' }); continue; }
    try {
      await transporter.sendMail({ from, to: email, subject, html: renderEmail({ name, link, plusOnes: Number(r.plusOnes) || 0 }, meta) });
      results.push({ email, ok: true });
    } catch (e) {
      results.push({ email, ok: false, error: String(e?.message || e).slice(0, 300) });
    }
  }
  try { transporter.close(); } catch { /* ignore */ }

  const sent = results.filter((r) => r.ok).length;
  return res.status(200).json({ sent, total: recipients.length, results });
}
