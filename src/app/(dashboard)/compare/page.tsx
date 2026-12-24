import { listGigsForLibrary } from '@/lib/queries';
import { CompareView } from '@/components/CompareView';

export const dynamic = 'force-dynamic';

export default async function ComparePage({
  searchParams,
}: {
  searchParams: Promise<{ ids?: string }>;
}) {
  const { ids: idsParam } = await searchParams;
  const initialIds = (idsParam ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const allGigs = await listGigsForLibrary();

  return <CompareView allGigs={allGigs} initialIds={initialIds} />;
}
