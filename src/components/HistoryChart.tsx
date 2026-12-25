'use client';

import dynamic from 'next/dynamic';
import type { SnapshotView } from '@/lib/types';

const HistoryChartPlot = dynamic(
  () => import('./HistoryChartPlot').then(({ HistoryChartPlot }) => HistoryChartPlot),
  { ssr: false }
);

export function HistoryChart({ snapshots }: { snapshots: SnapshotView[] }) {
  if (snapshots.length < 2) {
    return (
      <div className="subtle" style={{ padding: 'var(--space-md) 0' }}>
        {snapshots.length === 1
          ? 'One snapshot saved. Refresh the gig to start tracking changes.'
          : 'No snapshots recorded yet.'}
      </div>
    );
  }

  return <HistoryChartPlot snapshots={snapshots} />;
}
