'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { GigListItem, SellerListItem } from '@/lib/types';
import { Badge, CacheBadge, EmptyState, Field, Rating } from './ui';
import { AnalyzePanel } from './AnalyzePanel';

function formatRange(min: number | null, max: number | null): string {
  if (min === null && max === null) return 'No packages parsed';
  if (min === max) return `$${min}`;
  return `$${min ?? '?'} – $${max ?? '?'}`;
}

/**
 * The library: every gig and seller we have saved, with search, filters,
 * cache-age badges, force refresh and multi-select for comparison/export.
 */
export function Dashboard({
  initialGigs,
  initialSellers,
  cacheTtlHours,
}: {
  initialGigs: GigListItem[];
  initialSellers: SellerListItem[];
  cacheTtlHours: number;
}) {
  const router = useRouter();

  const [gigs, setGigs] = useState(initialGigs);
  const [query, setQuery] = useState('');
  const [tagFilter, setTagFilter] = useState('');
  const [countryFilter, setCountryFilter] = useState('');
  const [minRating, setMinRating] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [refreshing, setRefreshing] = useState<string | null>(null);

  const allTags = useMemo(
    () => Array.from(new Set(gigs.flatMap((g) => g.tags))).sort(),
    [gigs]
  );
  const allCountries = useMemo(
    () =>
      Array.from(
        new Set(gigs.map((g) => g.sellerCountry).filter((c): c is string => Boolean(c)))
      ).sort(),
    [gigs]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const minR = minRating === '' ? null : Number(minRating);
    const maxP = maxPrice === '' ? null : Number(maxPrice);

    return gigs.filter((g) => {
      if (q) {
        const haystack = `${g.title ?? ''} ${g.username} ${g.slug} ${g.sellerName ?? ''}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      if (tagFilter && !g.tags.includes(tagFilter)) return false;
      if (countryFilter && g.sellerCountry !== countryFilter) return false;
      if (minR !== null && (g.rating === null || g.rating < minR)) return false;
      if (maxP !== null && (g.minPrice === null || g.minPrice > maxP)) return false;
      return true;
    });
  }, [gigs, query, tagFilter, countryFilter, minRating, maxPrice]);

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function forceRefresh(gig: GigListItem) {
    setRefreshing(gig.id);
    try {
      const res = await fetch('/api/analyze', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ urls: [gig.url], force: true }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        window.alert(
          `Refresh failed: ${body?.error ?? res.status}${
            body?.code ? ` (${body.code})` : ''
          }\n\nYou can paste the page content instead if Fiverr keeps failing.`
        );
      }
      router.refresh();
      const fresh = await fetch('/api/gigs', { credentials: 'same-origin' });
      if (fresh.ok) {
        const data = (await fresh.json()) as { gigs: GigListItem[] };
        setGigs(data.gigs);
      }
    } finally {
      setRefreshing(null);
    }
  }

  function exportUrl(format: 'csv' | 'json'): string {
    const ids = Array.from(selected);
    return ids.length > 0
      ? `/api/export/${format}?ids=${encodeURIComponent(ids.join(','))}`
      : `/api/export/${format}`;
  }

  const hasFilters =
    Boolean(query) || Boolean(tagFilter) || Boolean(countryFilter) || Boolean(minRating) || Boolean(maxPrice);

  return (
    <>
      <div className="page-head">
        <div>
          <div className="eyebrow">Library</div>
          <h1>Fiverr Gig Scout</h1>
          <p className="subtle">
            {gigs.length} gig{gigs.length === 1 ? '' : 's'} · {initialSellers.length} seller
            {initialSellers.length === 1 ? '' : 's'} saved
          </p>
        </div>
        <div className="no-print" style={{ display: 'flex', gap: 'var(--space-sm)', flexWrap: 'wrap' }}>
          <a className="btn" href={exportUrl('csv')}>
            Export CSV
          </a>
          <a className="btn" href={exportUrl('json')}>
            Export JSON
          </a>
          <a
            className="btn"
            href={selected.size >= 2 ? `/compare?ids=${Array.from(selected).join(',')}` : '#'}
            aria-disabled={selected.size < 2}
            style={selected.size < 2 ? { opacity: 0.5, pointerEvents: 'none' } : undefined}
          >
            Compare {selected.size > 0 ? `(${selected.size})` : ''}
          </a>
        </div>
      </div>

      <AnalyzePanel onDone={() => router.refresh()} />

      {initialSellers.length > 0 && (
        <section className="section" aria-labelledby="sellers-heading">
          <h2 className="section-title" id="sellers-heading">
            Sellers
          </h2>
          <div className="grid grid-3">
            {initialSellers.map((s) => (
              <a
                key={s.id}
                href={`/sellers/${s.id}`}
                className="card"
                style={{ display: 'block' }}
              >
                <div style={{ fontWeight: 500, marginBottom: 'var(--space-xs)' }}>
                  {s.displayName ?? `@${s.username}`}
                </div>
                <div className="muted mono" style={{ marginBottom: 'var(--space-sm)' }}>
                  @{s.username}
                </div>
                <div style={{ display: 'flex', gap: 'var(--space-sm)', flexWrap: 'wrap', alignItems: 'center' }}>
                  <Rating stars={s.rating} count={s.reviewsCount} />
                  {s.level && <Badge tone="neutral">{s.level}</Badge>}
                  {s.country && <span className="muted">{s.country}</span>}
                </div>
                <div className="muted" style={{ marginTop: 'var(--space-sm)' }}>
                  {s.gigCount} gig{s.gigCount === 1 ? '' : 's'} in library
                </div>
              </a>
            ))}
          </div>
        </section>
      )}

      <section className="section" aria-labelledby="gigs-heading">
        <h2 className="section-title" id="gigs-heading">
          Gigs
        </h2>

        {gigs.length === 0 ? (
          <EmptyState title="No gigs saved yet">
            Paste a Fiverr gig URL above, or look up a seller to see their whole
            catalog.
          </EmptyState>
        ) : (
          <>
            <div className="toolbar">
              <div className="field" style={{ flex: '2 1 240px' }}>
                <label htmlFor="q">Search</label>
                <input
                  id="q"
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Title, seller or slug"
                />
              </div>

              <Field label="Tag" htmlFor="tag-filter">
                <select
                  id="tag-filter"
                  value={tagFilter}
                  onChange={(e) => setTagFilter(e.target.value)}
                >
                  <option value="">All tags</option>
                  {allTags.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </Field>

              <Field label="Country" htmlFor="country-filter">
                <select
                  id="country-filter"
                  value={countryFilter}
                  onChange={(e) => setCountryFilter(e.target.value)}
                >
                  <option value="">All countries</option>
                  {allCountries.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </Field>

              <Field label="Min rating" htmlFor="min-rating">
                <select
                  id="min-rating"
                  value={minRating}
                  onChange={(e) => setMinRating(e.target.value)}
                >
                  <option value="">Any</option>
                  <option value="5">5.0</option>
                  <option value="4.5">4.5+</option>
                  <option value="4">4.0+</option>
                  <option value="3">3.0+</option>
                </select>
              </Field>

              <Field label="Max entry price" htmlFor="max-price">
                <input
                  id="max-price"
                  type="number"
                  min={0}
                  value={maxPrice}
                  onChange={(e) => setMaxPrice(e.target.value)}
                  placeholder="Any"
                />
              </Field>

              {hasFilters && (
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    setQuery('');
                    setTagFilter('');
                    setCountryFilter('');
                    setMinRating('');
                    setMaxPrice('');
                  }}
                  style={{ marginBottom: 0 }}
                >
                  Clear filters
                </button>
              )}
            </div>

            <p className="subtle" style={{ marginBottom: 'var(--space-md)' }}>
              Showing {filtered.length} of {gigs.length} gigs
              {selected.size > 0 && ` · ${selected.size} selected`}
            </p>

            {filtered.length === 0 ? (
              <EmptyState title="No gigs match those filters">
                Try clearing a filter or searching for something else.
              </EmptyState>
            ) : (
              <ul style={{ listStyle: 'none', display: 'grid', gap: 'var(--space-md)' }}>
                {filtered.map((gig) => (
                  <li
                    key={gig.id}
                    className={`gig-row${selected.has(gig.id) ? ' selected' : ''}`}
                  >
                    <input
                      type="checkbox"
                      checked={selected.has(gig.id)}
                      onChange={() => toggle(gig.id)}
                      aria-label={`Select ${gig.title ?? gig.slug} for comparison`}
                      style={{ width: 'auto' }}
                    />

                    <div style={{ minWidth: 0 }}>
                      <a href={`/gigs/${gig.id}`} className="gig-row-title">
                        {gig.title ?? '(no title captured)'}
                      </a>
                      <div className="gig-row-url">{gig.url}</div>

                      <div
                        style={{
                          display: 'flex',
                          gap: 'var(--space-md)',
                          flexWrap: 'wrap',
                          alignItems: 'center',
                          marginTop: 'var(--space-sm)',
                        }}
                      >
                        <Rating stars={gig.rating} count={gig.reviewsCount} />
                        <span className="muted mono">{formatRange(gig.minPrice, gig.maxPrice)}</span>
                        {gig.sellerName && <span className="muted">{gig.sellerName}</span>}
                        {gig.sellerLevel && <Badge tone="neutral">{gig.sellerLevel}</Badge>}
                        {gig.sellerCountry && <span className="muted">{gig.sellerCountry}</span>}
                        <CacheBadge ageHours={gig.ageHours} ttlHours={cacheTtlHours} />
                        <span className="muted">
                          {gig.snapshotCount} snapshot{gig.snapshotCount === 1 ? '' : 's'}
                        </span>
                      </div>

                      {gig.tags.length > 0 && (
                        <div className="tag-list">
                          {gig.tags.map((t) => (
                            <span key={t} className="tag-chip">
                              {t}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="gig-row-actions no-print" style={{ display: 'flex', gap: 'var(--space-sm)' }}>
                      <button
                        type="button"
                        className="btn"
                        onClick={() => forceRefresh(gig)}
                        disabled={refreshing === gig.id}
                      >
                        {refreshing === gig.id ? 'Refreshing…' : 'Force refresh'}
                      </button>
                      <a className="btn" href={`/gigs/${gig.id}`}>
                        Open
                      </a>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </section>
    </>
  );
}
