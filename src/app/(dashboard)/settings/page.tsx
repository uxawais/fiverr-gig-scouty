import { auth } from '@/auth';
import { redirect } from 'next/navigation';
import { getSettingsForClient } from '@/lib/settings';
import { SettingsView } from '@/components/SettingsView';

export const dynamic = 'force-dynamic';

export default async function SettingsPage() {
  const session = await auth();
  if (!session) redirect('/login');

  const settings = await getSettingsForClient();

  return <SettingsView initialSettings={settings} />;
}
