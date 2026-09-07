/**
 * 作用：前台布局，校验登录并为项目/资源中心/账单页提供统一侧边导航。
 * 位置：app/(site)/ 分组下所有页面。
 * 输入：children（前台子页面）；读取当前用户。
 * 输出：SiteSidebar + 内容区 JSX；未登录时 redirect('/login')。
 */
import { redirect } from 'next/navigation';
import { getUser } from '@/lib/auth';
import SiteSidebar from '@/components/SiteSidebar';

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const user = await getUser();
  if (!user) redirect('/login');
  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground md:h-dvh md:flex-row md:overflow-hidden">
      <SiteSidebar email={user.email} role={user.role} />
      <main className="min-w-0 flex-1 md:h-dvh md:overflow-y-auto">{children}</main>
    </div>
  );
}
