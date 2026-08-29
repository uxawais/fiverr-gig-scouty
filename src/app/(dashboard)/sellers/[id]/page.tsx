import { auth } from '@/auth';
import { notFound, redirect } from 'next/navigation';
import { getSellerDetail } from '@/lib/queries';
import { SellerDetailView } from '@/components/SellerDetailView';

export const dynamic = 'force-dynamic';

export default async function SellerPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await auth();
  if (!session) redirect('/login');

  const { id } = await params;
  const seller = await getSellerDetail(id);

  if (!seller) {
    notFound();
  }

  return <SellerDetailView seller={seller} />;
}
