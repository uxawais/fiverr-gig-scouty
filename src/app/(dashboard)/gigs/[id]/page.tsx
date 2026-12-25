import { notFound } from 'next/navigation';
import { isRecordId } from '@/lib/record-id';
import { getGigDetail } from '@/lib/queries';
import { getSettings } from '@/lib/settings';
import { GigDetailView } from '@/components/GigDetailView';

export const dynamic = 'force-dynamic';

export default async function GigPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!isRecordId(id)) notFound();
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
