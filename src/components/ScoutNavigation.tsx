'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ScoutIcon } from './ScoutIcon';

const destinations = [
  { href: '/', label: 'Library', icon: 'library' },
  { href: '/compare', label: 'Compare', icon: 'compare' },
  { href: '/settings', label: 'Settings', icon: 'settings' },
] as const;

export function ScoutNavigation() {
  const pathname = usePathname();
  return (
    <nav className="scout-nav no-print" aria-label="Main navigation">
      {destinations.map(({ href, label, icon }) => {
        const current = href === '/'
          ? pathname === '/' || /^\/(gigs|sellers)\//.test(pathname)
          : pathname === href;
        return (
          <Link key={href} href={href} className="scout-nav-link" aria-current={current ? 'page' : undefined}>
            <span className="scout-nav-icon"><ScoutIcon name={icon} /></span>
            <span>{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
