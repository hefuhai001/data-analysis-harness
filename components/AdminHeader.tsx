/**
 * 作用：管理后台顶部导航，链接模型/设置/用户/订单/资源/Skills，当前页高亮。
 * 位置：app/admin/layout.tsx。
 * 输入：无 props（内部读取 usePathname）。
 * 输出：导航 JSX。
 */
'use client';

import { usePathname } from 'next/navigation';
import Link from 'next/link';

export default function AdminHeader() {
  const pathname = usePathname() ?? '';
  const nav = [
    { href: '/admin', label: '模型', match: (p: string) => p === '/admin' },
    { href: '/admin/settings', label: '设置', match: (p: string) => p.startsWith('/admin/settings') },
    { href: '/admin/users', label: '用户', match: (p: string) => p.startsWith('/admin/users') },
    { href: '/admin/orders', label: '订单', match: (p: string) => p.startsWith('/admin/orders') },
    { href: '/admin/resources', label: '资源', match: (p: string) => p.startsWith('/admin/resources') },
    { href: '/admin/skills', label: 'Skills', match: (p: string) => p.startsWith('/admin/skills') },
  ];
  return (
    <nav className="flex items-center gap-5">
      {nav.map((n) => (
        <Link key={n.href} href={n.href}
          className={`transition-colors duration-150 hover:text-foreground ${n.match(pathname) ? 'font-semibold text-foreground' : 'text-muted'}`}>
          {n.label}
        </Link>
      ))}
    </nav>
  );
}
