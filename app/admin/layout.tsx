/**
 * 作用：管理后台布局，校验登录与管理员身份，提供左侧导航栏（含返回前台与退出入口）。
 * 位置：app/admin/ 分组下所有页面。
 * 输入：children（管理端子页面）；读取当前用户。
 * 输出：侧边栏 + 内容区的两栏 JSX；未登录 redirect('/login')，非管理员 redirect('/')。
 */
import { redirect } from 'next/navigation';
import { getUser } from '@/lib/auth';
import AdminSidebar from '@/components/AdminSidebar';

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await getUser();
  if (!user) redirect('/login');
  if (user.role !== 'admin') redirect('/');
  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground md:flex-row">
      <AdminSidebar email={user.email} role={user.role} />
      <main className="min-w-0 flex-1 p-4 md:p-8">
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>
    </div>
  );
}
