/**
 * 作用：前台顶部导航（项目/资源中心/账单）+ 主题切换 + 退出登录；项目详情页自动隐藏。
 * 位置：app/(site)/layout.tsx。
 * 输入：props { email, role }。
 * 输出：顶部 header JSX，包含 Logo、ThemeToggle 与 LogoutButton。
 */
'use client';

import { usePathname } from 'next/navigation';
import Link from 'next/link';
import Logo from './Logo';
import ThemeToggle from './ThemeToggle';
import LogoutButton from './LogoutButton';

export default function AppHeader({ email, role }: { email: string; role: string }) {
  const pathname = usePathname() ?? '';
  // 项目详情/聊天页是全屏界面（自带抽屉/侧栏/顶栏），隐藏统一的顶部导航条
  if (/^\/projects\/\d+/.test(pathname)) return null;
  const nav = [
    { href: '/projects', label: '项目', active: pathname === '/projects' || pathname.startsWith('/projects/') },
    { href: '/resources', label: '资源中心', active: pathname.startsWith('/resources') },
    { href: '/billing', label: '账单', active: pathname.startsWith('/billing') },
  ];
  const base = 'transition-colors duration-150 hover:text-foreground';
  const activeCls = 'font-semibold text-foreground';
  return (
    <header className="sticky top-0 z-20 border-b border-border bg-background/85 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link href="/projects" className="shrink-0 transition-opacity duration-150 hover:opacity-80">
          <Logo />
        </Link>
        <nav className="flex items-center gap-4 text-xs text-muted sm:gap-5 sm:text-sm">
          {nav.map((n) => (
            <Link key={n.href} href={n.href} className={`${base} ${n.active ? activeCls : ''}`}>{n.label}</Link>
          ))}
          {role === 'admin' && (
            <Link href="/admin" className={`${base} ${pathname.startsWith('/admin') ? activeCls : ''}`}>后台</Link>
          )}
          <ThemeToggle />
          <span className="hidden max-w-40 truncate lg:inline" title={email}>{email}</span>
          <LogoutButton className="transition-colors duration-150 hover:text-danger" />
        </nav>
      </div>
    </header>
  );
}
