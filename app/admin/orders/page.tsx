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
      <h1 className="text-xl font-semibold">订单</h1>
      <table className="mt-4 w-full text-sm">
        <thead className="text-left text-zinc-500"><tr><th>单号</th><th>用户</th><th>金额</th><th>状态</th><th>时间</th></tr></thead>
        <tbody>{rows.map((o) => (
          <tr key={o.id} className="border-t dark:border-zinc-800">
            <td className="py-1 font-mono text-xs">{o.outTradeNo}</td>
            <td>{o.email}</td>
            <td>¥{o.amount}</td>
            <td>{o.status}</td>
            <td>{o.createdAt && new Date(o.createdAt).toLocaleString()}</td>
          </tr>
        ))}</tbody>
      </table>
    </div>
  );
}
