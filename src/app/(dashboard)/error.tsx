'use client';

import Link from 'next/link';

export default function DashboardError({ reset }: { reset: () => void }) {
  return (
    <section className="card empty-state" aria-labelledby="page-error-title">
      <h1 id="page-error-title">Couldn’t load this page</h1>
      <p className="subtle">Try again, or go back to the library.</p>
      <div className="section-actions recover-actions">
        <button className="btn btn-primary" type="button" onClick={reset}>Try again</button>
        <Link className="btn btn-text" href="/">Back to library</Link>
      </div>
    </section>
  );
}
