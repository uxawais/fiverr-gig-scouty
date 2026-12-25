'use client';

import { useEffect, useRef, useState } from 'react';
import { apiPost } from '@/lib/client-api';
import { Field } from './ui';
import { ScoutIcon } from './ScoutIcon';

/**
 * Paste fallback. When the reader proxy cannot return a usable Fiverr page,
 * the operator opens the page in a browser, copies the text, and pastes it
 * here. The parser runs server-side with zero network calls (PROMPT.md §3).
 */
export function PasteImport({
  seedUrl,
  initialKind = 'gig',
  onClose,
  onSaved,
}: {
  seedUrl?: string;
  initialKind?: 'gig' | 'seller';
  onClose: () => void;
  onSaved?: () => void;
}) {
  const [url, setUrl] = useState(seedUrl ?? '');
  const [kind, setKind] = useState(initialKind);
  const [rawText, setRawText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedUrl, setSavedUrl] = useState<string | null>(null);
  const [reportUrl, setReportUrl] = useState<string | null>(null);

  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    const trigger = document.activeElement;
    dialog?.showModal();
    return () => {
      dialog?.close();
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus();
    };
  }, []);

  async function submit() {
    setError(null);
    setBusy(true);
    try {
      const data = await apiPost<{
        kind: 'gig' | 'seller';
        gigId?: string;
        url?: string;
        seller?: { username: string; id: string };
      }>('/api/parse-paste', { rawText, url: url || undefined, kind });

      if (data.kind === 'gig' && data.gigId) {
        setReportUrl(`/gigs/${data.gigId}`);
        setSavedUrl(data.url ?? null);
      } else if (data.kind === 'seller' && data.seller) {
        setReportUrl(`/sellers/${data.seller.id}`);
        setSavedUrl(`https://www.fiverr.com/${data.seller.username}`);
      }
      setRawText('');
      onSaved?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not parse that content.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <dialog
      className="modal"
      aria-labelledby="paste-title"
      ref={dialogRef}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
    >
        <div className="modal-head">
          <h2 className="panel-title" id="paste-title" style={{ marginBottom: 0 }}>
            Paste page text
          </h2>
          <button type="button" className="btn btn-text btn-icon" disabled={busy} onClick={onClose} aria-label="Close paste dialog">
            <ScoutIcon name="close" />
          </button>
        </div>

        {savedUrl ? (
          <>
            <p className="subtle" style={{ marginBottom: 'var(--space-md)' }}>
              Saved from page text. No request was sent to Fiverr.
            </p>
            <p className="mono" style={{ fontSize: '0.8125rem', marginBottom: 'var(--space-lg)' }}>
              {savedUrl}
            </p>
            <div style={{ display: 'flex', gap: 'var(--space-sm)', flexWrap: 'wrap' }}>
              {reportUrl && (
                <a className="btn btn-primary" href={reportUrl}>
                  Open report
                </a>
              )}
              <button type="button" className="btn" onClick={onClose}>
                Done
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="subtle" style={{ marginBottom: 'var(--space-md)' }}>
              Copy the text from a Fiverr page and paste it below.
            </p>

            <Field label="Fiverr page link" htmlFor="paste-url" hint="Required if the pasted text doesn’t include a link.">
              <input
                id="paste-url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://www.fiverr.com/seller/gig-slug"
              />
            </Field>

            <Field label="Page type" htmlFor="paste-kind">
              <select
                id="paste-kind"
                value={kind}
                onChange={(e) => setKind(e.target.value as 'gig' | 'seller')}
              >
                <option value="gig">Gig</option>
                <option value="seller">Seller profile</option>
              </select>
            </Field>

            <Field
              label="Page text"
              htmlFor="paste-text"
              hint={`${rawText.length} characters (minimum 200)`}
            >
              <textarea
                id="paste-text"
                rows={7}
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                placeholder="Paste the full page text here…"
                disabled={busy}
              />
            </Field>

            {error && (
              <div className="error-card" role="alert" style={{ marginBottom: 'var(--space-md)' }}>
                {error}
              </div>
            )}

            <div className="modal-actions">
              <button type="button" className="btn" onClick={onClose} disabled={busy}>
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={submit}
                disabled={busy || rawText.trim().length < 200}
              >
                {busy ? 'Parsing…' : 'Save to library'}
              </button>
            </div>
          </>
        )}
    </dialog>
  );
}
