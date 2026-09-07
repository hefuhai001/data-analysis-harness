/**
 * 作用：根布局，加载 Geist 字体与全局样式，接入主题 Provider，设置站点元数据。
 * 位置：Next.js App Router 的根 layout，所有页面自动继承。
 * 输入：children（子路由内容）；导出 metadata。
 * 输出：完整的 html/body 结构 JSX。
 */
import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import ThemeProvider from "@/components/ThemeProvider";
import ConfirmProvider from "@/components/ConfirmProvider";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Simple Agent · 数据分析智能体平台",
  description:
    "面向团队的云端数据分析 Agent：自然语言下达任务，沙箱环境安全执行代码，自动产出结论与图表。按量计费，开箱即用。",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="zh-CN"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-background text-foreground">
        <ThemeProvider>
          <ConfirmProvider>{children}</ConfirmProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
