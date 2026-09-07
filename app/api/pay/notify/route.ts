/**
 * 作用：易支付异步回调，验签通过后按订单金额给用户加款（幂等、事务化）。
 * 位置：由支付平台服务器回调，链接在 app/api/billing/orders/route.ts 中生成。
 * 输入：POST form/JSON 或 GET query 中的回调参数（含 out_trade_no、money、trade_status、sign）。
 * 输出：文本 'success' / 'fail'（HTTP 400 / 404）。
 */
import { and, eq, sql } from 'drizzle-orm';
import { db } from '@/lib/db';
import { orders, users } from '@/lib/db/schema';
import { getAllSettings } from '@/lib/settings';
import { verifyNotify } from '@/lib/epay';

/** epay notify 可能是 POST form/JSON 或 GET query，统一走同一处理函数 */
async function handleNotify(req: Request): Promise<Response> {
  const contentType = req.headers.get('content-type') ?? '';
  let params: Record<string, string>;
  if (contentType.includes('application/json')) {
    params = await req.json().catch(() => ({}));
  } else {
    params = Object.fromEntries(new URL(req.url).searchParams);
    const form = await req.formData().catch(() => null);
    if (form) for (const [k, v] of form.entries()) params[k] = String(v);
  }
  const s = await getAllSettings();
  if (!verifyNotify(params, s.epayKey)) return new Response('fail', { status: 400 });
  if (params.trade_status !== 'TRADE_SUCCESS') return new Response('success');

  const [order] = await db.select().from(orders).where(eq(orders.outTradeNo, params.out_trade_no));
  if (!order) return new Response('fail', { status: 404 });
  if (order.status === 'paid') return new Response('success'); // 幂等
  if (Number(params.money) !== Number(order.amount)) return new Response('fail', { status: 400 });

  // 事务内原子完成：条件更新（仅 pending → paid）+ 余额增加，双重幂等防并发回调重复加款
  await db.transaction(async (tx) => {
    const [res] = await tx.update(orders)
      .set({ status: 'paid', paidAt: new Date() })
      .where(and(eq(orders.id, order.id), eq(orders.status, 'pending')));
    if (res.affectedRows === 0) return 'success'; // 已被其他回调处理，幂等
    await tx.update(users).set({ balance: sql`${users.balance} + ${order.amount}` }).where(eq(users.id, order.userId));
  });
  return new Response('success');
}

export async function POST(req: Request) {
  return handleNotify(req);
}

export async function GET(req: Request) {
  return handleNotify(req);
}
