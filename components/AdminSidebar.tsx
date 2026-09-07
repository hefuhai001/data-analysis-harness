/**
 * 作用：管理后台侧边导航（替代原顶部导航栏），纵向排列模型/设置/用户/订单/资源/Skills 入口，
 *       当前页高亮；小屏折叠为抽屉，顶部只保留品牌与汉堡按钮。
 * 位置：app/admin/layout.tsx。
 * 输入：props { email, role }（展示账号信息）；内部读取 usePathname 判断高亮。
 * 输出：侧边栏 JSX（含返回前台与退出入口）。
 */
'use client';

import { useState } from 'react';
import { usePathname } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Boxes, Cpu, ReceiptText, Settings, Sparkles, Users } from 'lucide-react';
import Logo from './Logo';
import ThemeToggle from './ThemeToggle';
import LogoutButton from './LogoutButton';

export default function AdminSidebar({ email, role }: { email: string; role: string }) {
  const pathname = usePathname() ?? '';
  const [open, setOpen] = useState(false);
  const nav = [
    { href: '/admin', label: '模型', icon: Cpu, match: (p: string) => p === '/admin' },
    { href: '/admin/settings', label: '设置', icon: Settings, match: (p: string) => p.startsWith('/admin/settings') },
    { href: '/admin/users', label: '用户', icon: Users, match: (p: string) => p.startsWith('/admin/users') },
    { href: '/admin/orders', label: '订单', icon: ReceiptText, match: (p: string) => p.startsWith('/admin/orders') },
    { href: '/admin/resources', label: '资源', icon: Boxes, match: (p: string) => p.startsWith('/admin/resources') },
    { href: '/admin/skills', label: 'Skills', icon: Sparkles, match: (p: string) => p.startsWith('/admin/skills') },
  ];

  const linkCls = (active: boolean) =>
    `flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors duration-150 ${active
      ? 'bg-accent-soft font-medium text-accent'
      : 'text-muted hover:bg-card-hover hover:text-foreground'}`;

  return (
    <>
      {/* 小屏顶栏：只有品牌与汉堡按钮，不再放横向导航链接 */}
      <div className="flex h-14 shrink-0 items-center gap-3 border-b border-border px-4 md:hidden">
        <button aria-label="打开菜单" onClick={() => setOpen(true)}
          className="rounded-md border border-border px-2 py-1 text-sm transition-colors duration-150 hover:bg-card-hover">☰</button>
        <Link href="/admin" className="text-sm font-semibold tracking-tight">管理后台</Link>
        <ThemeToggle className="ml-auto" />
      </div>

      {open && (
        <div className="fixed inset-0 z-30 bg-black/40 md:hidden" onClick={() => setOpen(false)} />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-60 shrink-0 flex-col border-r border-border bg-background transition-transform duration-200 md:static md:h-dvh md:translate-x-0 ${open ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="flex h-14 items-center justify-between border-b border-border px-4">
          <Link href="/admin" className="transition-opacity duration-150 hover:opacity-80"><Logo /></Link>
          <button aria-label="关闭菜单" onClick={() => setOpen(false)}
            className="text-sm text-muted transition-colors duration-150 hover:text-foreground md:hidden">✕</button>
        </div>

        <nav className="flex-1 overflow-y-auto p-3">
          <div className="flex flex-col gap-0.5">
            {nav.map((n) => (
              <Link key={n.href} href={n.href} onClick={() => setOpen(false)} className={linkCls(n.match(pathname))}>
                <n.icon size={16} strokeWidth={1.8} aria-hidden />
                {n.label}
              </Link>
            ))}
          </div>
        </nav>

        <div className="border-t border-border p-3">
          {/* 返回前台：与主导航项相同样式 */}
          <Link href="/projects" onClick={() => setOpen(false)} className={linkCls(false)}>
            <ArrowLeft size={16} strokeWidth={1.8} aria-hidden />
            返回前台
          </Link>
          <div className="mt-2 flex items-center justify-between gap-2 px-1">
            <div className="min-w-0">
              <p className="truncate text-xs font-medium" title={email}>{email}</p>
              <p className="text-xs text-muted">角色：{role}</p>
            </div>
            <ThemeToggle />
          </div>
          <div className="mt-2 px-1">
            <LogoutButton className="text-xs transition-colors duration-150 hover:text-danger" />
          </div>
        </div>
      </aside>
    </>
  );
}
