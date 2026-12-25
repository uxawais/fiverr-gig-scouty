'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { apiPost } from '@/lib/client-api';
import { ANALYZE_BATCH_SIZE, MAX_ANALYZE_URLS, splitBatches } from '@/lib/batches';
import type { AnalyzeResultItem } from '@/lib/types';
import { Badge, ErrorCard, Field } from './ui';
import { ScoutIcon } from './ScoutIcon';
import { PasteImport } from './PasteImport';
import { SellerCatalog, type CatalogItem } from './SellerCatalog';

interface LookupResult {
  id: string | null;
  username: string;
  displayName: string | null;
  level: string | null;
  country: string | null;
  rating: number | null;
  reviewsCount: number | null;
  memberSince: string | null;
  gigUrls: CatalogItem[];
}

/**
 * The primary "add data" surface: paste gig URLs, look up a seller, or fall
 * back to pasting raw page content when the proxy cannot read Fiverr.
 */
export function AnalyzePanel() {
  const router = useRouter();

  const [urlsText, setUrlsText] = useState('');
  const [username, setUsername] = useState('');
  const [force, setForce] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');
  const [results, setResults] = useState<AnalyzeResultItem[] | null>(null);
  const [lookup, setLookup] = useState<LookupResult | null>(null);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteKind, setPasteKind] = useState<'gig' | 'seller'>('gig');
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

    if (list.length > MAX_ANALYZE_URLS) {
      setError({ message: `Enter up to ${MAX_ANALYZE_URLS} gig links at a time.` });
      return;
    }

    setBusy(true);
    setPasteKind('gig');
    setError(null);
    setResults(null);
    const urls = [...new Set(list)];
    const items: AnalyzeResultItem[] = [];
    let processed = 0;
    const showResults = () => {
      if (items.length) setResults(items);
      setUrlsText([
        ...items.filter((item) => item.status === 'error').map((item) => item.url),
        ...urls.slice(processed),
      ].join('\n'));
      if (items.some((item) => item.gigId)) router.refresh();
    };

    try {
      for (const batch of splitBatches(urls, ANALYZE_BATCH_SIZE)) {
        setProgress(`${forceRefresh ? 'Refreshing' : 'Analyzing'} gigs (${processed}/${urls.length})…`);
        const data = await apiPost<{ results: AnalyzeResultItem[] }>('/api/analyze', {
          urls: batch,
          force: forceRefresh,
        });
        items.push(...data.results);
        processed += batch.length;
      }
      showResults();
    } catch (e) {
      showResults();
      setError({
        message: e instanceof Error ? e.message : 'Analyze failed.',
        code: e instanceof Error ? (e as { code?: string }).code : undefined,
      });
    } finally {
      setProgress('');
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
    setPasteKind('seller');
    setError(null);
    setLookup(null);
    setProgress(`Looking up @${handle}…`);

    try {
      const data = await apiPost<{
        seller: Omit<LookupResult, 'gigUrls'>;
        gigUrls: CatalogItem[];
      }>('/api/sellers/lookup', { username: handle });

      setLookup({ ...data.seller, gigUrls: data.gigUrls });
      setProgress('');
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
    <section className="panel add-panel" id="add-from-fiverr" aria-labelledby="analyze-heading">
      <div className="section-head">
        <span className="surface-icon"><ScoutIcon name="plus" /></span>
        <h2 id="analyze-heading">Add from Fiverr</h2>
      </div>

      <div className="add-grid">
        <form className="add-form" onSubmit={(event) => {
          event.preventDefault();
          if (!busy) void runAnalyze(parseUrls(), force);
        }}>
          <Field label="Gig links" htmlFor="urls" hint="Paste a full gig link (seller/gig-name) per line. For profile links, use Seller.">
            <textarea
              id="urls"
              rows={2}
              value={urlsText}
              onChange={(event) => setUrlsText(event.target.value)}
              placeholder="https://www.fiverr.com/seller/gig"
              disabled={busy}
            />
          </Field>
          <div className="section-actions">
            <label className="checkbox-row">
              <input type="checkbox" checked={force} onChange={(event) => setForce(event.target.checked)} disabled={busy} />
              Fetch fresh data
            </label>
            <button type="button" className="btn btn-text" disabled={busy} onClick={() => {
              setPasteKind('gig');
              setPasteSeed(undefined);
              setPasteOpen(true);
            }}>
              Paste page text
            </button>
            <button type="submit" className="btn btn-primary" disabled={busy}>
              <ScoutIcon name="link" /> Analyze gigs
            </button>
          </div>
        </form>

        <form className="add-form" onSubmit={(event) => {
          event.preventDefault();
          if (!busy) void runLookup();
        }}>
          <Field label="Seller" htmlFor="username" hint="Enter a Fiverr username or profile link.">
            <input
              id="username"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              placeholder="Username or profile link"
              disabled={busy}
            />
          </Field>
          <button type="submit" className="btn btn-tonal" disabled={busy}>
            <ScoutIcon name="person" /> Find seller
          </button>
        </form>
      </div>

      <div className="add-feedback" aria-live="polite" aria-atomic="true">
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
          <h3 className="panel-title">Gig results</h3>
          <ul className="add-results">
            {results.map((r) => (
              <li
                key={r.url}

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
                    Saved copy, {r.snapshotAgeHours.toFixed(1)}h old
                  </span>
                )}
                {r.error && <span className="muted">{r.error}</span>}
                {r.status === 'error' && r.code !== 'invalid_url' && r.code !== 'not_fiverr' && (
                  <button type="button" onClick={() => {
                    setPasteKind('gig');
                    setPasteSeed(r.url);
                    setPasteOpen(true);
                  }}>Paste page text</button>
                )}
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
            <dd>{lookup.level ?? <span className="muted">Not listed</span>}</dd>
            <dt>Country</dt>
            <dd>{lookup.country ?? <span className="muted">Not listed</span>}</dd>
            <dt>Profile rating</dt>
            <dd>
              {lookup.rating !== null ? (
                <span className="mono">
                  {lookup.rating.toFixed(1)} ({lookup.reviewsCount ?? 0})
                </span>
              ) : (
                <span className="muted">Not listed</span>
              )}
            </dd>
            <dt>Member since</dt>
            <dd>{lookup.memberSince ?? <span className="muted">Not listed</span>}</dd>
          </dl>

          {lookup.id && <a className="btn" href={`/sellers/${lookup.id}`}>Open seller report</a>}
          <SellerCatalog gigs={lookup.gigUrls} />
        </div>
      )}

      {pasteOpen && (
        <PasteImport
          initialKind={pasteKind}
          seedUrl={pasteSeed}
          onClose={() => setPasteOpen(false)}
          onSaved={() => router.refresh()}
        />
      )}
    </section>
  );
}
