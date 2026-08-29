import { auth } from '@/auth';
import { notFound, redirect } from 'next/navigation';
import { getGigDetail } from '@/lib/queries';
import { getSettings } from '@/lib/settings';
import { GigDetailView } from '@/components/GigDetailView';

export const dynamic = 'force-dynamic';

export default async function GigPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await auth();
  if (!session) redirect('/login');

  const { id } = await params;
  const [gig, settings] = await Promise.all([
    getGigDetail(id),
    getSettings(),
  ]);

  if (!gig) {
    notFound();
  }

  return (
    <GigDetailView
      gig={gig}
      cacheTtlHours={settings.cacheTtlHours}
    />
  );
}
