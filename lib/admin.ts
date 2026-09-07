/**
 * 作用：判断当前登录用户是否为管理员，并转发 403 响应。
 * 位置：app/api/admin/** 下所有路由的处理入口。
 * 输入：无显式参数，内部读取会话 Cookie。
 * 输出：requireAdmin→SessionUser|null（非管理员为 null）；forbidden→403 Response。
 */
import { getUser, forbidden, type SessionUser } from '@/lib/auth';

export async function requireAdmin(): Promise<SessionUser | null> {
  const user = await getUser();
  if (!user || user.role !== 'admin') return null;
  return user;
}

export { forbidden };
