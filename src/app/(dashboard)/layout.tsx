import Link from 'next/link';
import { ScoutIcon } from '@/components/ScoutIcon';
import { ScoutNavigation } from '@/components/ScoutNavigation';

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="scout-shell">
      <a className="skip-link" href="#main-content">Skip to content</a>
      <header className="scout-header no-print">
        <Link href="/" className="scout-brand">
          <span className="scout-mark"><ScoutIcon name="scout" /></span>
          <span>Gig Scouty</span>
        </Link>
      </header>
      <ScoutNavigation />
      <main className="scout-main" id="main-content" tabIndex={-1}>
        <div className="scout-content">{children}</div>
      </main>
    </div>
  );
}
