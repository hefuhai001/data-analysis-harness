/**
 * 作用：前台布局，校验登录并为项目/资源中心/账单页提供统一顶部导航。
 * 位置：app/(site)/ 分组下所有页面。
 * 输入：children（前台子页面）；读取当前用户。
 * 输出：AppHeader + 内容区 JSX；未登录时 redirect('/login')。
 */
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
