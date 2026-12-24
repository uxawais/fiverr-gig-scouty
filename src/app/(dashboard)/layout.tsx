import Link from 'next/link';

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div>
      <header style={{
        borderBottom: '1px solid var(--border-default)',
        padding: 'var(--space-md) var(--space-lg)',
        display: 'flex',
        flexWrap: 'wrap',
        gap: 'var(--space-md)',
        alignItems: 'center',
        justifyContent: 'space-between',
        background: 'var(--bg-deep)',
      }}>
        <div className="flex flex-wrap items-center gap-md">
          <Link href="/" style={{
            fontFamily: 'var(--font-display)',
            fontSize: '1.25rem',
            fontWeight: 600,
          }}>
            Gig Scout
          </Link>
          <nav style={{ display: 'flex', gap: 'var(--space-md)' }}>
            <Link href="/">Library</Link>
            <Link href="/compare">Compare</Link>
            <Link href="/settings">Settings</Link>
          </nav>
        </div>
      </header>
      <main className="container" style={{ padding: 'var(--space-xl) var(--space-lg)' }}>
        {children}
      </main>
    </div>
  );
}
