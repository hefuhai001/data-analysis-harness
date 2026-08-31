// 当前用户接口：返回已登录用户的 ID、邮箱、角色与余额
import { getUser, unauthorized } from '@/lib/auth';

export async function GET() {
  const user = await getUser();
  if (!user) return unauthorized();
  return Response.json({ id: user.id, email: user.email, role: user.role, balance: user.balance });
}
