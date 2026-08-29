'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { SellerDetail } from '@/lib/types';
import { Badge, Rating } from './ui';
import { ProgressQueue } from './ProgressQueue';
import { apiPost } from '@/lib/client-api';

interface ComplaintBucket {
  name: string;
  count: number;
  color: string;
}

export function SellerDetailView({ seller }: { seller: SellerDetail }) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<'positive' | 'negative'>('positive');
  const [deepScanRunning, setDeepScanRunning] = useState(false);
  const [deepScanUrls, setDeepScanUrls] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function startDeepScan() {
    setError(null);
    setDeepScanRunning(true);
    try {
      const res = await apiPost<{ sellerId: string; gigUrls: string[] }>('/api/sellers/deep-scan', {
        sellerId: seller.id,
      });
      if (res.gigUrls.length === 0) {
        setError('No gig URLs found in this seller catalog.');
        setDeepScanRunning(false);
      } else {
        setDeepScanUrls(res.gigUrls);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Deep scan failed to initialize.');
      setDeepScanRunning(false);
    }
  }

  const positiveReviews = useMemo(
    () => seller.reviews.filter((r) => r.stars === null || r.stars >= 4),
    [seller.reviews]
  );

  const negativeReviews = useMemo(
    () => seller.reviews.filter((r) => r.stars !== null && r.stars < 4),
    [seller.reviews]
  );

  // Naive recurring complaint keyword categorization for negative reviews
  const complaintBuckets = useMemo<ComplaintBucket[]>(() => {
    let late = 0;
    let comm = 0;
    let quality = 0;
    let price = 0;
    let other = 0;

    for (const r of negativeReviews) {
      const text = (r.text ?? '').toLowerCase();
      let matched = false;

      if (/late|delay|slow|overdue|days|time|deadline/i.test(text)) {
        late++;
        matched = true;
      }
      if (/communicat|response|respond|rude|unresponsive|message|ignore/i.test(text)) {
        comm++;
        matched = true;
      }
      if (/quality|poor|bad|terrible|amateur|mistake|error|wrong|fix|revision/i.test(text)) {
        quality++;
        matched = true;
      }
      if (/price|expensive|cost|money|refund|fee|overcharge|waste/i.test(text)) {
        price++;
        matched = true;
      }
      if (!matched) {
        other++;
      }
    }

    return [
      { name: 'Late Delivery / Time', count: late, color: 'var(--accent-amber)' },
      { name: 'Communication Issues', count: comm, color: 'var(--accent-red)' },
      { name: 'Quality / Revisions', count: quality, color: 'var(--accent-red)' },
      { name: 'Pricing / Refund', count: price, color: 'var(--accent-amber)' },
      { name: 'Other Complaints', count: other, color: 'var(--text-tertiary)' },
    ].filter((b) => b.count > 0);
  }, [negativeReviews]);

  return (
    <div>
      {/* Header */}
      <div className="page-head">
        <div>
          <div className="eyebrow">Seller Profile</div>
          <h1 style={{ fontSize: '1.75rem', marginBottom: 'var(--space-xs)' }}>
            {seller.displayName ?? `@${seller.username}`}
          </h1>
          <div style={{ display: 'flex', gap: 'var(--space-md)', flexWrap: 'wrap', alignItems: 'center', marginTop: 'var(--space-sm)' }}>
            <span className="mono subtle">@{seller.username}</span>
            {seller.level && <Badge tone="neutral">{seller.level}</Badge>}
            {seller.country && <span className="muted">{seller.country}</span>}
            <Rating stars={seller.rating} count={seller.reviewsCount} />
          </div>
        </div>

        <div className="no-print" style={{ display: 'flex', gap: 'var(--space-sm)', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-primary"
            onClick={startDeepScan}
            disabled={deepScanRunning}
          >
            {deepScanRunning ? 'Scanning catalog…' : 'Deep-Scan Catalog'}
          </button>
          <a
            className="btn"
            href={`https://www.fiverr.com/${seller.username}`}
            target="_blank"
            rel="noopener noreferrer"
            title="Open original seller profile on Fiverr"
          >
            Open on Fiverr ↗
          </a>
        </div>
      </div>

      {error && (
        <div className="error-card" style={{ marginBottom: 'var(--space-lg)' }} role="alert">
          {error}
        </div>
      )}

      {/* Deep-Scan Progress Queue */}
      {deepScanUrls && (
        <div style={{ marginBottom: 'var(--space-xl)' }}>
          <ProgressQueue
            urls={deepScanUrls}
            onComplete={() => {
              setDeepScanUrls(null);
              setDeepScanRunning(false);
              router.refresh();
            }}
            onCancel={() => {
              setDeepScanUrls(null);
              setDeepScanRunning(false);
            }}
          />
        </div>
      )}

      {/* Seller Details Card */}
      <div className="grid grid-2" style={{ marginBottom: 'var(--space-xl)', alignItems: 'start' }}>
        <div className="card">
          <h2 className="panel-title">About Seller</h2>
          <dl className="kv">
            <dt>Title</dt>
            <dd>{seller.title ?? <span className="muted">Not specified</span>}</dd>
            <dt>Member Since</dt>
            <dd>{seller.memberSince ?? <span className="muted">Not displayed</span>}</dd>
            <dt>Avg Response</dt>
            <dd>{seller.avgResponse ?? <span className="muted">Not displayed</span>}</dd>
            <dt>Last Delivery</dt>
            <dd>{seller.lastDelivery ?? <span className="muted">Not displayed</span>}</dd>
            <dt>Hourly Rate</dt>
            <dd>{seller.hourlyRate ?? <span className="muted">Not displayed</span>}</dd>
            <dt>Languages</dt>
            <dd>
              {seller.languages && seller.languages.length > 0 ? (
                seller.languages.join(', ')
              ) : (
                <span className="muted">None listed</span>
              )}
            </dd>
          </dl>

          {seller.bio && (
            <div style={{ marginTop: 'var(--space-md)', paddingTop: 'var(--space-md)', borderTop: '1px solid var(--border-muted)' }}>
              <strong style={{ fontSize: '0.8125rem', color: 'var(--text-secondary)' }}>Bio</strong>
              <p style={{ fontSize: '0.875rem', marginTop: 'var(--space-xs)', lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>
                {seller.bio}
              </p>
            </div>
          )}
        </div>

        {seller.clients && seller.clients.length > 0 && (
          <div className="card">
            <h2 className="panel-title">Among My Clients</h2>
            <ul style={{ listStyle: 'none', display: 'flex', flexWrap: 'wrap', gap: 'var(--space-xs)' }}>
              {seller.clients.map((c, i) => (
                <li key={i} className="tag-chip">
                  {c}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* Gigs in Library */}
      <section className="section" aria-labelledby="seller-gigs-heading">
        <h2 className="section-title" id="seller-gigs-heading">
          Gigs in Library ({seller.gigs.length})
        </h2>

        {seller.gigs.length === 0 ? (
          <p className="subtle">
            No gigs from this seller have been scanned into your library yet. Click "Deep-Scan Catalog" above to import them.
          </p>
        ) : (
          <div className="grid grid-3">
            {seller.gigs.map((g) => (
              <a key={g.id} href={`/gigs/${g.id}`} className="card" style={{ display: 'block' }}>
                <div style={{ fontWeight: 500, marginBottom: 'var(--space-sm)' }}>
                  {g.title ?? g.slug}
                </div>
                <div style={{ display: 'flex', gap: 'var(--space-sm)', flexWrap: 'wrap', alignItems: 'center' }}>
                  <Rating stars={g.rating} count={g.reviewsCount} />
                  {g.minPrice !== null && (
                    <span className="mono" style={{ color: 'var(--accent-green)', fontWeight: 600 }}>
                      From ${g.minPrice}
                    </span>
                  )}
                </div>
              </a>
            ))}
          </div>
        )}
      </section>

      {/* Reviews with Positive vs Negative Tabs */}
      <section className="section" aria-labelledby="seller-reviews-heading">
        <h2 className="section-title" id="seller-reviews-heading">
          Seller Reviews Analysis
        </h2>

        {/* Tabs with always-visible counts */}
        <div className="tabs" style={{ marginBottom: 'var(--space-lg)' }}>
          <button
            type="button"
            className={`tab ${activeTab === 'positive' ? 'active' : ''}`}
            onClick={() => setActiveTab('positive')}
          >
            Positive (4–5★)
            <span className="tab-count">{positiveReviews.length}</span>
          </button>
          <button
            type="button"
            className={`tab tab-negative ${activeTab === 'negative' ? 'active' : ''}`}
            onClick={() => setActiveTab('negative')}
          >
            Negative (1–3★)
            <span className="tab-count">{negativeReviews.length}</span>
          </button>
        </div>

        {/* Negative reviews recurring complaint keyword summary */}
        {activeTab === 'negative' && (
          <div className="card" style={{ marginBottom: 'var(--space-lg)', borderColor: 'var(--accent-amber)' }}>
            <h3 style={{ fontSize: '1rem', marginBottom: 'var(--space-xs)', color: 'var(--accent-amber)' }}>
              Recurring Issues Breakdown
            </h3>
            <p className="subtle" style={{ marginBottom: 'var(--space-md)' }}>
              Keyword buckets analyzed across {negativeReviews.length} negative review(s):
            </p>
            {complaintBuckets.length === 0 ? (
              <p className="subtle">No recurring complaint keywords detected in the negative reviews.</p>
            ) : (
              <div style={{ display: 'flex', gap: 'var(--space-md)', flexWrap: 'wrap' }}>
                {complaintBuckets.map((b) => (
                  <div
                    key={b.name}
                    style={{
                      background: 'var(--bg-elevated)',
                      border: '1px solid var(--border-default)',
                      borderRadius: 'var(--radius-md)',
                      padding: 'var(--space-xs) var(--space-md)',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 'var(--space-sm)',
                    }}
                  >
                    <span style={{ fontSize: '0.875rem' }}>{b.name}</span>
                    <Badge tone="amber">{b.count}</Badge>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Review list */}
        {((activeTab === 'positive' ? positiveReviews : negativeReviews).length === 0) ? (
          <p className="subtle">
            No {activeTab} reviews found in the captured data.
          </p>
        ) : (
          <div>
            {(activeTab === 'positive' ? positiveReviews : negativeReviews).map((r, i) => (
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
                  {r.gigTitle && (
                    <span className="muted" style={{ marginLeft: 'auto' }}>
                      Gig: {r.gigTitle}
                    </span>
                  )}
                </div>
                {r.text && <div className="review-text">{r.text}</div>}
                {r.sellerResponse && (
                  <div className="review-response">
                    <strong>Seller Response:</strong> {r.sellerResponse}
                  </div>
                )}
                {r.files && r.files.length > 0 && (
                  <div style={{ marginTop: 'var(--space-xs)' }}>
                    <span className="muted">Work samples: </span>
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
    </div>
  );
}
