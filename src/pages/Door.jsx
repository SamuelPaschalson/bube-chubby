import { useEffect, useRef, useState } from 'react';
import SITE from '../data/site';
import { Reveal } from '../components/ui';
import { verifyCard, cryptoAvailable } from '../lib/cards';

/**
 * Entrance verification — for the couple's gate staff, not guests.
 * Scan a card's QR (or paste its link) and the card is checked against the
 * site's public key, right here in the browser: a genuine card shows the
 * guest's name and how many it admits; a forged or edited one shows INVALID.
 * No server, no login. Open it on the live https:// site at the entrance.
 */
const PLUS = ['Admits one guest', 'Admits two guests', 'Admits three guests'];
const admits = (g) => PLUS[g] ?? `Admits ${g + 1} guests`;
const CODE_ONLY = /^BC-[A-Z0-9]+$/i;

function extractToken(raw) {
  const s = String(raw).trim();
  if (!s) return '';
  const m = s.match(/[?&]c=([^&\s]+)/);
  if (m) { try { return decodeURIComponent(m[1]); } catch { return m[1]; } }
  return s;
}

export default function Door() {
  const [input, setInput] = useState('');
  const [result, setResult] = useState(null); // null | { ok, card } | { ok:false, reason }
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState('');
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const rafRef = useRef(0);

  const supportsScan = typeof window !== 'undefined' && 'BarcodeDetector' in window;

  useEffect(() => {
    const meta = document.createElement('meta');
    meta.name = 'robots'; meta.content = 'noindex';
    document.head.appendChild(meta);
    return () => meta.remove();
  }, []);

  const check = async (raw) => {
    setResult(null);
    const text = String(raw ?? '').trim();
    if (!text) return;
    if (!SITE.rsvp.publicKey) { setResult({ ok: false, reason: 'nokey' }); return; }
    if (!cryptoAvailable()) { setResult({ ok: false, reason: 'nocrypto' }); return; }
    const token = extractToken(text);
    if (CODE_ONLY.test(token)) { setResult({ ok: false, reason: 'codeonly' }); return; }
    const card = await verifyCard(SITE.rsvp.publicKey, token);
    if (!card) { setResult({ ok: false, reason: 'invalid' }); return; }
    if ((SITE.rsvp.revoked || []).includes(card.c)) { setResult({ ok: false, reason: 'revoked', card }); return; }
    setResult({ ok: true, card });
  };

  const onInput = (e) => { setInput(e.target.value); check(e.target.value); };

  const stopScan = () => {
    cancelAnimationFrame(rafRef.current);
    if (streamRef.current) { streamRef.current.getTracks().forEach((t) => t.stop()); streamRef.current = null; }
    setScanning(false);
  };
  useEffect(() => stopScan, []); // stop the camera when leaving

  const startScan = async () => {
    setScanError('');
    if (!supportsScan) { setScanError('Camera scanning is not supported on this browser. Paste the card link instead.'); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      streamRef.current = stream;
      setScanning(true);
      const video = videoRef.current;
      video.srcObject = stream;
      await video.play();
      // eslint-disable-next-line no-undef
      const detector = new BarcodeDetector({ formats: ['qr_code'] });
      const tick = async () => {
        if (!streamRef.current) return;
        try {
          const codes = await detector.detect(video);
          if (codes.length) {
            const value = codes[0].rawValue || '';
            setInput(value);
            await check(value);
            stopScan();
            return;
          }
        } catch { /* keep trying */ }
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
    } catch {
      setScanError('Could not open the camera. Allow camera access, or paste the card link instead.');
      stopScan();
    }
  };

  const reset = () => { setInput(''); setResult(null); setScanError(''); };

  return (
    <>
      <section className="shell page-head page-head--plain">
        <div>
          <Reveal as="p" className="eyebrow">Entrance · staff only</Reveal>
          <Reveal as="h1">Verify a card</Reveal>
          <Reveal as="p" className="lede">Scan the QR on a guest&rsquo;s card, or paste their card link. A genuine card shows the guest&rsquo;s name; a fake one shows INVALID.</Reveal>
        </div>
      </section>

      <section className="section section--blush">
        <div className="shell" style={{ maxWidth: 560 }}>
          <div className="card rsvp-card">
            <div className="admin-row-actions" style={{ marginBottom: 16 }}>
              {!scanning
                ? <button className="btn" type="button" onClick={startScan}>Scan a QR code</button>
                : <button className="btn btn--ghost" type="button" onClick={stopScan}>Stop camera</button>}
              {(input || result) && <button className="btn btn--ghost" type="button" onClick={reset}>Clear</button>}
            </div>

            {scanning && (
              <div style={{ marginBottom: 16 }}>
                <video ref={videoRef} muted playsInline style={{ width: '100%', borderRadius: 8, background: '#000' }} />
              </div>
            )}
            {scanError && <p className="form-error is-shown" style={{ display: 'block' }}>{scanError}</p>}

            <div className="field">
              <label htmlFor="door-input">Card link or scanned value</label>
              <textarea id="door-input" rows="3" value={input} onChange={onInput} placeholder="Paste the guest's card link here (the one that opens #/pass)" />
            </div>

            {result?.ok && (
              <div className="door-result door-result--ok" role="status">
                <p className="door-result__badge">✓ VALID</p>
                <p className="door-result__name">{result.card.n}</p>
                {result.card.s && <p className="door-result__meta">{result.card.s}</p>}
                <p className="door-result__admit">{admits(result.card.g || 0)}</p>
                <p className="door-result__code">Code {result.card.c}</p>
              </div>
            )}
            {result && !result.ok && (
              <div className="door-result door-result--bad" role="alert">
                {result.reason === 'revoked' ? (
                  <><p className="door-result__badge">✕ WITHDRAWN</p><p className="door-result__meta">This card was revoked{result.card?.n ? ` (${result.card.n})` : ''}. Do not admit — call the couple.</p></>
                ) : result.reason === 'codeonly' ? (
                  <><p className="door-result__badge">Need the full card</p><p className="door-result__meta">A code on its own can&rsquo;t be verified. Scan the QR or paste the guest&rsquo;s complete card link.</p></>
                ) : result.reason === 'nokey' ? (
                  <><p className="door-result__badge">Not set up</p><p className="door-result__meta">This site has no verification key yet.</p></>
                ) : result.reason === 'nocrypto' ? (
                  <><p className="door-result__badge">Open over https</p><p className="door-result__meta">Open this page on the live https:// site so cards can be checked.</p></>
                ) : (
                  <><p className="door-result__badge">✕ INVALID</p><p className="door-result__meta">This is not a genuine card. Check the whole link was scanned/pasted; if it still fails, do not admit on this card.</p></>
                )}
              </div>
            )}
          </div>
          <p className="pass-hint" style={{ marginTop: 18 }}>Tip: the QR proves a card is genuine. To stop one card being reused by several people, keep ticking each code off your guest list as people come in.</p>
        </div>
      </section>
    </>
  );
}
