/**
 * 作用：根路径入口，按登录状态分发跳转。
 * 位置：路由 /。
 * 输入：请求的会话 Cookie。
 * 输出：未登录 redirect('/login')，已登录 redirect('/projects')。
 */
import { redirect } from 'next/navigation';
import { getUser } from '@/lib/auth';

export default async function Home() {
  const user = await getUser();
  if (!user) redirect('/login');
  redirect('/projects');
}
