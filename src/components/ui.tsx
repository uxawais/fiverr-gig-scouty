/**
 * Small presentational primitives shared by every page.
 *
 * Accessibility notes (WCAG 2.2 AA):
 *  - Ratings always render a number next to the colour, never colour alone.
 *  - Skeleton loaders and live regions carry aria-busy / aria-live.
 *  - Every interactive control is a native button / a / input.
 */

import type { ReactNode } from 'react';

// ── Rating ─────────────────────────────────────────────────────────────────

export function ratingClass(stars: number | null): string {
  if (stars === null) return '';
  if (stars >= 4) return 'rating-good';
  if (stars >= 3) return 'rating-mid';
  return 'rating-bad';
}

export function Rating({
  stars,
  count,
  showStars = false,
}: {
  stars: number | null;
  count?: number | null;
  showStars?: boolean;
}) {
  if (stars === null) {
    return <span className="muted">Not shown</span>;
  }

  return (
    <span className="rating">
      <span className={ratingClass(stars)}>
        {showStars && <span className="stars" aria-hidden="true">{'★'.repeat(Math.round(stars))}</span>}
        {stars.toFixed(1)}
      </span>
      {count !== undefined && count !== null && (
        <span className="rating-count">({count})</span>
      )}
    </span>
  );
}

// ── Badges ─────────────────────────────────────────────────────────────────

export function Badge({
  children,
  tone = 'neutral',
  title,
  style,
}: {
  children: ReactNode;
  tone?: 'green' | 'amber' | 'red' | 'neutral';
  title?: string;
  style?: React.CSSProperties;
}) {
  return (
    <span className={`badge badge-${tone}`} title={title} style={style}>
      {children}
    </span>
  );
}

/** Formats a cache age into the "cached" badge shown on library rows. */
export function CacheBadge({
  ageHours,
  ttlHours = 24,
}: {
  ageHours: number | null;
  ttlHours?: number;
}) {
  if (ageHours === null) return null;

  const fresh = ttlHours > 0 && ageHours < ttlHours;
  const label = ageHours < 1
    ? `${Math.round(ageHours * 60)}m old`
    : ageHours < 48
      ? `${ageHours.toFixed(1)}h old`
      : `${Math.round(ageHours / 24)}d old`;

  return (
    <Badge tone={fresh ? 'green' : 'amber'} title="How long ago this data was fetched from Fiverr">
      {fresh ? 'cached' : 'stale'} · {label}
    </Badge>
  );
}

// ── Skeleton ───────────────────────────────────────────────────────────────

export function Skeleton({
  height = 16,
  width = '100%',
}: {
  height?: number | string;
  width?: number | string;
}) {
  return (
    <div
      className="skeleton"
      style={{ height, width, marginBottom: 'var(--space-sm)' }}
      aria-hidden="true"
    />
  );
}

export function SkeletonRows({ rows = 3 }: { rows?: number }) {
  return (
    <div aria-busy="true" aria-live="polite">
      <span className="sr-only">Loading…</span>
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} height={i === 0 ? 20 : 14} width={i === 0 ? '55%' : '85%'} />
      ))}
    </div>
  );
}

// ── Empty / error states ───────────────────────────────────────────────────

export function EmptyState({
  title,
  children,
}: {
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="empty-state">
      <h3>{title}</h3>
      {children && <div className="subtle">{children}</div>}
    </div>
  );
}

/**
 * Error card. When `onPasteFallback` is supplied the card shows the
 * "Paste content instead" action required by PROMPT.md §3.
 */
export function ErrorCard({
  message,
  code,
  onPasteFallback,
}: {
  message: string;
  code?: string;
  onPasteFallback?: () => void;
}) {
  return (
    <div className="error-card" role="alert">
      <strong style={{ display: 'block', marginBottom: 'var(--space-xs)' }}>
        {message}
      </strong>
      {code && <div className="muted mono">code: {code}</div>}
      {onPasteFallback && (
        <p className="subtle" style={{ marginTop: 'var(--space-md)' }}>
          Fiverr did not return a usable page through the reader proxy. You can
          still add this gig by pasting the page content yourself.
          <br />
          <button
            type="button"
            className="btn"
            style={{ marginTop: 'var(--space-sm)' }}
            onClick={onPasteFallback}
          >
            Paste content instead
          </button>
        </p>
      )}
    </div>
  );
}

// ── Misc ───────────────────────────────────────────────────────────────────

export function Field({
  label,
  hint,
  children,
  htmlFor,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
  htmlFor?: string;
}) {
  return (
    <div className="field">
      <label htmlFor={htmlFor}>{label}</label>
      {children}
      {hint && <span className="field-hint">{hint}</span>}
    </div>
  );
}

export function StarBreakdown({
  breakdown,
  total,
}: {
  breakdown: Record<string, number> | null;
  total: number | null;
}) {
  if (!breakdown) return <span className="muted">Not shown</span>;

  const entries = [5, 4, 3, 2, 1].map((star) => ({
    star,
    count: breakdown[String(star)] ?? 0,
  }));
  const sum = entries.reduce((acc, e) => acc + e.count, 0) || 1;

  return (
    <table style={{ maxWidth: 320 }}>
      <tbody>
        {entries.map((e) => (
          <tr key={e.star}>
            <td style={{ width: 60, borderBottom: 'none', padding: '2px 0' }}>
              <span className="muted">{e.star} ★</span>
            </td>
            <td style={{ borderBottom: 'none', padding: '2px 0' }}>
              <div className="progress-track" style={{ margin: 0 }}>
                <div
                  className="progress-fill"
                  style={{ width: `${(e.count / sum) * 100}%` }}
                />
              </div>
            </td>
            <td
              style={{
                width: 40,
                borderBottom: 'none',
                padding: '2px 0 2px 8px',
                textAlign: 'right',
              }}
            >
              <span className="muted mono">{e.count}</span>
            </td>
          </tr>
        ))}
      </tbody>
      {total !== null && (
        <tfoot>
          <tr>
            <td colSpan={3} style={{ borderBottom: 'none', paddingTop: 'var(--space-sm)' }}>
              <span className="muted">
                {total} total ratings on Fiverr · showing the most recent page only
              </span>
            </td>
          </tr>
        </tfoot>
      )}
    </table>
  );
}
