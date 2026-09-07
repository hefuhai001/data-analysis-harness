/**
 * 作用：主题切换按钮，循环 白天 → 黑夜 → 跟随系统；挂载前渲染占位避免闪烁。
 * 位置：AppHeader、登录/注册页。
 */
'use client';

import { useEffect, useState } from 'react';
import { useTheme } from 'next-themes';

const OPTIONS = [
  { value: 'light', label: '亮色', icon: 'sun' },
  { value: 'dark', label: '暗色', icon: 'moon' },
  { value: 'system', label: '跟随系统', icon: 'monitor' },
] as const;

export default function ThemeToggle({ className = '' }: { className?: string }) {
  const { theme, setTheme, resolvedTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  if (!mounted) {
    return <span className={`inline-block h-8 w-8 ${className}`} aria-hidden />;
  }

  const next = () => {
    const i = OPTIONS.findIndex((o) => o.value === theme);
    setTheme(OPTIONS[(i + 1) % OPTIONS.length].value);
  };
  const current = OPTIONS.find((o) => o.value === theme) ?? OPTIONS[2];
  const isDark = resolvedTheme === 'dark';

  return (
    <button
      onClick={next}
      title={`当前：${current.label}，点击切换`}
      aria-label={`切换主题（当前 ${current.label}）`}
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
