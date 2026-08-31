// 管理员权限模块：校验当前登录用户是否为管理员，并转发 403 响应
import { getUser, forbidden, type SessionUser } from '@/lib/auth';

export async function requireAdmin(): Promise<SessionUser | null> {
  const user = await getUser();
  if (!user || user.role !== 'admin') return null;
  return user;
}

export { forbidden };
