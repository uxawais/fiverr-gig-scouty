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
          ? 'Only 1 snapshot recorded so far. Run "Force refresh" or re-analyze later to build a history timeline.'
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
          className={`btn ${metric === 'both' ? 'btn-primary' : ''}`}
          style={{ padding: '2px 8px', fontSize: '0.75rem' }}
          onClick={() => setMetric('both')}
        >
          All
        </button>
        <button
          type="button"
          className={`btn ${metric === 'rating' ? 'btn-primary' : ''}`}
          style={{ padding: '2px 8px', fontSize: '0.75rem' }}
          onClick={() => setMetric('rating')}
        >
          Rating
        </button>
        <button
          type="button"
          className={`btn ${metric === 'reviews' ? 'btn-primary' : ''}`}
          style={{ padding: '2px 8px', fontSize: '0.75rem' }}
          onClick={() => setMetric('reviews')}
        >
          Reviews
        </button>
      </div>

      <div style={{ width: '100%', height: 260 }}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#21262d" />
            <XAxis dataKey="date" stroke="#8b949e" fontSize={12} tickLine={false} />
            {(metric === 'both' || metric === 'rating') && (
              <YAxis
                yAxisId="left"
                domain={[0, 5]}
                stroke="#1dbf73"
                fontSize={12}
                tickLine={false}
                orientation="left"
              />
            )}
            {(metric === 'both' || metric === 'reviews') && (
              <YAxis
                yAxisId="right"
                stroke="#e3a008"
                fontSize={12}
                tickLine={false}
                orientation={metric === 'both' ? 'right' : 'left'}
              />
            )}
            <Tooltip
              contentStyle={{
                backgroundColor: '#161b22',
                borderColor: '#30363d',
                borderRadius: '8px',
                color: '#e6edf3',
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
                stroke="#1dbf73"
                strokeWidth={2}
                dot={{ r: 4, fill: '#1dbf73' }}
                activeDot={{ r: 6 }}
              />
            )}
            {(metric === 'both' || metric === 'reviews') && (
              <Line
                yAxisId={metric === 'both' ? 'right' : 'left'}
                type="monotone"
                dataKey="reviewsCount"
                name="Reviews Count"
                stroke="#e3a008"
                strokeWidth={2}
                dot={{ r: 4, fill: '#e3a008' }}
                activeDot={{ r: 6 }}
              />
            )}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
