// 支付状态查询接口：按商户订单号查询当前用户订单的支付状态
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
