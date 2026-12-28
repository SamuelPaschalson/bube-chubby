/**
 * Reads the Google Form responses CSV (File > Download > CSV in the responses
 * Sheet) into guest records the Guest List page can turn into signed cards.
 *
 * The important columns, by header text (order-independent):
 *   "Your full name", "Will you attend?", "Whose guest are you?",
 *   "Seats needed", "WhatsApp / phone number", "Email", "A note for the couple"
 * The access code the guest already saw is embedded in the note column as
 * "Access code: BC-XXXXXX" — we reuse it so the signed card matches the Sheet.
 */

/** RFC-4180 CSV parser: handles quoted fields, embedded commas and newlines, and "" escapes. */
export function parseCsv(text) {
  const s = String(text).replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (inQuotes) {
      if (ch === '"') {
        if (s[i + 1] === '"') { field += '"'; i++; } else { inQuotes = false; }
      } else {
        field += ch;
      }
      continue;
    }
    if (ch === '"') { inQuotes = true; continue; }
    if (ch === ',') { row.push(field); field = ''; continue; }
    if (ch === '\n') { row.push(field); rows.push(row); row = []; field = ''; continue; }
    field += ch;
  }
  if (field.length > 0 || row.length > 0) { row.push(field); rows.push(row); }
  return rows;
}

const findCol = (headers, ...keys) =>
  headers.findIndex((h) => keys.some((k) => h.toLowerCase().includes(k)));

const CODE_RE = /BC-[A-Z0-9]{6,}/i;
const MAX_PLUS = 2;

/** Rough check that a phone number can carry a WhatsApp message. */
export function phoneLooksOk(raw) {
  const d = String(raw ?? '').replace(/\D/g, '');
  return d.length >= 10 && d.length <= 15;
}

/**
 * Parses the CSV text into guest records:
 *   { name, side, phone, email, plusOnes, code, attending, phoneOk, note }
 * Rows with no name are skipped. Attendance is read from "Will you attend?".
 */
export function parseRsvpRows(text) {
  const rows = parseCsv(text);
  if (rows.length < 2) return [];
  const headers = rows[0].map((h) => h.trim());
  const col = {
    name: findCol(headers, 'full name', 'name'),
    attend: findCol(headers, 'attend'),
    side: findCol(headers, 'whose guest', 'guest are you'),
    seats: findCol(headers, 'seats'),
    phone: findCol(headers, 'phone', 'whatsapp'),
    email: findCol(headers, 'email'),
    note: findCol(headers, 'note for', 'note to', 'comment'),
  };

  const out = [];
  for (let r = 1; r < rows.length; r++) {
    const cells = rows[r] || [];
    const get = (c) => (c >= 0 && c < cells.length ? String(cells[c] ?? '').trim() : '');
    const name = get(col.name);
    if (!name) continue;

    const attendRaw = get(col.attend);
    const attending = col.attend < 0 ? true : /^y/i.test(attendRaw);

    const seats = parseInt(get(col.seats), 10);
    const note = get(col.note);
    const plusFromNote = /plus two/i.test(note) ? 2 : /plus one/i.test(note) ? 1 : 0;
    const plusOnes = Number.isFinite(seats)
      ? Math.max(0, Math.min(MAX_PLUS, seats - 1))
      : plusFromNote;

    const codeMatch = note.match(CODE_RE);
    const phone = get(col.phone);

    out.push({
      name,
      side: get(col.side),
      phone,
      email: get(col.email),
      plusOnes,
      code: codeMatch ? codeMatch[0].toUpperCase() : '',
      attending,
      phoneOk: phoneLooksOk(phone),
      note,
    });
  }
  return out;
}
