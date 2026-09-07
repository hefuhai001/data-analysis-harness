/**
 * 作用：主题 Provider，基于 next-themes 提供白天/黑夜/跟随系统三种模式，
 *       通过 html 上的 .dark 类驱动全局令牌切换。
 * 位置：app/layout.tsx（包裹全站）。
 */
'use client';

import { ThemeProvider as NextThemesProvider } from 'next-themes';

export default function ThemeProvider({ children }: { children: React.ReactNode }) {
  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
    >
      {children}
    </NextThemesProvider>
  );
}
