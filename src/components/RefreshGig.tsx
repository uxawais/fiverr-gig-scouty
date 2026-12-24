'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { analyzeGig } from '@/lib/client-api';
import { PasteImport } from './PasteImport';

export function RefreshGig({ url }: { url: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [paste, setPaste] = useState(false);

  async function refresh() {
    setError('');
    setBusy(true);
    try {
      await analyzeGig(url, true);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Refresh failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <button type="button" className="btn" onClick={refresh} disabled={busy}>
        {busy ? 'Refreshing…' : 'Force refresh'}
      </button>
      {error && (
        <div role="alert" style={{ maxWidth: '16rem', overflowWrap: 'anywhere' }}>
          <p>{error}</p>
          <button type="button" onClick={() => setPaste(true)}>Paste content instead</button>
        </div>
      )}
      {paste && (
        <PasteImport
          seedUrl={url}
          onClose={() => setPaste(false)}
          onSaved={() => {
            setError('');
            router.refresh();
          }}
        />
      )}
    </div>
  );
}
