// 订单管理页：服务端直查最近 200 条充值订单并分页展示
import { desc, eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { orders, users } from '@/lib/db/schema';

export default async function AdminOrders() {
  const rows = await db.select({
    id: orders.id, outTradeNo: orders.outTradeNo, amount: orders.amount,
    status: orders.status, email: users.email, createdAt: orders.createdAt,
  }).from(orders).leftJoin(users, eq(orders.userId, users.id)).orderBy(desc(orders.id)).limit(200);
  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight">订单</h1>
      <p className="mt-1 text-sm text-muted">最近 200 条充值订单</p>
      <div className="mt-6 overflow-x-auto rounded-lg border border-border bg-card">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-muted">
              <th className="px-4 py-3 font-medium">单号</th>
              <th className="px-4 py-3 font-medium">用户</th>
              <th className="px-4 py-3 font-medium">金额</th>
              <th className="px-4 py-3 font-medium">状态</th>
              <th className="px-4 py-3 font-medium">时间</th>
            </tr>
          </thead>
          <tbody>{rows.map((o) => (
            <tr key={o.id} className="border-b border-border transition-colors duration-150 last:border-b-0 hover:bg-card-hover">
              <td className="px-4 py-2.5 font-mono text-xs">{o.outTradeNo}</td>
              <td className="px-4 py-2.5">{o.email}</td>
              <td className="px-4 py-2.5">¥{o.amount}</td>
              <td className="px-4 py-2.5">
                <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs ${
                  o.status === 'paid' ? 'border-success/40 bg-success/10 text-success'
                    : o.status === 'pending' ? 'border-warning/40 bg-warning/10 text-warning'
                      : 'border-border text-muted'
                }`}>{o.status}</span>
              </td>
              <td className="px-4 py-2.5 text-muted">{o.createdAt && new Date(o.createdAt).toLocaleString()}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
    </div>
  );
}
