/**
 * 作用：主题切换按钮，按实际生效主题在 亮/暗 间二元切换（首次点击必定生效）；
 *       默认初始值仍为「跟随系统」。挂载前渲染占位避免闪烁。
 * 位置：AppHeader、登录/注册页、AuthMarketing。
 */
'use client';

import { useEffect, useState } from 'react';
import { useTheme } from 'next-themes';

export default function ThemeToggle({ className = '' }: { className?: string }) {
  const { setTheme, resolvedTheme, theme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  if (!mounted) {
    return <span className={`inline-block h-8 w-8 ${className}`} aria-hidden />;
  }

  const isDark = resolvedTheme === 'dark';
  const systemMode = theme === 'system';

  // 关键修复：以 resolvedTheme（真实生效主题）为基准切换，
  // 避免从 system(亮) → light 这种"点击但界面无变化"的空转。
  const toggle = () => setTheme(isDark ? 'light' : 'dark');

  return (
    <button
      onClick={toggle}
      title={systemMode ? `当前：跟随系统（显示为${isDark ? '暗色' : '亮色'}），点击切换` : `点击切换为${isDark ? '亮色' : '暗色'}`}
      aria-label={`切换主题（当前${systemMode ? '跟随系统' : isDark ? '暗色' : '亮色'}）`}
      className={`inline-flex h-8 w-8 items-center justify-center rounded-md border border-border bg-card text-muted transition-colors duration-150 hover:text-foreground ${className}`}
    >
      {isDark ? (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
        </svg>
      ) : (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41m11.32-11.32 1.41-1.41" />
        </svg>
      )}
    </button>
  );
}
