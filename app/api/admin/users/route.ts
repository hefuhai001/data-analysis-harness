/**
 * 作用：管理端用户接口，分页获取全部用户（含余额、角色、禁用状态）。
 * 位置：components/AdminUsers.tsx。
 * 输入：GET ?page=&pageSize=（默认每页 10）。
 * 输出：分页结构，items 为 { id, email, balance, role, disabled, createdAt }；非管理员 403。
 */
import { count, desc } from 'drizzle-orm';
import { db } from '@/lib/db';
import { users } from '@/lib/db/schema';
import { requireAdmin, forbidden } from '@/lib/admin';
import { getPagination, pageResult } from '@/lib/pagination';

export async function GET(req: Request) {
  if (!(await requireAdmin())) return forbidden();
  const { page, pageSize, offset } = getPagination(new URL(req.url), 10);
  const [{ value: total }] = await db.select({ value: count() }).from(users);
  const rows = await db.select({
    id: users.id, email: users.email, balance: users.balance,
    role: users.role, disabled: users.disabled, createdAt: users.createdAt,
  }).from(users).orderBy(desc(users.id)).limit(pageSize).offset(offset);
  return Response.json(pageResult(rows, total, page, pageSize));
}
