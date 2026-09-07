/**
 * 作用：管理端订单接口，分页获取全部用户的充值订单（联表带出邮箱）。
 * 位置：components/AdminOrders.tsx。
 * 输入：GET ?page=&pageSize=（默认每页 10）。
 * 输出：分页结构，items 为 { id, outTradeNo, amount, status, email, createdAt }；非管理员 403。
 */
import { count, desc, eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { orders, users } from '@/lib/db/schema';
import { requireAdmin, forbidden } from '@/lib/admin';
import { getPagination, pageResult } from '@/lib/pagination';

export async function GET(req: Request) {
  if (!(await requireAdmin())) return forbidden();
  const { page, pageSize, offset } = getPagination(new URL(req.url), 10);
  const [{ value: total }] = await db.select({ value: count() }).from(orders);
  const rows = await db.select({
    id: orders.id, outTradeNo: orders.outTradeNo, amount: orders.amount,
    status: orders.status, email: users.email, createdAt: orders.createdAt,
  }).from(orders).leftJoin(users, eq(orders.userId, users.id))
    .orderBy(desc(orders.id)).limit(pageSize).offset(offset);
  return Response.json(pageResult(rows, total, page, pageSize));
}
