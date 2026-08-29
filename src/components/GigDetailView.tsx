'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import type { GigDetail, MoreFromSellerView } from '@/lib/types';
import { Badge, CacheBadge, Rating, StarBreakdown } from './ui';
import { HistoryChart } from './HistoryChart';
import { apiPost } from '@/lib/client-api';

export function GigDetailView({
  gig,
  cacheTtlHours,
}: {
  gig: GigDetail;
  cacheTtlHours: number;
}) {
  const router = useRouter();
  const [refreshing, setRefreshing] = useState(false);
  const [analyzingSlug, setAnalyzingSlug] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function handleForceRefresh() {
    setRefreshing(true);
    setMessage(null);
    try {
      await apiPost('/api/analyze', {
        urls: [gig.url],
        force: true,
      });
      router.refresh();
      setMessage('Gig refreshed with a new snapshot.');
    } catch (err) {
      setMessage(`Refresh failed: ${err instanceof Error ? err.message : 'Unknown error'}`);
    } finally {
      setRefreshing(false);
    }
  }

  async function handleAnalyzeMore(item: MoreFromSellerView) {
    const targetUrl = `https://www.fiverr.com/${gig.username}/${item.slug}`;
    setAnalyzingSlug(item.slug);
    setMessage(null);
    try {
      const res = await apiPost<{ results: Array<{ status: string; gigId?: string; error?: string }> }>('/api/analyze', {
        urls: [targetUrl],
        force: false,
      });
      const result = res.results[0];
      if (result.gigId) {
        router.push(`/gigs/${result.gigId}`);
      } else {
        setMessage(`Analyze status: ${result.status}${result.error ? ` (${result.error})` : ''}`);
      }
    } catch (err) {
      setMessage(`Analyze failed: ${err instanceof Error ? err.message : 'Unknown error'}`);
    } finally {
      setAnalyzingSlug(null);
    }
  }

  const allFeatureKeys = Array.from(
    new Set(gig.packages.flatMap((p) => (p.features ? Object.keys(p.features) : [])))
  ).sort();

  return (
    <div>
      {/* Breadcrumb & Header */}
      <div className="page-head">
        <div>
          {gig.categoryPath.length > 0 && (
            <div className="eyebrow">
              {gig.categoryPath.join(' › ')}
            </div>
          )}
          <h1 style={{ fontSize: '1.75rem', marginBottom: 'var(--space-xs)' }}>
            {gig.title ?? '(No title captured)'}
          </h1>
          <div style={{ display: 'flex', gap: 'var(--space-md)', flexWrap: 'wrap', alignItems: 'center', marginTop: 'var(--space-sm)' }}>
            {gig.sellerId ? (
              <a href={`/sellers/${gig.sellerId}`} style={{ fontWeight: 500 }}>
                {gig.sellerName ? `${gig.sellerName} (@${gig.username})` : `@${gig.username}`}
              </a>
            ) : (
              <span className="mono">@{gig.username}</span>
            )}
            {gig.sellerLevel && <Badge tone="neutral">{gig.sellerLevel}</Badge>}
            {gig.sellerCountry && <span className="muted">{gig.sellerCountry}</span>}
            <Rating stars={gig.rating} count={gig.reviewsCount} />
            <CacheBadge ageHours={gig.ageHours} ttlHours={cacheTtlHours} />
            <span className="muted">
              {gig.snapshotCount} snapshot{gig.snapshotCount === 1 ? '' : 's'}
            </span>
          </div>
        </div>

        <div className="no-print" style={{ display: 'flex', gap: 'var(--space-sm)', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn"
            onClick={handleForceRefresh}
            disabled={refreshing}
          >
            {refreshing ? 'Refreshing…' : 'Force refresh'}
          </button>
          <a
            className="btn"
            href={gig.url}
            target="_blank"
            rel="noopener noreferrer"
            title="Open original gig on Fiverr"
          >
            Open on Fiverr ↗
          </a>
        </div>
      </div>

      {message && (
        <div className="card" style={{ marginBottom: 'var(--space-lg)', padding: 'var(--space-sm) var(--space-md)' }}>
          <p className="subtle">{message}</p>
        </div>
      )}

      {/* Sub-Scores if parsed */}
      {gig.subScores && Object.keys(gig.subScores).length > 0 && (
        <div className="card" style={{ marginBottom: 'var(--space-lg)', display: 'flex', gap: 'var(--space-xl)', flexWrap: 'wrap' }}>
          {gig.subScores.communication !== undefined && (
            <div>
              <div className="muted" style={{ fontSize: '0.75rem', textTransform: 'uppercase' }}>Seller Communication</div>
              <div className="mono" style={{ fontSize: '1.25rem', color: 'var(--accent-green)', fontWeight: 600 }}>
                ★ {gig.subScores.communication.toFixed(1)}
              </div>
            </div>
          )}
          {gig.subScores.quality !== undefined && (
            <div>
              <div className="muted" style={{ fontSize: '0.75rem', textTransform: 'uppercase' }}>Delivery Quality</div>
              <div className="mono" style={{ fontSize: '1.25rem', color: 'var(--accent-green)', fontWeight: 600 }}>
                ★ {gig.subScores.quality.toFixed(1)}
              </div>
            </div>
          )}
          {gig.subScores.value !== undefined && (
            <div>
              <div className="muted" style={{ fontSize: '0.75rem', textTransform: 'uppercase' }}>Delivery Value</div>
              <div className="mono" style={{ fontSize: '1.25rem', color: 'var(--accent-green)', fontWeight: 600 }}>
                ★ {gig.subScores.value.toFixed(1)}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Packages Table */}
      <section className="section" aria-labelledby="packages-heading">
        <h2 className="section-title" id="packages-heading">
          Packages & Pricing
        </h2>

        {gig.packages.length === 0 ? (
          <p className="subtle">No packages were extracted for this gig.</p>
        ) : (
          <div className="compare-scroll">
            <table className="pkg-table">
              <thead>
                <tr>
                  <th style={{ width: '180px' }}>Tier</th>
                  {gig.packages.map((pkg) => (
                    <th key={pkg.id || pkg.tier} style={{ width: `${80 / gig.packages.length}%` }}>
                      <div className="pkg-tier">{pkg.tier}</div>
                      {pkg.badgeName && <div className="muted" style={{ fontSize: '0.75rem' }}>{pkg.badgeName}</div>}
                      <div className="pkg-price">
                        {pkg.price !== null ? `$${pkg.price}` : '—'}
                      </div>
                      {pkg.priceWithFees !== null && (
                        <div className="pkg-fees">
                          ${pkg.priceWithFees} incl. fees
                        </div>
                      )}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td><strong>Description</strong></td>
                  {gig.packages.map((pkg) => (
                    <td key={pkg.id || pkg.tier} style={{ fontSize: '0.8125rem' }}>
                      {pkg.descriptionText ?? <span className="muted">—</span>}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td><strong>Delivery time</strong></td>
                  {gig.packages.map((pkg) => (
                    <td key={pkg.id || pkg.tier} className="mono">
                      {pkg.deliveryDaysText ?? <span className="muted">—</span>}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td><strong>Revisions</strong></td>
                  {gig.packages.map((pkg) => (
                    <td key={pkg.id || pkg.tier} className="mono">
                      {pkg.revisions ?? <span className="muted">—</span>}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td><strong>Items</strong></td>
                  {gig.packages.map((pkg) => (
                    <td key={pkg.id || pkg.tier} className="mono">
                      {pkg.items ?? <span className="muted">—</span>}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td><strong>Concepts</strong></td>
                  {gig.packages.map((pkg) => (
                    <td key={pkg.id || pkg.tier} className="mono">
                      {pkg.concepts ?? <span className="muted">—</span>}
                    </td>
                  ))}
                </tr>

                {allFeatureKeys.map((key) => (
                  <tr key={key}>
                    <td>{key}</td>
                    {gig.packages.map((pkg) => {
                      const val = pkg.features?.[key];
                      return (
                        <td key={pkg.id || pkg.tier}>
                          {val ? (
                            <span className="feature-yes">✓</span>
                          ) : (
                            <span className="feature-no">—</span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* History Timeline & Change Feed */}
      <section className="section" aria-labelledby="history-heading">
        <h2 className="section-title" id="history-heading">
          History & Changes
        </h2>
        <div className="card">
          <HistoryChart snapshots={gig.snapshots} />

          <div style={{ marginTop: 'var(--space-xl)' }}>
            <h3 style={{ fontSize: '1rem', marginBottom: 'var(--space-sm)' }}>
              Detected Changes ({gig.changes.length})
            </h3>
            {gig.changes.length === 0 ? (
              <p className="subtle">
                No changes detected yet across {gig.snapshotCount} snapshot{gig.snapshotCount === 1 ? '' : 's'}.
              </p>
            ) : (
              <div style={{ display: 'grid', gap: 'var(--space-xs)' }}>
                {gig.changes.map((c) => (
                  <div key={c.id} className="change-row">
                    <span className="muted mono" style={{ fontSize: '0.75rem' }}>
                      {new Date(c.detectedAt).toLocaleDateString(undefined, {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                    <strong style={{ textTransform: 'capitalize' }}>{c.field.replace(/_/g, ' ')}:</strong>
                    <span className="change-old">{c.oldValue ?? '(empty)'}</span>
                    <span className="change-arrow">→</span>
                    <span className="change-new">{c.newValue ?? '(empty)'}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Description */}
      {gig.description && (
        <section className="section" aria-labelledby="about-heading">
          <h2 className="section-title" id="about-heading">
            About this Gig
          </h2>
          <div className="card" style={{ whiteSpace: 'pre-wrap', lineHeight: 1.7, fontSize: '0.9375rem' }}>
            {gig.description}
          </div>
        </section>
      )}

      {/* FAQs */}
      <section className="section" aria-labelledby="faq-heading">
        <h2 className="section-title" id="faq-heading">
          Frequently Asked Questions ({gig.faqs.length})
        </h2>
        {gig.faqs.length === 0 ? (
          <p className="subtle">No FAQs listed for this gig.</p>
        ) : (
          <div style={{ display: 'grid', gap: 'var(--space-md)' }}>
            {gig.faqs.map((faq, i) => (
              <div key={faq.id || i} className="card">
                <h3 style={{ fontSize: '1rem', marginBottom: 'var(--space-xs)', color: 'var(--text-primary)' }}>
                  {faq.question}
                </h3>
                <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem', whiteSpace: 'pre-wrap' }}>
                  {faq.answer}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Tags */}
      <section className="section" aria-labelledby="tags-heading">
        <h2 className="section-title" id="tags-heading">
          Tags
        </h2>
        {gig.tags.length === 0 ? (
          <Badge tone="neutral">Tags not displayed</Badge>
        ) : (
          <div className="tag-list">
            {gig.tags.map((t) => (
              <span key={t} className="tag-chip">
                {t}
              </span>
            ))}
          </div>
        )}
      </section>

      {/* Reviews */}
      <section className="section" aria-labelledby="reviews-heading">
        <h2 className="section-title" id="reviews-heading">
          Reviews ({gig.reviews.length} visible / {gig.reviewsCount ?? 0} total)
        </h2>

        <div className="grid grid-2" style={{ marginBottom: 'var(--space-lg)', alignItems: 'start' }}>
          <div className="card">
            <h3 style={{ fontSize: '1rem', marginBottom: 'var(--space-md)' }}>Rating Breakdown</h3>
            <StarBreakdown breakdown={gig.starBreakdown} total={gig.reviewsCount} />
          </div>

          {gig.media && (
            <div className="card">
              <h3 style={{ fontSize: '1rem', marginBottom: 'var(--space-md)' }}>Media & Assets</h3>
              <dl className="kv">
                <dt>Images</dt>
                <dd className="mono">{gig.media.images}</dd>
                <dt>Video</dt>
                <dd>{gig.media.hasVideo ? <Badge tone="green">Included</Badge> : <span className="muted">None</span>}</dd>
                <dt>PDF Samples</dt>
                <dd>
                  {gig.media.pdfSamples && gig.media.pdfSamples.length > 0 ? (
                    <ul style={{ listStyle: 'none', paddingLeft: 0 }}>
                      {gig.media.pdfSamples.map((s, i) => (
                        <li key={i} className="mono" style={{ fontSize: '0.8125rem' }}>
                          {s}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <span className="muted">None</span>
                  )}
                </dd>
              </dl>
            </div>
          )}
        </div>

        {gig.reviews.length === 0 ? (
          <p className="subtle">No individual reviews parsed on the visible page.</p>
        ) : (
          <div>
            {gig.reviews.map((r, i) => (
              <div
                key={r.id || i}
                className={`review ${r.stars !== null && r.stars < 4 ? 'is-negative' : 'is-positive'}`}
              >
                <div className="review-head">
                  <strong>{r.buyer ?? 'Anonymous'}</strong>
                  {r.country && <span className="muted">({r.country})</span>}
                  <Rating stars={r.stars} />
                  {r.ageText && <span className="muted">{r.ageText}</span>}
                  {r.pricePaid && <span className="muted mono">{r.pricePaid}</span>}
                  {r.durationText && <span className="muted mono">({r.durationText})</span>}
                </div>
                {r.text && <div className="review-text">{r.text}</div>}
                {r.sellerResponse && (
                  <div className="review-response">
                    <strong>Seller Response:</strong> {r.sellerResponse}
                  </div>
                )}
                {r.files && r.files.length > 0 && (
                  <div style={{ marginTop: 'var(--space-xs)' }}>
                    <span className="muted">Attached files: </span>
                    {r.files.map((f, idx) => (
                      <span key={idx} className="mono" style={{ fontSize: '0.75rem', marginRight: 'var(--space-sm)' }}>
                        📄 {f}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* More from this seller */}
      {gig.moreFromSeller.length > 0 && (
        <section className="section" aria-labelledby="more-heading">
          <h2 className="section-title" id="more-heading">
            More from {gig.sellerName ?? `@${gig.username}`} ({gig.moreFromSeller.length})
          </h2>
          <div className="grid grid-3">
            {gig.moreFromSeller.map((item) => (
              <div key={item.slug} className="card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                <div>
                  <div style={{ fontWeight: 500, fontSize: '0.9375rem', marginBottom: 'var(--space-sm)' }}>
                    {item.title}
                  </div>
                  <div style={{ display: 'flex', gap: 'var(--space-sm)', flexWrap: 'wrap', alignItems: 'center', marginBottom: 'var(--space-md)' }}>
                    <Rating stars={item.rating} count={item.reviewsCount} />
                    {item.fromPrice !== null && (
                      <span className="mono" style={{ color: 'var(--accent-green)', fontWeight: 600 }}>
                        From ${item.fromPrice}
                      </span>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ width: '100%' }}
                  disabled={analyzingSlug === item.slug}
                  onClick={() => handleAnalyzeMore(item)}
                >
                  {analyzingSlug === item.slug ? 'Analyzing…' : 'Analyze Gig'}
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
