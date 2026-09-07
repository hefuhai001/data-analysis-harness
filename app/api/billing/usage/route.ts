/**
 * 作用：返回当前用户余额及分页的用量计费记录。
 * 位置：components/BillingClient.tsx。
 * 输入：GET ?page=&pageSize=（默认每页 10）。
 * 输出：{ balance, items, total, page, pageSize, totalPages }；未登录 401。
 */
import { count, desc, eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { usageRecords } from '@/lib/db/schema';
import { getUser, unauthorized } from '@/lib/auth';
import { getPagination, pageResult } from '@/lib/pagination';

export async function GET(req: Request) {
  const user = await getUser();
  if (!user) return unauthorized();
  const { page, pageSize, offset } = getPagination(new URL(req.url), 10);
  const where = eq(usageRecords.userId, user.id);
  const [{ value: total }] = await db.select({ value: count() }).from(usageRecords).where(where);
  const rows = await db.select().from(usageRecords)
    .where(where).orderBy(desc(usageRecords.id)).limit(pageSize).offset(offset);
  return Response.json({ balance: user.balance, ...pageResult(rows, total, page, pageSize) });
}
