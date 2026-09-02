// 前台头部导航栏（server 组件）：项目列表/资源中心/账单等前台页面统一顶部导航，含退出登录
import Link from 'next/link';
import LogoutButton from './LogoutButton';

export default function AppHeader({ email, role }: { email: string; role: string }) {
  return (
    <header className="border-b border-border">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link href="/projects" className="shrink-0 text-sm font-semibold tracking-tight transition-colors duration-150 hover:text-accent">
          数据分析 Agent
        </Link>
        <nav className="flex items-center gap-4 text-xs text-muted sm:gap-5 sm:text-sm">
          <Link href="/projects" className="transition-colors duration-150 hover:text-foreground">项目</Link>
          <Link href="/resources" className="transition-colors duration-150 hover:text-foreground">资源中心</Link>
          <Link href="/billing" className="transition-colors duration-150 hover:text-foreground">账单</Link>
          {role === 'admin' && <Link href="/admin" className="transition-colors duration-150 hover:text-foreground">后台</Link>}
          <span className="hidden max-w-40 truncate lg:inline" title={email}>{email}</span>
          <LogoutButton className="transition-colors duration-150 hover:text-danger" />
        </nav>
      </div>
    </header>
  );
}
