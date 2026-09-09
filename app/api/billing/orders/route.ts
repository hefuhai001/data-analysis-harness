/**
 * 作用：充值订单接口，查询当前用户订单列表，并创建新订单、生成易支付跳转链接。
 * 位置：components/BillingClient.tsx。
 * 输入：GET 无参；POST JSON { amount（1-10000） }。
 * 输出：GET→最近 50 条订单；POST→{ outTradeNo, payUrl }；金额无效 400，未配置支付渠道 503。
 */
import { randomUUID } from 'node:crypto';
import { and, desc, eq, lt } from 'drizzle-orm';
import { db } from '@/lib/db';
import { orders } from '@/lib/db/schema';
import { getUser, unauthorized } from '@/lib/auth';
import { getAllSettings } from '@/lib/settings';
import { buildPayUrl } from '@/lib/epay';
import { PENDING_EXPIRE_MS } from '@/lib/billing';

export async function GET() {
  const user = await getUser();
  if (!user) return unauthorized();
  // 惰性过期：超过时限仍未支付的订单自动置为已取消
  await db.update(orders).set({ status: 'cancelled' }).where(and(
    eq(orders.userId, user.id),
    eq(orders.status, 'pending'),
    lt(orders.createdAt, new Date(Date.now() - PENDING_EXPIRE_MS)),
  ));
  const rows = await db.select().from(orders)
    .where(eq(orders.userId, user.id)).orderBy(desc(orders.id)).limit(50);
  return Response.json(rows);
}

export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return unauthorized();
  const body = (await req.json().catch(() => null)) as { amount?: unknown } | null;
  const money = Number(body?.amount);
  if (!Number.isFinite(money) || money < 1 || money > 10000) {
    return Response.json({ error: '金额无效（1-10000）' }, { status: 400 });
  }
  const s = await getAllSettings();
  if (!s.epayGateway || !s.epayPid || !s.epayKey) {
    return Response.json({ error: '管理员未配置支付渠道' }, { status: 503 });
  }
  const outTradeNo = `SA${Date.now()}${randomUUID().slice(0, 8)}`;
  await db.insert(orders).values({
    userId: user.id, outTradeNo, amount: money.toFixed(2), status: 'pending',
  });
  const origin = process.env.BASE_URL ?? new URL(req.url).origin;
  const url = buildPayUrl(
    { gateway: s.epayGateway, pid: s.epayPid, key: s.epayKey },
    {
      outTradeNo, name: '余额充值', money: money.toFixed(2),
      notifyUrl: `${origin}/api/pay/notify`, returnUrl: `${origin}/billing`,
    },
  );
  return Response.json({ outTradeNo, payUrl: url });
}
