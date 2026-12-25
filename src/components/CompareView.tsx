'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { GigListItem } from '@/lib/types';
import { Badge, Field, Rating } from './ui';
import { apiGet } from '@/lib/client-api';

interface ComparedPackage {
  tier: 'basic' | 'standard' | 'premium';
  badgeName: string | null;
  price: number | null;
  priceWithFees: number | null;
  deliveryDaysText: string | null;
  revisions: string | null;
  items: string | null;
  concepts: string | null;
  features: Record<string, boolean> | null;
  descriptionText: string | null;
}

interface ComparedGig {
  id: string;
  username: string;
  slug: string;
  title: string | null;
  rating: number | null;
  reviewsCount: number | null;
  storedReviewCount: number;
  starBreakdown: Record<string, number> | null;
  media: { images: number; hasVideo: boolean; pdfSamples: string[] } | null;
  description: string | null;
  sellerName: string | null;
  sellerLevel: string | null;
  sellerCountry: string | null;
  packages: ComparedPackage[];
}

export function CompareView({
  allGigs,
  initialIds,
}: {
  allGigs: GigListItem[];
  initialIds: string[];
}) {
  const router = useRouter();

  const [selectedIds, setSelectedIds] = useState<string[]>(initialIds);
  const [comparedGigs, setComparedGigs] = useState<ComparedGig[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function loadComparison() {
      if (selectedIds.length === 0) {
        setComparedGigs([]);
        setLoading(false);
        setError(null);
        return;
      }

      setLoading(true);
      setError(null);
      try {
        const data = await apiGet<{ gigs: ComparedGig[] }>(
          `/api/compare?ids=${encodeURIComponent(selectedIds.join(','))}`
        );
        if (active) setComparedGigs(data.gigs);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load comparison data.');
      } finally {
        if (active) setLoading(false);
      }
    }

    loadComparison();
    return () => { active = false; };
  }, [selectedIds]);

  function addGig(id: string) {
    if (selectedIds.includes(id) || selectedIds.length >= 6) return;
    const next = [...selectedIds, id];
    setSelectedIds(next);
    router.replace(`/compare?ids=${encodeURIComponent(next.join(','))}`);
  }

  function removeGig(id: string) {
    const next = selectedIds.filter((item) => item !== id);
    setSelectedIds(next);
    router.replace(next.length > 0 ? `/compare?ids=${encodeURIComponent(next.join(','))}` : '/compare');
  }

  // All distinct features across all compared gigs
  const allFeatures = useMemo(() => {
    const set = new Set<string>();
    for (const g of comparedGigs) {
      for (const p of g.packages) {
        if (p.features) {
          for (const k of Object.keys(p.features)) {
            set.add(k);
          }
        }
      }
    }
    return Array.from(set).sort();
  }, [comparedGigs]);

  function getPkg(g: ComparedGig, tier: 'basic' | 'standard' | 'premium') {
    return g.packages.find((p) => p.tier === tier);
  }

  return (
    <div>
      <div className="page-head">
        <div>
          <h1>Compare gigs</h1>
          <p className="subtle">Compare prices, delivery times and package features.</p>
        </div>
        {selectedIds.length > 0 && (
          <button type="button" className="btn no-print" onClick={() => window.print()}>Print report</button>
        )}
      </div>
      <div className="panel compare-picker no-print">
        <Field label="Add a saved gig" htmlFor="compare-picker" hint={`${selectedIds.length} of 6 selected`}>
          <select
            id="compare-picker"
            onChange={(event) => {
              if (event.target.value) {
                addGig(event.target.value);
                event.target.value = '';
              }
            }}
            defaultValue=""
            disabled={selectedIds.length >= 6 || allGigs.every((gig) => selectedIds.includes(gig.id))}
          >
            <option value="" disabled>Choose a gig</option>
            {allGigs.filter((gig) => !selectedIds.includes(gig.id)).map((gig) => (
              <option key={gig.id} value={gig.id}>{gig.title ?? gig.slug} (@{gig.username})</option>
            ))}
          </select>
        </Field>
      </div>

      {error && (
        <div className="error-card" style={{ marginBottom: 'var(--space-lg)' }} role="alert">
          {error}
        </div>
      )}

      {selectedIds.length === 0 ? (
        <div className="card empty-state">
          <h3>No gigs selected</h3>
          <p className="subtle" style={{ marginBottom: 'var(--space-lg)' }}>
            Add saved gigs above or choose one below.
          </p>
          <div style={{ maxWidth: '400px', margin: '0 auto', textAlign: 'left' }}>
            <strong style={{ fontSize: '0.875rem', display: 'block', marginBottom: 'var(--space-sm)' }}>
              Saved gigs
            </strong>
            <div className="compare-shortlist">
              {allGigs.slice(0, 5).map((g) => (
                <button
                  key={g.id}
                  type="button"
                  className="btn compare-shortlist-item"
                  onClick={() => addGig(g.id)}
                >
                  <span className="compare-shortlist-title">
                    {g.title ?? g.slug}
                  </span>
                  <span className="muted mono">+ Add</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : loading && comparedGigs.length === 0 ? (
        <div className="card" style={{ padding: 'var(--space-xl)', textAlign: 'center' }}>
          <p className="subtle" role="status">Loading comparison…</p>
        </div>
      ) : (
        <div className="compare-scroll" role="region" aria-label="Gig comparison table" tabIndex={0}>
          <table className="compare-table">
            <thead>
              <tr>
                <th scope="col" style={{ minWidth: '124px', width: '140px' }}>Metric</th>
                {comparedGigs.map((g) => (
                  <th scope="col" key={g.id} style={{ minWidth: '192px', maxWidth: '320px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 'var(--space-xs)' }}>
                      <a href={`/gigs/${g.id}`} style={{ fontWeight: 600, fontSize: '0.9375rem', color: 'var(--text-primary)' }}>
                        {g.title ?? g.slug}
                      </a>
                      <button
                        type="button"
                        className="btn btn-text btn-icon no-print"
                        aria-label={`Remove ${g.title ?? g.slug} from comparison`}
                        onClick={() => removeGig(g.id)}
                        title="Remove from comparison"
                      >
                        ✕
                      </button>
                    </div>
                    <div className="muted mono" style={{ fontSize: '0.75rem', marginTop: 'var(--space-xs)' }}>
                      @{g.username}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {/* Seller Info */}
              <tr>
                <th>Seller</th>
                {comparedGigs.map((g) => (
                  <td key={g.id}>
                    {g.sellerName ?? `@${g.username}`}
                    {g.sellerLevel && <Badge tone="neutral" style={{ marginLeft: 'var(--space-xs)' }}>{g.sellerLevel}</Badge>}
                  </td>
                ))}
              </tr>
              <tr>
                <th>Country</th>
                {comparedGigs.map((g) => (
                  <td key={g.id}>{g.sellerCountry ?? <span className="muted">—</span>}</td>
                ))}
              </tr>
              <tr>
                <th>Rating & Reviews</th>
                {comparedGigs.map((g) => (
                  <td key={g.id}>
                    <Rating stars={g.rating} count={g.reviewsCount} />
                  </td>
                ))}
              </tr>

              {/* Basic Tier */}
              <tr style={{ background: 'var(--bg-elevated)' }}>
                <th colSpan={comparedGigs.length + 1} style={{ background: 'var(--bg-elevated)', color: 'var(--accent-green)', fontWeight: 600 }}>
                  BASIC PACKAGE
                </th>
              </tr>
              <tr>
                <th>Basic Price</th>
                {comparedGigs.map((g) => {
                  const p = getPkg(g, 'basic');
                  return (
                    <td key={g.id} className="mono" style={{ fontWeight: 600, fontSize: '1rem', color: 'var(--accent-green)' }}>
                      {p?.price !== null && p?.price !== undefined ? `$${p.price}` : '—'}
                      {p?.priceWithFees && (
                        <div className="muted mono" style={{ fontSize: '0.75rem', fontWeight: 400 }}>
                          ${p.priceWithFees} incl. fees
                        </div>
                      )}
                    </td>
                  );
                })}
              </tr>
              <tr>
                <th>Basic Delivery</th>
                {comparedGigs.map((g) => (
                  <td key={g.id} className="mono">{getPkg(g, 'basic')?.deliveryDaysText ?? '—'}</td>
                ))}
              </tr>
              <tr>
                <th>Basic Revisions</th>
                {comparedGigs.map((g) => (
                  <td key={g.id} className="mono">{getPkg(g, 'basic')?.revisions ?? '—'}</td>
                ))}
              </tr>
              <tr>
                <th>Basic Items / Concepts</th>
                {comparedGigs.map((g) => {
                  const p = getPkg(g, 'basic');
                  return (
                    <td key={g.id} className="mono">
                      {p?.items ? `${p.items} item(s)` : '—'} / {p?.concepts ? `${p.concepts} concept(s)` : '—'}
                    </td>
                  );
                })}
              </tr>
              <tr>
                <th>Basic Description</th>
                {comparedGigs.map((g) => (
                  <td key={g.id} style={{ fontSize: '0.8125rem' }}>
                    {getPkg(g, 'basic')?.descriptionText ?? <span className="muted">—</span>}
                  </td>
                ))}
              </tr>

              {/* Standard Tier */}
              <tr style={{ background: 'var(--bg-elevated)' }}>
                <th colSpan={comparedGigs.length + 1} style={{ background: 'var(--bg-elevated)', color: 'var(--accent-green)', fontWeight: 600 }}>
                  STANDARD PACKAGE
                </th>
              </tr>
              <tr>
                <th>Standard Price</th>
                {comparedGigs.map((g) => {
                  const p = getPkg(g, 'standard');
                  return (
                    <td key={g.id} className="mono" style={{ fontWeight: 600, fontSize: '1rem', color: 'var(--accent-green)' }}>
                      {p?.price !== null && p?.price !== undefined ? `$${p.price}` : '—'}
                    </td>
                  );
                })}
              </tr>
              <tr>
                <th>Standard Delivery</th>
                {comparedGigs.map((g) => (
                  <td key={g.id} className="mono">{getPkg(g, 'standard')?.deliveryDaysText ?? '—'}</td>
                ))}
              </tr>
              <tr>
                <th>Standard Revisions</th>
                {comparedGigs.map((g) => (
                  <td key={g.id} className="mono">{getPkg(g, 'standard')?.revisions ?? '—'}</td>
                ))}
              </tr>
              <tr>
                <th>Standard Items / Concepts</th>
                {comparedGigs.map((g) => {
                  const p = getPkg(g, 'standard');
                  return (
                    <td key={g.id} className="mono">
                      {p?.items ? `${p.items} item(s)` : '—'} / {p?.concepts ? `${p.concepts} concept(s)` : '—'}
                    </td>
                  );
                })}
              </tr>
              <tr>
                <th>Standard Description</th>
                {comparedGigs.map((g) => (
                  <td key={g.id} style={{ fontSize: '0.8125rem' }}>
                    {getPkg(g, 'standard')?.descriptionText ?? <span className="muted">—</span>}
                  </td>
                ))}
              </tr>

              {/* Premium Tier */}
              <tr style={{ background: 'var(--bg-elevated)' }}>
                <th colSpan={comparedGigs.length + 1} style={{ background: 'var(--bg-elevated)', color: 'var(--accent-green)', fontWeight: 600 }}>
                  PREMIUM PACKAGE
                </th>
              </tr>
              <tr>
                <th>Premium Price</th>
                {comparedGigs.map((g) => {
                  const p = getPkg(g, 'premium');
                  return (
                    <td key={g.id} className="mono" style={{ fontWeight: 600, fontSize: '1rem', color: 'var(--accent-green)' }}>
                      {p?.price !== null && p?.price !== undefined ? `$${p.price}` : '—'}
                    </td>
                  );
                })}
              </tr>
              <tr>
                <th>Premium Delivery</th>
                {comparedGigs.map((g) => (
                  <td key={g.id} className="mono">{getPkg(g, 'premium')?.deliveryDaysText ?? '—'}</td>
                ))}
              </tr>
              <tr>
                <th>Premium Revisions</th>
                {comparedGigs.map((g) => (
                  <td key={g.id} className="mono">{getPkg(g, 'premium')?.revisions ?? '—'}</td>
                ))}
              </tr>
              <tr>
                <th>Premium Items / Concepts</th>
                {comparedGigs.map((g) => {
                  const p = getPkg(g, 'premium');
                  return (
                    <td key={g.id} className="mono">
                      {p?.items ? `${p.items} item(s)` : '—'} / {p?.concepts ? `${p.concepts} concept(s)` : '—'}
                    </td>
                  );
                })}
              </tr>
              <tr>
                <th>Premium Description</th>
                {comparedGigs.map((g) => (
                  <td key={g.id} style={{ fontSize: '0.8125rem' }}>
                    {getPkg(g, 'premium')?.descriptionText ?? <span className="muted">—</span>}
                  </td>
                ))}
              </tr>

              {/* Features Matrix */}
              {allFeatures.length > 0 && (
                <>
                  <tr style={{ background: 'var(--bg-elevated)' }}>
                    <th colSpan={comparedGigs.length + 1} style={{ background: 'var(--bg-elevated)', color: 'var(--text-primary)', fontWeight: 600 }}>
                      INCLUDED FEATURES MATRIX
                    </th>
                  </tr>
                  {allFeatures.map((feat) => (
                    <tr key={feat}>
                      <th>{feat}</th>
                      {comparedGigs.map((g) => {
                        const hasInAny = g.packages.some((p) => p.features?.[feat]);
                        return (
                          <td key={g.id}>
                            {hasInAny ? (
                              <span className="feature-yes">✓ Included</span>
                            ) : (
                              <span className="feature-no">—</span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
