import { auth, signOut } from '@/auth';
import { redirect } from 'next/navigation';
import Link from 'next/link';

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
        <div className="flex flex-wrap items-center gap-md">
          <span style={{ color: 'var(--text-secondary)', fontSize: '0.8rem', overflowWrap: 'anywhere' }}>
            {session.user?.email}
          </span>
          <form action={async () => {
            'use server';
            await signOut({ redirectTo: '/login' });
          }}>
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
