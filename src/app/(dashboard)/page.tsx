import { auth } from '@/auth';
import { redirect } from 'next/navigation';
import { listGigsForLibrary, listSellersForLibrary } from '@/lib/queries';
import { getSettings } from '@/lib/settings';
import { Dashboard } from '@/components/Dashboard';

export const dynamic = 'force-dynamic';

export default async function LibraryPage() {
  const session = await auth();
  if (!session) redirect('/login');

  const [gigs, sellers, settings] = await Promise.all([
    listGigsForLibrary(),
    listSellersForLibrary(),
    getSettings(),
  ]);

  return (
    <Dashboard
      initialGigs={gigs}
      initialSellers={sellers}
      cacheTtlHours={settings.cacheTtlHours}
    />
  );
}
