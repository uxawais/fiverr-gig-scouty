'use client';

import { useEffect, useRef, useState } from 'react';
import { apiPost } from '@/lib/client-api';
import { Field } from './ui';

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

  const dialogRef = useRef<HTMLDivElement>(null);

  // Move focus into the dialog and close on Escape — keyboard operable.
  useEffect(() => {
    dialogRef.current?.focus();
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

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
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="paste-title"
        ref={dialogRef}
        tabIndex={-1}
      >
        <div className="modal-head">
          <h2 className="panel-title" id="paste-title" style={{ marginBottom: 0 }}>
            Paste page content
          </h2>
          <button type="button" className="btn" onClick={onClose} aria-label="Close">
            Close
          </button>
        </div>

        {savedUrl ? (
          <>
            <p className="subtle" style={{ marginBottom: 'var(--space-md)' }}>
              Saved from pasted content. This import was recorded with source{' '}
              <code>paste</code> — no proxy request was made.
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
              Open the Fiverr page in your browser, select the whole page
              (Ctrl/Cmd&nbsp;+&nbsp;A), copy it, and paste it below. The parser
              runs on the server; nothing is fetched from Fiverr.
            </p>

            <Field label="Page URL (required for plain text without a URL)" htmlFor="paste-url">
              <input
                id="paste-url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://www.fiverr.com/seller/gig-slug"
              />
            </Field>

            <Field label="What is this page?" htmlFor="paste-kind">
              <select
                id="paste-kind"
                value={kind}
                onChange={(e) => setKind(e.target.value as 'gig' | 'seller')}
              >
                <option value="gig">A gig page</option>
                <option value="seller">A seller profile page</option>
              </select>
            </Field>

            <Field
              label="Pasted content"
              htmlFor="paste-text"
              hint={`${rawText.length} characters (minimum 200)`}
            >
              <textarea
                id="paste-text"
                rows={12}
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

            <div style={{ display: 'flex', gap: 'var(--space-sm)', justifyContent: 'flex-end' }}>
              <button type="button" className="btn" onClick={onClose} disabled={busy}>
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={submit}
                disabled={busy || rawText.trim().length < 200}
              >
                {busy ? 'Parsing…' : 'Parse and save'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
