// 前台布局：校验登录，为项目列表/资源中心/账单等前台页面统一提供头部导航栏
import { redirect } from 'next/navigation';
import { getUser } from '@/lib/auth';
import AppHeader from '@/components/AppHeader';

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const user = await getUser();
  if (!user) redirect('/login');
  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <AppHeader email={user.email} role={user.role} />
      <main className="flex-1">{children}</main>
    </div>
  );
}
