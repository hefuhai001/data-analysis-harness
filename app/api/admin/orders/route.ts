// 管理端订单接口：获取全部用户的充值订单列表
import { desc } from 'drizzle-orm';
import { db } from '@/lib/db';
import { orders } from '@/lib/db/schema';
import { requireAdmin, forbidden } from '@/lib/admin';

export async function GET() {
  if (!(await requireAdmin())) return forbidden();
  const rows = await db.select().from(orders).orderBy(desc(orders.id)).limit(200);
  return Response.json(rows);
}
