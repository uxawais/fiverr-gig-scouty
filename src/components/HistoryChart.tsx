'use client';

import { useState } from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from 'recharts';
import type { SnapshotView } from '@/lib/types';

export function HistoryChart({ snapshots }: { snapshots: SnapshotView[] }) {
  const [metric, setMetric] = useState<'both' | 'rating' | 'reviews'>('both');

  if (snapshots.length < 2) {
    return (
      <div className="subtle" style={{ padding: 'var(--space-md) 0' }}>
        {snapshots.length === 1
          ? 'One snapshot saved. Refresh the gig to start tracking changes.'
          : 'No snapshots recorded yet.'}
      </div>
    );
  }

  const data = snapshots.map((s) => {
    const d = new Date(s.takenAt);
    return {
      date: d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }),
      rating: s.rating,
      reviewsCount: s.reviewsCount,
    };
  });

  return (
    <div style={{ marginTop: 'var(--space-md)' }}>
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--space-xs)', marginBottom: 'var(--space-sm)' }}>
        <button
          type="button"
          className={`btn ${metric === 'both' ? 'btn-tonal' : ''}`}
          aria-pressed={metric === 'both'}
          style={{ padding: '2px 8px', fontSize: '0.75rem' }}
          onClick={() => setMetric('both')}
        >
          All
        </button>
        <button
          type="button"
          className={`btn ${metric === 'rating' ? 'btn-tonal' : ''}`}
          aria-pressed={metric === 'rating'}
          style={{ padding: '2px 8px', fontSize: '0.75rem' }}
          onClick={() => setMetric('rating')}
        >
          Rating
        </button>
        <button
          type="button"
          className={`btn ${metric === 'reviews' ? 'btn-tonal' : ''}`}
          aria-pressed={metric === 'reviews'}
          style={{ padding: '2px 8px', fontSize: '0.75rem' }}
          onClick={() => setMetric('reviews')}
        >
          Reviews
        </button>
      </div>

      <div style={{ width: '100%', height: 260 }}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border-default)" />
            <XAxis dataKey="date" stroke="var(--text-tertiary)" fontSize={12} tickLine={false} />
            {(metric === 'both' || metric === 'rating') && (
              <YAxis
                yAxisId="left"
                domain={[0, 5]}
                stroke="var(--md-primary)"
                fontSize={12}
                tickLine={false}
                orientation="left"
              />
            )}
            {(metric === 'both' || metric === 'reviews') && (
              <YAxis
                yAxisId="right"
                stroke="var(--accent-amber)"
                fontSize={12}
                tickLine={false}
                orientation={metric === 'both' ? 'right' : 'left'}
              />
            )}
            <Tooltip
              contentStyle={{
                backgroundColor: 'var(--md-surface-lowest)',
                borderColor: 'var(--border-default)',
                borderRadius: '8px',
                color: 'var(--text-primary)',
                fontSize: '0.8125rem',
              }}
            />
            <Legend />
            {(metric === 'both' || metric === 'rating') && (
              <Line
                yAxisId="left"
                type="monotone"
                dataKey="rating"
                name="Rating (★)"
                stroke="var(--md-primary)"
                strokeWidth={2}
                dot={{ r: 4, fill: 'var(--md-primary)' }}
                activeDot={{ r: 6 }}
              />
            )}
            {(metric === 'both' || metric === 'reviews') && (
              <Line
                yAxisId={metric === 'both' ? 'right' : 'left'}
                type="monotone"
                dataKey="reviewsCount"
                name="Reviews Count"
                stroke="var(--accent-amber)"
                strokeWidth={2}
                dot={{ r: 4, fill: 'var(--accent-amber)' }}
                activeDot={{ r: 6 }}
              />
            )}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
