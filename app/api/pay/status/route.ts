/**
 * 作用：按商户订单号查询当前用户订单的支付状态。
 * 位置：components/BillingClient.tsx（支付返回后轮询确认是否到账）。
 * 输入：GET ?outTradeNo=。
 * 输出：{ status: 'pending' | 'paid' }；订单不存在或不属于该用户 404。
 */
import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { orders } from '@/lib/db/schema';
import { getUser, unauthorized } from '@/lib/auth';

export async function GET(req: Request) {
  const user = await getUser();
  if (!user) return unauthorized();
  const outTradeNo = new URL(req.url).searchParams.get('outTradeNo') ?? '';
  const [order] = await db.select().from(orders).where(eq(orders.outTradeNo, outTradeNo));
  if (!order || order.userId !== user.id) return Response.json({ error: '不存在' }, { status: 404 });
  return Response.json({ status: order.status });
}
