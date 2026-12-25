'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { analyzeGig } from '@/lib/client-api';
import { PasteImport } from './PasteImport';

export type CatalogItem = { url: string; title: string | null; fromPrice: number | null };

export function SellerCatalog({ gigs }: { gigs: CatalogItem[] }) {
  const router = useRouter();
  const [selectedUrl, setSelectedUrl] = useState('');
  const [busyUrl, setBusyUrl] = useState('');
  const [error, setError] = useState('');

  async function openReport(url: string) {
    setBusyUrl(url);
    setError('');
    try {
      const id = await analyzeGig(url);
      router.push(`/gigs/${id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not analyze the gig.');
    } finally {
      setBusyUrl('');
    }
  }

  if (!gigs.length) return <p className="subtle">No gigs found on this profile.</p>;
  return (
    <div className="panel">
      <h3 className="panel-title">Seller catalog ({gigs.length})</h3>
      <ul style={{ listStyle: 'none' }}>
        {gigs.map(({ url, title, fromPrice }) => (
          <li key={url} className="flex flex-wrap items-center gap-sm" style={{ marginBlock: 'var(--space-sm)' }}>
            <a className="flex-1" href={url} target="_blank" rel="noopener noreferrer" style={{ overflowWrap: 'anywhere' }}>
              {title || url}
            </a>
            {fromPrice != null && <span className="mono">From ${fromPrice}</span>}
            <button type="button" className="btn btn-tonal" disabled={!!busyUrl} onClick={() => openReport(url)}>
              {busyUrl === url ? 'Analyzing…' : 'Analyze gig'}
            </button>
            <button type="button" className="btn btn-text" onClick={() => setSelectedUrl(url)}>Paste page text</button>
          </li>
        ))}
      </ul>
      {error && <p role="alert">{error}</p>}
      {selectedUrl && (
        <PasteImport seedUrl={selectedUrl} onClose={() => setSelectedUrl('')} onSaved={() => router.refresh()} />
      )}
    </div>
  );
}
