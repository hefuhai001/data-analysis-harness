/**
 * 作用：返回当前登录用户的 ID、邮箱、角色与余额。
 * 位置：components/AppHeader.tsx、middleware 后的各客户端鉴权场景。
 * 输入：无（读会话 Cookie）。
 * 输出：{ id, email, role, balance }；未登录 401。
 */
import { getUser, unauthorized } from '@/lib/auth';

export async function GET() {
  const user = await getUser();
  if (!user) return unauthorized();
  return Response.json({ id: user.id, email: user.email, role: user.role, balance: user.balance });
}
