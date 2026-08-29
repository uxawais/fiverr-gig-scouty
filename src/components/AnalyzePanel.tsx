'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { apiPost } from '@/lib/client-api';
import type { AnalyzeResultItem } from '@/lib/types';
import { Badge, ErrorCard, Field } from './ui';
import { PasteImport } from './PasteImport';

interface LookupResult {
  sellerId: string | null;
  username: string;
  displayName: string | null;
  level: string | null;
  country: string | null;
  rating: number | null;
  reviewsCount: number | null;
  memberSince: string | null;
  gigUrls: string[];
}

/**
 * The primary "add data" surface: paste gig URLs, look up a seller, or fall
 * back to pasting raw page content when the proxy cannot read Fiverr.
 */
export function AnalyzePanel({ onDone }: { onDone?: () => void }) {
  const router = useRouter();

  const [urlsText, setUrlsText] = useState('');
  const [username, setUsername] = useState('');
  const [force, setForce] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');
  const [results, setResults] = useState<AnalyzeResultItem[] | null>(null);
  const [lookup, setLookup] = useState<LookupResult | null>(null);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteSeed, setPasteSeed] = useState<string | undefined>();
  const [error, setError] = useState<{ message: string; code?: string } | null>(null);

  function parseUrls(): string[] {
    return urlsText
      .split(/[\n,\s]+/)
      .map((s) => s.trim())
      .filter(Boolean);
  }

  async function runAnalyze(list: string[], forceRefresh: boolean) {
    if (list.length === 0) {
      setError({ message: 'Paste at least one Fiverr gig URL first.' });
      return;
    }

    setBusy(true);
    setError(null);
    setResults(null);
    setProgress(
      forceRefresh
        ? `Re-fetching ${list.length} gig(s), ignoring cached copies…`
        : `Analyzing ${list.length} gig(s)…`
    );

    try {
      const data = await apiPost<{ results: AnalyzeResultItem[] }>('/api/analyze', {
        urls: list,
        force: forceRefresh,
      });
      setResults(data.results);
      setProgress('');
      setUrlsText('');
      onDone?.();
      router.refresh();
    } catch (e) {
      setProgress('');
      setError({
        message: e instanceof Error ? e.message : 'Analyze failed.',
        code: e instanceof Error ? (e as { code?: string }).code : undefined,
      });
    } finally {
      setBusy(false);
    }
  }

  async function runLookup() {
    const handle = username.trim();
    if (!handle) {
      setError({ message: 'Enter a Fiverr username first.' });
      return;
    }

    setBusy(true);
    setError(null);
    setLookup(null);
    setProgress(`Looking up @${handle}…`);

    try {
      const data = await apiPost<{
        seller: Omit<LookupResult, 'gigUrls'>;
        gigUrls: string[];
      }>('/api/sellers/lookup', { username: handle });

      setLookup({ ...data.seller, gigUrls: data.gigUrls });
      setProgress('');
      onDone?.();
      router.refresh();
    } catch (e) {
      setProgress('');
      setError({
        message: e instanceof Error ? e.message : 'Seller lookup failed.',
        code: e instanceof Error ? (e as { code?: string }).code : undefined,
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel" aria-labelledby="analyze-heading">
      <h2 className="panel-title" id="analyze-heading">
        Add data
      </h2>

      <Field
        label="Fiverr gig URLs"
        htmlFor="urls"
        hint="One per line. Only fiverr.com links are accepted — pages are read through the r.jina.ai reader proxy."
      >
        <textarea
          id="urls"
          rows={4}
          value={urlsText}
          onChange={(e) => setUrlsText(e.target.value)}
          placeholder={'https://www.fiverr.com/zishrat11/do-price-tag-hang-tag-and-clothing-label-design\nhttps://www.fiverr.com/beenarahim/design-clothing-tags-hang-tags-and-clothing-labels'}
          disabled={busy}
        />
      </Field>

      <div style={{ display: 'flex', gap: 'var(--space-md)', flexWrap: 'wrap', alignItems: 'center' }}>
        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={force}
            onChange={(e) => setForce(e.target.checked)}
            disabled={busy}
          />
          Force refresh (ignore cached copies)
        </label>

        <div style={{ display: 'flex', gap: 'var(--space-sm)', marginLeft: 'auto', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn"
            onClick={() => {
              setPasteSeed(undefined);
              setPasteOpen(true);
            }}
            disabled={busy}
          >
            Paste import
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => runAnalyze(parseUrls(), force)}
            disabled={busy}
          >
            {busy ? 'Working…' : 'Analyze gigs'}
          </button>
        </div>
      </div>

      <hr style={{ border: 'none', borderTop: '1px solid var(--border-default)', margin: 'var(--space-lg) 0' }} />

      <div style={{ display: 'flex', gap: 'var(--space-md)', alignItems: 'flex-end', flexWrap: 'wrap' }}>
        <div style={{ flex: '1 1 220px' }}>
          <Field
            label="Seller username"
            htmlFor="username"
            hint="e.g. zishrat11, @zishrat11, or a full profile URL"
          >
            <input
              id="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="zishrat11"
              disabled={busy}
            />
          </Field>
        </div>
        <button
          type="button"
          className="btn"
          onClick={runLookup}
          disabled={busy}
          style={{ marginBottom: 'var(--space-md)' }}
        >
          Look up seller
        </button>
      </div>

      {/* aria-live keeps screen-reader users informed during long fetches. */}
      <div aria-live="polite" aria-atomic="true" style={{ minHeight: '1.5rem' }}>
        {progress && <p className="subtle">{progress}</p>}
      </div>

      {error && (
        <div style={{ marginTop: 'var(--space-md)' }}>
          <ErrorCard
            message={error.message}
            code={error.code}
            onPasteFallback={() => {
              setPasteSeed(undefined);
              setPasteOpen(true);
            }}
          />
        </div>
      )}

      {results && (
        <div style={{ marginTop: 'var(--space-md)' }}>
          <h3 className="panel-title">Results</h3>
          <ul style={{ listStyle: 'none' }}>
            {results.map((r) => (
              <li
                key={r.url}
                style={{
                  display: 'flex',
                  gap: 'var(--space-sm)',
                  alignItems: 'baseline',
                  flexWrap: 'wrap',
                  padding: 'var(--space-xs) 0',
                  borderBottom: '1px solid var(--border-muted)',
                }}
              >
                <Badge
                  tone={
                    r.status === 'error'
                      ? 'red'
                      : r.status === 'cached'
                        ? 'neutral'
                        : r.status === 'updated'
                          ? 'amber'
                          : 'green'
                  }
                >
                  {r.status}
                </Badge>
                {r.gigId ? (
                  <a href={`/gigs/${r.gigId}`} className="mono" style={{ fontSize: '0.8125rem' }}>
                    {r.url}
                  </a>
                ) : (
                  <span className="mono" style={{ fontSize: '0.8125rem', color: 'var(--text-secondary)' }}>
                    {r.url}
                  </span>
                )}
                {r.changeCount !== undefined && r.changeCount > 0 && (
                  <span className="muted">{r.changeCount} change(s) recorded</span>
                )}
                {r.snapshotAgeHours !== undefined && (
                  <span className="muted">
                    served from cache, {r.snapshotAgeHours.toFixed(1)}h old
                  </span>
                )}
                {r.error && <span className="muted">{r.error}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}

      {lookup && (
        <div style={{ marginTop: 'var(--space-lg)' }}>
          <h3 className="panel-title">
            @{lookup.username}
            {lookup.displayName && (
              <span className="subtle" style={{ fontWeight: 400 }}>
                {' '}
                · {lookup.displayName}
              </span>
            )}
          </h3>
          <dl className="kv" style={{ marginBottom: 'var(--space-md)' }}>
            <dt>Level</dt>
            <dd>{lookup.level ?? <span className="muted">Not displayed</span>}</dd>
            <dt>Country</dt>
            <dd>{lookup.country ?? <span className="muted">Not displayed</span>}</dd>
            <dt>Profile rating</dt>
            <dd>
              {lookup.rating !== null ? (
                <span className="mono">
                  {lookup.rating.toFixed(1)} ({lookup.reviewsCount ?? 0})
                </span>
              ) : (
                <span className="muted">Not displayed</span>
              )}
            </dd>
            <dt>Member since</dt>
            <dd>{lookup.memberSince ?? <span className="muted">Not displayed on profile page</span>}</dd>
          </dl>

          <p className="subtle" style={{ marginBottom: 'var(--space-sm)' }}>
            Found {lookup.gigUrls.length} gig(s) in the catalog:
          </p>
          <div style={{ display: 'flex', gap: 'var(--space-sm)', flexWrap: 'wrap', marginBottom: 'var(--space-md)' }}>
            {lookup.sellerId && (
              <a className="btn" href={`/sellers/${lookup.sellerId}`}>
                Open seller report
              </a>
            )}
            {lookup.gigUrls.length > 0 && (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => runAnalyze(lookup.gigUrls, false)}
                disabled={busy}
              >
                Analyze all {lookup.gigUrls.length} gigs
              </button>
            )}
          </div>
          <ul style={{ listStyle: 'none' }}>
            {lookup.gigUrls.map((u) => (
              <li key={u} className="mono muted" style={{ wordBreak: 'break-all' }}>
                {u}
              </li>
            ))}
          </ul>
        </div>
      )}

      {pasteOpen && (
        <PasteImport
          seedUrl={pasteSeed}
          onClose={() => setPasteOpen(false)}
          onSaved={() => {
            setPasteOpen(false);
            onDone?.();
            router.refresh();
          }}
        />
      )}
    </section>
  );
}
