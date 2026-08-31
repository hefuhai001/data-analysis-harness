// 管理后台布局：校验登录与管理员身份，提供后台导航栏
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getUser } from '@/lib/auth';

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await getUser();
  if (!user) redirect('/login');
  if (user.role !== 'admin') redirect('/');
  return (
    <div className="mx-auto max-w-4xl p-6">
      <nav className="mb-6 flex gap-4 text-sm">
        <Link href="/admin">模型</Link>
        <Link href="/admin/settings">设置</Link>
        <Link href="/admin/users">用户</Link>
        <Link href="/admin/orders">订单</Link>
        <Link href="/" className="ml-auto text-zinc-500">← 返回聊天</Link>
      </nav>
      {children}
    </div>
  );
}
