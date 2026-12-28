# RSVP: Google Form + instant access cards

1. **Guest RSVPs** on the site: name, attending or not, whose guest, phone, optional email and note,
   and (if attending) whether they bring anyone: Just me / Plus one / Plus two.
2. **The reply goes straight into the Google Form** "Bube and Chubby 2027", so every response appears in its
   linked Google Sheet for monitoring. *Seats needed* = the guest plus their plus-ones. The *note* column holds
   the access code, "Bringing: Plus one" (etc.) and the guest's message.
3. **The guest sees their access card immediately** (name, plus one / two, unique code, event details) and taps
   **Download my card** to save it as an image. The card stays on their phone, so revisiting the RSVP page shows it again.

At the entrance, check the code on a guest's card against the Sheet's note column.

**Google Form requirement:** the *Seats needed* question must offer the options **1, 2 and 3**. If "3" is missing,
Google rejects every RSVP that includes two guests.

Settings live in `src/data/site.js` → `rsvp` (`deadline`, `maxPlusOnes`, `form.action`, `form.fields`).

---

---

## Signed cards for everyone who RSVP'd (bulk issue + entrance verification)

Use this when you want **tamper-proof** cards that staff can verify at the gate, issued for every
guest already in your Google Form Sheet. It runs from `/#/admin` and `/#/door`.

### If you lost your signing key
A signing key cannot be recovered (the site only holds the *public* half). If you have no
`guest-list-backup-*.json` and the original phone's browser is cleared, you must make a **new** key:

1. Open `/#/admin` on the phone you'll use, tap **Create our key**.
2. Copy the `publicKey: {…}` line it shows and paste it into `src/data/site.js` (inside `rsvp`,
   replacing the existing `publicKey`), then **redeploy**. The admin banner turns green.
3. **Download backup** immediately and open it on your partner's phone with **Restore backup**.

> Any cards signed with the *old* key stop verifying. That's fine here because you're re-issuing
> everyone fresh below.

### Issue cards for everyone at once
1. In the Google Form responses Sheet: **File → Download → Comma-separated values (.csv)**.
2. On `/#/admin`, under **Everyone who already RSVP'd**, choose that CSV.
3. Review the list; untick your own test entries or anyone you don't want. Rows with a dodgy phone
   number are flagged. Tap **Issue N cards**. Each card reuses the access code already in your Sheet.

### Send the cards
- **Email (automatic):** fill in your admin password and tap **Email everyone their card**. This
  emails every guest who gave an email address. Needs the server env vars below.
- **WhatsApp (one tap each):** for guests with no email, use **Send on WhatsApp** on their row.
- **Download CSV** gives you every guest with their code and personal card link.

### Verify at the entrance — `/#/door`
Open `https://YOUR-SITE/#/door` on a phone/tablet at the gate (must be the live https:// site).
**Scan the QR on the guest's card** (or paste their card link). A genuine card shows **✓ VALID**
with the name and how many it admits; a forged or edited one shows **✕ INVALID**. Verification runs
in the browser against the public key — no server, no login.

The signature stops *fakes*. To stop one real card being *reused* by several people, keep ticking
each access code off your guest list (the downloaded CSV) as people arrive.

### Server env vars for automatic email (Vercel → Settings → Environment Variables)
Email is sent through a Gmail account over SMTP — no custom domain needed.

| Variable | What it is |
|---|---|
| `ADMIN_PASSWORD` | A password you choose; you type it on the admin page to send email. |
| `GMAIL_USER` | The full Gmail address the cards are sent from (e.g. `bubechubby2027@gmail.com`). |
| `GMAIL_APP_PASSWORD` | A 16-character **App Password**, not your login password. |

**Making the Gmail App Password:** on that Google account, Security → turn on **2-Step
Verification** → **App passwords** → create one ("Mail"), and paste the 16 characters (no spaces)
as `GMAIL_APP_PASSWORD`. Gmail allows ~500 emails/day, far more than you need.

Redeploy after adding them. Without these, email returns a clear "not set up" message and you fall
back to the WhatsApp buttons. The admin page sends in small batches automatically.

---

## Older: signed cards issued one at a time

The `/#/admin` page also issues cards by hand (for a guest who calls you): type their name, number,
side and how many they're bringing, then **Issue access card** and **Send on WhatsApp**.


Everything runs inside the site and on your own phones. Nothing is stored on any server and no outside service is used.

## How it works

1. **Guest RSVPs** on the site. The form prepares a WhatsApp message to the family contact (Okey or Francis). The guest taps Send.
2. **You approve.** Open `https://YOUR-SITE/#/admin` on your phone. Paste the guest's message (the form fills itself), check them against your list, tap **Issue access card**.
3. **Send the card.** Tap **Send on WhatsApp** and the guest receives a personal link.
4. **The guest opens the link** and sees their card (name, unique code, event details) and can save it as an image.

Why it can't be faked: each card is *digitally signed* with a private key that lives only on your phone. The website holds the matching public key and checks the signature when a card is opened. A card that is edited (even one letter of the name) or made by anyone else fails the check and shows nothing. A forwarded RSVP link only creates a WhatsApp request that you can ignore.

## One-time setup (5 minutes)

1. Open `/#/admin` on the phone you will use to approve guests (it must be the https:// site, or localhost).
2. Tap **Create our key**.
3. The page shows a line like `publicKey: {"kty":"EC",...},`. Tap **Copy the line**.
4. In `src/data/site.js`, in the `rsvp` section, replace `publicKey: null,` with that line. Redeploy the site.
5. Go back to `/#/admin`: the banner turns green ("Your site is set up").
6. **Tap Download backup** and keep the file safe (it contains your private key, so don't share it publicly). Open it on your partner's phone with **Restore backup** so both of you can approve guests.

Until step 4 is done, any card link shows "Cards are not switched on yet".

## Day to day

- **Approve a guest:** paste their message, check the name/side/phone, **Issue access card**, **Send on WhatsApp**.
- **Guest who called you:** just type their name and number into the same form.
- **Duplicates:** if a phone number already has a card (any format, e.g. `0803…` / `+234 803…`) you are asked before issuing another.
- **Search / export:** search by name, phone or code; **Download CSV** gives the list for the entrance (the code on a guest's card matches the CSV).
- **Revoke a card:** tap Revoke, then copy the `revoked: [...]` line the page shows into `src/data/site.js` and redeploy. Revocation takes effect after that redeploy (the site has no server to tell instantly).

## Good to know

- Your issued-card list is saved in the browser of the phone you approve on. **Download a backup after each session**, and don't clear that browser's site data. If a phone is lost, restore the backup on another phone. Cards already sent keep working either way, because they are checked by the public key.
- Cards are tied to the key. If you ever create a *new* key, old cards stop verifying, so keep the backup instead.
- Guests must send their RSVP message for it to reach you; there is no automatic inbox. That is the trade-off of having no server.
- Optional: set `publicKey` and `revoked` once and leave them. Nothing else in the site needs changing.

## Files

- `src/lib/cards.js` signing / verifying (WebCrypto ECDSA P-256)
- `src/pages/Rsvp.jsx` guest form → WhatsApp request · `src/pages/Pass.jsx` card · `src/pages/Admin.jsx` your approval page
- `src/data/site.js` → `rsvp.publicKey`, `rsvp.revoked`
