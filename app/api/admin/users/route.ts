// 管理端用户接口：获取全部用户列表（含余额、角色、禁用状态）
import { desc } from 'drizzle-orm';
import { db } from '@/lib/db';
import { users } from '@/lib/db/schema';
import { requireAdmin, forbidden } from '@/lib/admin';

export async function GET() {
  if (!(await requireAdmin())) return forbidden();
  const rows = await db.select({
    id: users.id, email: users.email, balance: users.balance,
    role: users.role, disabled: users.disabled, createdAt: users.createdAt,
  }).from(users).orderBy(desc(users.id));
  return Response.json(rows);
}
