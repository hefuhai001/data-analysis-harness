/**
 * 作用：全局中间件，给所有页面/API 响应强制 no-store，避免缓存层整页缓存导致 HTML 与静态资源串版本。
 *       （next dev 会覆盖为 no-cache, must-revalidate，该头在 next start 下完全生效。）
 * 位置：Next.js 根中间件，自动作用于 matcher 命中的请求。
 * 输入：每个命中的请求。
 * 输出：带 Cache-Control: no-store 的 NextResponse；导出 config.matcher 排除静态资源。
 */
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
