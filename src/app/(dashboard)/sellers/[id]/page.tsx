import { notFound } from 'next/navigation';
import { isRecordId } from '@/lib/record-id';
import { getSellerDetail } from '@/lib/queries';
import { SellerDetailView } from '@/components/SellerDetailView';

export const dynamic = 'force-dynamic';

export default async function SellerPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!isRecordId(id)) notFound();
  const seller = await getSellerDetail(id);

  if (!seller) {
    notFound();
  }

  return <SellerDetailView seller={seller} />;
}
