// 计费页：未登录跳转到登录页，已登录渲染充值与用量展示客户端
import { redirect } from 'next/navigation';
import { getUser } from '@/lib/auth';
import BillingClient from '@/components/BillingClient';

export default async function BillingPage() {
  const user = await getUser();
  if (!user) redirect('/login');
  return <BillingClient />;
}
