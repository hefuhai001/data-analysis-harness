import { redirect } from 'next/navigation';
import { getUser } from '@/lib/auth';
import BillingClient from '@/components/BillingClient';

export default async function BillingPage() {
  const user = await getUser();
  if (!user) redirect('/login');
  return <BillingClient />;
}
