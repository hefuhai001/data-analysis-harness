/**
 * 作用：前台侧边导航（项目/资源中心/账单，管理员额外显示后台入口），
 *       底部为账号信息、主题切换与退出；小屏折叠为抽屉。
 * 位置：app/(site)/layout.tsx。
 * 输入：props { email, role }；内部读取 usePathname 判断高亮。
 * 输出：侧边栏 JSX（含品牌 Logo 与返回/退出入口）。
 */
'use client';

import { useState } from 'react';
import { usePathname } from 'next/navigation';
import Link from 'next/link';
import { FolderKanban, Database, ReceiptText, ShieldCheck } from 'lucide-react';
import Logo from './Logo';
import ThemeToggle from './ThemeToggle';
import LogoutButton from './LogoutButton';

export default function SiteSidebar({ email, role }: { email: string; role: string }) {
  const pathname = usePathname() ?? '';
  const [open, setOpen] = useState(false);
  // 项目详情/聊天页是全屏界面（自带抽屉/侧栏/顶栏），隐藏统一的侧边导航
  if (/^\/projects\/\d+/.test(pathname)) return null;
  const nav = [
    { href: '/projects', label: '项目', icon: FolderKanban, match: (p: string) => p === '/projects' || p.startsWith('/projects/') },
    { href: '/resources', label: '资源中心', icon: Database, match: (p: string) => p.startsWith('/resources') },
    { href: '/billing', label: '账单', icon: ReceiptText, match: (p: string) => p.startsWith('/billing') },
  ];

  const linkCls = (active: boolean) =>
    `flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors duration-150 ${active
      ? 'bg-accent-soft font-medium text-accent'
      : 'text-muted hover:bg-card-hover hover:text-foreground'}`;

  return (
    <>
      {/* 小屏顶栏：只有品牌与汉堡按钮 */}
      <div className="flex h-14 shrink-0 items-center gap-3 border-b border-border px-4 md:hidden">
        <button aria-label="打开菜单" onClick={() => setOpen(true)}
          className="rounded-lg border border-border px-2 py-1 text-sm transition-colors duration-150 hover:bg-card-hover">☰</button>
        <Link href="/projects" className="shrink-0"><Logo /></Link>
      </div>

      {open && (
        <div className="fixed inset-0 z-30 bg-black/40 md:hidden" onClick={() => setOpen(false)} />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-60 shrink-0 flex-col border-r border-border bg-background transition-transform duration-200 md:static md:h-dvh md:translate-x-0 ${open ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="flex h-14 items-center justify-between border-b border-border px-4">
          <Link href="/projects" className="transition-opacity duration-150 hover:opacity-80"><Logo /></Link>
          <button aria-label="关闭菜单" onClick={() => setOpen(false)}
            className="text-sm text-muted transition-colors duration-150 hover:text-foreground md:hidden">✕</button>
        </div>

        <nav className="flex-1 overflow-y-auto p-3">
          <p className="mono-label mb-2 px-3">Workspace</p>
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
          {/* 管理后台入口：固定在侧栏左下角，仅管理员可见 */}
          {role === 'admin' && (
            <Link href="/admin" onClick={() => setOpen(false)}
              className={`mb-2 flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors duration-150 ${pathname.startsWith('/admin')
                ? 'bg-accent-soft font-medium text-accent'
                : 'text-muted hover:bg-card-hover hover:text-foreground'}`}>
              <ShieldCheck size={16} strokeWidth={1.8} aria-hidden />
              管理后台
            </Link>
          )}
          <div className="flex items-center justify-between gap-2 px-1">
            <div className="min-w-0">
              <p className="truncate text-xs font-medium" title={email}>{email}</p>
              <p className="text-xs text-muted">角色：{role}</p>
            </div>
            <ThemeToggle />
          </div>
          <div className="mt-2 flex items-center justify-between px-1">
            <LogoutButton className="text-xs transition-colors duration-150 hover:text-danger" />
            <Link href="/login" className="text-xs text-muted transition-colors duration-150 hover:text-foreground md:hidden"
              onClick={() => setOpen(false)}>登录页 →</Link>
          </div>
        </div>
      </aside>
    </>
  );
}
