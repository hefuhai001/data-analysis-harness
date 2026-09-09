/**
 * 作用：待支付订单「继续支付」——重新生成易支付跳转链接（原链接有时效，过期后需重建）。
 * 位置：components/BillingClient.tsx（订单列表的继续支付按钮）。
 * 输入：POST /api/billing/orders/[id]/pay。
 * 输出：{ payUrl }；订单不存在 404，非待支付 400，已过期自动取消后返回 400，未配置支付渠道 503。
 */
import { and, eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { orders } from '@/lib/db/schema';
import { getUser, unauthorized } from '@/lib/auth';
import { getAllSettings } from '@/lib/settings';
import { buildPayUrl } from '@/lib/epay';
import { PENDING_EXPIRE_MS } from '@/lib/billing';

type Ctx = { params: Promise<{ id: string }> };

export async function POST(_req: Request, ctx: Ctx) {
  const user = await getUser();
  if (!user) return unauthorized();
  const { id } = await ctx.params;
  const idNum = Number(id);
  if (!Number.isInteger(idNum) || idNum <= 0) {
    return Response.json({ error: '参数错误' }, { status: 400 });
  }
  const [order] = await db.select().from(orders).where(and(
    eq(orders.id, idNum), eq(orders.userId, user.id),
  )).limit(1);
  if (!order) return Response.json({ error: '订单不存在' }, { status: 404 });
  if (order.status !== 'pending') {
    return Response.json({ error: '订单已关闭，无法支付' }, { status: 400 });
  }
  // 超过支付时限：自动取消并拒绝继续支付（易支付侧订单也已过期）
  if (Date.now() - new Date(order.createdAt).getTime() > PENDING_EXPIRE_MS) {
    await db.update(orders).set({ status: 'cancelled' }).where(eq(orders.id, order.id));
    return Response.json({ error: '订单已超时自动取消，请重新下单' }, { status: 400 });
  }
  const s = await getAllSettings();
  if (!s.epayGateway || !s.epayPid || !s.epayKey) {
    return Response.json({ error: '管理员未配置支付渠道' }, { status: 503 });
  }
  const origin = process.env.BASE_URL ?? new URL(_req.url).origin;
  const url = buildPayUrl(
    { gateway: s.epayGateway, pid: s.epayPid, key: s.epayKey },
    {
      outTradeNo: order.outTradeNo, name: '余额充值', money: order.amount,
      notifyUrl: `${origin}/api/pay/notify`, returnUrl: `${origin}/billing`,
    },
  );
  return Response.json({ payUrl: url });
}
