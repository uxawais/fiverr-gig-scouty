import { auth } from '@/auth';
import { redirect } from 'next/navigation';

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth();
  if (!session) redirect('/login');

  return (
    <div>
      <header style={{
        borderBottom: '1px solid var(--border-default)',
        padding: 'var(--space-md) var(--space-lg)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        background: 'var(--bg-deep)',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-md)' }}>
          <h1 style={{
            fontFamily: 'var(--font-display)',
            fontSize: '1.25rem',
            fontWeight: 600,
          }}>
            🔍 Gig Scout
          </h1>
          <nav style={{ display: 'flex', gap: 'var(--space-md)' }}>
            <a href="/" style={{ color: 'var(--text-secondary)', fontSize: '0.875rem' }}>Library</a>
            <a href="/compare" style={{ color: 'var(--text-secondary)', fontSize: '0.875rem' }}>Compare</a>
            <a href="/settings" style={{ color: 'var(--text-secondary)', fontSize: '0.875rem' }}>Settings</a>
          </nav>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-md)' }}>
          <span style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>
            {session.user?.email}
          </span>
          <form action="/api/auth/signout" method="POST">
            <button type="submit" style={{
              background: 'transparent',
              border: '1px solid var(--border-default)',
              color: 'var(--text-secondary)',
              fontSize: '0.8rem',
              padding: '4px 12px',
              borderRadius: 'var(--radius-sm)',
              cursor: 'pointer',
            }}>
              Sign out
            </button>
          </form>
        </div>
      </header>
      <main className="container" style={{ padding: 'var(--space-xl) var(--space-lg)' }}>
        {children}
      </main>
    </div>
  );
}
