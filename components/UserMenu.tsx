/**
 * 作用：侧边栏左下角个人信息菜单：点击头像/邮箱行弹出上拉面板，
 *       内含个人信息（邮箱/角色）、主题三档切换（亮/暗/跟随系统）与退出登录。
 * 位置：SiteSidebar.tsx、AdminSidebar.tsx 底部。
 * 输入：props { email, role }。
 */
'use client';

import { useEffect, useRef, useState } from 'react';
import { useTheme } from 'next-themes';
import { Check, ChevronUp, LogOut } from 'lucide-react';
import LogoutButton from './LogoutButton';

const THEME_OPTIONS = [
  { value: 'light', label: '亮色' },
  { value: 'dark', label: '暗色' },
  { value: 'system', label: '跟随系统' },
] as const;

export default function UserMenu({ email, role }: { email: string; role: string }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const { theme, setTheme } = useTheme();

  // 点击面板外部时收起
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      {/* 触发行：头像 + 邮箱 + 展开指示 */}
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="menu"
        className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-2 py-2 text-left transition-colors duration-150 hover:bg-card-hover">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-semibold text-white" aria-hidden>
          {email.slice(0, 1).toUpperCase()}
        </span>
        <span className="min-w-0 flex-1 truncate text-xs font-medium" title={email}>{email}</span>
        <ChevronUp size={14} strokeWidth={1.8}
          className={`shrink-0 text-muted transition-transform duration-200 ${open ? 'rotate-180' : ''}`} aria-hidden />
      </button>

      {open && (
        <div role="menu"
          className="card card-elevated absolute bottom-full left-0 right-0 z-50 mb-2 overflow-hidden rounded-xl p-1.5">
          {/* 个人信息 */}
          <div className="border-b border-border px-2.5 pb-2.5 pt-1.5">
            <p className="truncate text-xs font-medium" title={email}>{email}</p>
            <p className="mt-0.5 text-[11px] text-muted">角色：{role}</p>
          </div>

          {/* 主题切换：三档单选 */}
          <div className="border-b border-border px-1.5 py-1.5">
            <p className="mono-label mb-1 px-1.5">主题</p>
            <div className="flex flex-col">
              {THEME_OPTIONS.map((o) => (
                <button key={o.value} role="menuitemradio" aria-checked={theme === o.value}
                  onClick={() => setTheme(o.value)}
                  className={`flex cursor-pointer items-center justify-between rounded-md px-2.5 py-1.5 text-xs transition-colors duration-150 ${
                    theme === o.value ? 'bg-accent-soft font-medium text-accent' : 'text-muted hover:bg-card-hover hover:text-foreground'
                  }`}>
                  {o.label}
                  {theme === o.value && <Check size={13} strokeWidth={2} aria-hidden />}
                </button>
              ))}
            </div>
          </div>

          {/* 退出登录 */}
          <div className="p-1">
            <LogoutButton className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-xs text-muted transition-colors duration-150 hover:bg-danger/10 hover:text-danger" />
          </div>
        </div>
      )}
    </div>
  );
}
