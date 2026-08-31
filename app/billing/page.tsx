// 计费页：未登录跳转到登录页，已登录渲染账单与用量页（Vercel 风格容器）
import { redirect } from 'next/navigation';
import { getUser } from '@/lib/auth';
import BillingClient from '@/components/BillingClient';

export default async function BillingPage() {
  const user = await getUser();
  if (!user) redirect('/login');
  return (
    <main className="min-h-screen bg-background text-foreground">
      <BillingClient />
    </main>
  );
}
