/**
 * 作用：管理后台充值订单列表，分页展示全部用户的订单。
 * 位置：app/admin/orders/page.tsx。
 * 输入：无 props；数据来自 GET /api/admin/orders（配合 Pagination 组件）。
 * 输出：订单表格 JSX。
 */
'use client';

import { useEffect, useState } from 'react';
import Pagination from './Pagination';

interface Order {
  id: number;
  outTradeNo: string;
  amount: string;
  status: string;
  email: string | null;
  createdAt: string | null;
}

export default function AdminOrders() {
  const [rows, setRows] = useState<Order[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  async function load(p: number) {
    const res = await fetch(`/api/admin/orders?page=${p}&pageSize=10`);
    if (!res.ok) return;
    const d = await res.json();
    setRows(d.items ?? []);
    setTotal(d.total ?? 0);
    setTotalPages(d.totalPages ?? 1);
  }
  // eslint-disable-next-line react-hooks/set-state-in-effect -- setState 实际发生在 await 之后
  useEffect(() => { load(page); }, [page]);

  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight">订单</h1>
      <p className="mt-1 text-sm text-muted">全部充值订单（共 {total} 条）</p>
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
        <div className="border-t border-border">
          <Pagination page={page} totalPages={totalPages} total={total} onPageChange={setPage} />
        </div>
      </div>
    </div>
  );
}
