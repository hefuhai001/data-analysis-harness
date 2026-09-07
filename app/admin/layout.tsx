/**
 * 作用：管理后台布局，校验登录与管理员身份，提供顶部导航栏与退出入口。
 * 位置：app/admin/ 分组下所有页面。
 * 输入：children（管理端子页面）；读取当前用户。
 * 输出：管理后台外壳 JSX；未登录 redirect('/login')，非管理员 redirect('/')。
 */
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getUser } from '@/lib/auth';
import LogoutButton from '@/components/LogoutButton';
import AdminHeader from '@/components/AdminHeader';

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await getUser();
  if (!user) redirect('/login');
  if (user.role !== 'admin') redirect('/');
  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-50 border-b border-border bg-background/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-6 text-sm">
          <span className="font-semibold tracking-tight">管理后台</span>
          <AdminHeader />
          <div className="ml-auto flex items-center gap-5">
            <Link href="/" className="text-muted transition-colors duration-150 hover:text-foreground">← 返回聊天</Link>
            <LogoutButton className="text-muted transition-colors duration-150 hover:text-danger" />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-6 py-10">{children}</main>
    </div>
  );
}
