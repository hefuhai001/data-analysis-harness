// 全局中间件：给所有页面/API 响应强制 no-store，防止任何缓存层整页缓存 HTML
// 注意：next dev 会对页面文档强制覆盖为 no-cache, must-revalidate，故本头在生产模式（next start）下完全生效；
// 但无论如何都能防止「另一个项目曾占用同一端口后被整页缓存、导致渲染旧页面+旧静态资源全 404」这类缓存污染复发
import { NextResponse } from 'next/server';

export function middleware() {
  const res = NextResponse.next();
  // 所有页面/API 响应禁止缓存（含登录态、余额等敏感数据，也不应被缓存）
  res.headers.set('Cache-Control', 'no-store');
  return res;
}

// 仅拦截页面文档与 API；静态资源（/_next/...、带后缀文件）交给 Next 默认缓存策略
export const config = {
  matcher: ['/((?!_next/|.*\\..*).*)'],
};
