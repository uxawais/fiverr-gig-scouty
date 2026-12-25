'use client';

import { useMemo, useState } from 'react';
import { RefreshGig } from './RefreshGig';
import type { GigListItem, SellerListItem } from '@/lib/types';
import { Badge, CacheBadge, EmptyState, Field, Rating } from './ui';
import { AnalyzePanel } from './AnalyzePanel';
import { ScoutIcon } from './ScoutIcon';

function formatRange(min: number | null, max: number | null): string {
  if (min === null && max === null) return 'No price listed';
  if (min === max) return `$${min}`;
  return `$${min ?? '?'} – $${max ?? '?'}`;
}

/**
 * The library: every gig and seller we have saved, with search, filters,
 * cache-age badges, force refresh and multi-select for comparison/export.
 */
export function Dashboard({
  initialGigs: gigs,
  initialSellers,
  cacheTtlHours,
}: {
  initialGigs: GigListItem[];
  initialSellers: SellerListItem[];
  cacheTtlHours: number;
}) {
  const [query, setQuery] = useState('');
  const [tagFilter, setTagFilter] = useState('');
  const [countryFilter, setCountryFilter] = useState('');
  const [minRating, setMinRating] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [selected, setSelected] = useState<Set<string>>(new Set());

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
          <h1>Library</h1>
          <p className="subtle">Save gigs and sellers to compare later.</p>
        </div>
        <div className="page-actions no-print">
          <a className="btn btn-text" href="#gigs-heading">Gigs ({gigs.length})</a>
          {initialSellers.length > 0 && <a className="btn btn-text" href="#sellers-heading">Sellers ({initialSellers.length})</a>}
          <a className="btn btn-primary" href="#add-from-fiverr"><ScoutIcon name="plus" /> Add from Fiverr</a>
        </div>
      </div>

      <AnalyzePanel />

      <section className="section" aria-labelledby="gigs-heading">
        <div className="section-head">
          <h2 className="section-title" id="gigs-heading">Saved gigs</h2>
          <div className="section-actions no-print" aria-label={selected.size ? 'Export selected gigs' : 'Export library'}>
            <a className="btn btn-text" href={exportUrl('csv')} download>
              <ScoutIcon name="download" /> Export CSV
            </a>
            <a className="btn btn-text" href={exportUrl('json')} download>Export JSON</a>
          </div>
        </div>

        {gigs.length === 0 ? (
          <EmptyState title="No gigs saved yet">
            Add a gig link or find a seller above.
          </EmptyState>
        ) : (
          <>
            <div className="toolbar">
              <div className="field search-field">
                <label htmlFor="q">Search gigs</label>
                <div className="search-control">
                  <ScoutIcon name="search" />
                  <input
                    id="q"
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Title or seller"
                  />
                </div>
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

              <Field label="Max price ($)" htmlFor="max-price">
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
                  className="btn btn-text clear-filters"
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

            <div className="library-results">
              <p className="subtle" aria-live="polite">
                {filtered.length} of {gigs.length} gigs{selected.size > 0 && ` · ${selected.size} selected`}
              </p>
              <div className="section-actions no-print">
                {selected.size > 0 && <button type="button" className="btn btn-text" onClick={() => setSelected(new Set())}>Clear selection</button>}
                <a
                  className="btn btn-tonal"
                  href={selected.size >= 2 && selected.size <= 6 ? `/compare?ids=${encodeURIComponent(Array.from(selected).join(','))}` : undefined}
                  aria-disabled={selected.size < 2 || selected.size > 6}
                >
                  <ScoutIcon name="compare" />
                  {selected.size > 6 ? 'Select at most 6' : `Compare (${selected.size})`}
                </a>
              </div>
            </div>

            {filtered.length === 0 ? (
              <EmptyState title="No matching gigs">
                Change the search or clear your filters.
              </EmptyState>
            ) : (
              <ul className="gig-list">
                {filtered.map((gig) => (
                  <li
                    key={gig.id}
                    className={`gig-row${selected.has(gig.id) ? ' selected' : ''}`}
                  >
                    <label className="gig-check">
                      <input
                        type="checkbox"
                        checked={selected.has(gig.id)}
                        onChange={() => toggle(gig.id)}
                        aria-label={`Select ${gig.title ?? gig.slug} for comparison`}
                      />
                    </label>

                    <div style={{ minWidth: 0 }}>
                      <a href={`/gigs/${gig.id}`} className="gig-row-title">
                        {gig.title ?? gig.slug}
                      </a>
                      <div className="gig-row-url">{gig.url}</div>

                      <div className="gig-metadata">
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

                    <div className="gig-row-actions no-print">
                      <RefreshGig url={gig.url} />
                      <a className="btn btn-tonal" href={`/gigs/${gig.id}`} aria-label={`Open ${gig.title ?? gig.slug}`}>
                        Open <ScoutIcon name="chevron" />
                      </a>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </section>
      {initialSellers.length > 0 && (
        <section className="section" aria-labelledby="sellers-heading">
          <h2 className="section-title" id="sellers-heading">Saved sellers</h2>
          <div className="grid grid-3">
            {initialSellers.map((seller) => (
              <a key={seller.id} href={`/sellers/${seller.id}`} className="card seller-card">
                <div className="seller-card-heading">
                  <span className="surface-icon"><ScoutIcon name="person" /></span>
                  <div>
                    <h3>{seller.displayName ?? seller.username}</h3>
                    <span className="muted">@{seller.username}</span>
                  </div>
                </div>
                <div className="seller-card-meta">
                  <Rating stars={seller.rating} count={seller.reviewsCount} />
                  {seller.level && <Badge>{seller.level}</Badge>}
                  {seller.country && <span className="muted">{seller.country}</span>}
                </div>
                <p className="muted seller-gig-total">{seller.gigCount} saved {seller.gigCount === 1 ? 'gig' : 'gigs'}</p>
              </a>
            ))}
          </div>
        </section>
      )}
    </>
  );
}
