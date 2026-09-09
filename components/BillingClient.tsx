/**
 * 作用：账单页客户端组件，展示余额、充值档位、订单与用量明细，并提供充值入口。
 * 位置：app/(site)/billing/page.tsx。
 * 输入：props 无；数据来自 /api/billing/usage 与 /api/billing/orders。
 * 输出：账单页 JSX；充值时调用 POST /api/billing/orders 并跳转支付链接。
 */
'use client';

import { useCallback, useEffect, useState } from 'react';
import Pagination from './Pagination';

interface Usage { id: number; inputTokens: number; outputTokens: number; cost: string; createdAt: string; }
interface Order { id: number; outTradeNo: string; amount: string; status: string; createdAt: string; }

const AMOUNTS = [5, 10, 30, 50, 100];

export default function BillingClient() {
  const [balance, setBalance] = useState('');
  const [usage, setUsage] = useState<Usage[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [msg, setMsg] = useState('');
  // 纯 UI 选中态：仅控制充值档位高亮，不改变原有充值流程
  const [selected, setSelected] = useState<number | null>(null);
  // 用量明细分页
  const [usagePage, setUsagePage] = useState(1);
  const [usageTotal, setUsageTotal] = useState(0);
  const [usageTotalPages, setUsageTotalPages] = useState(1);

  async function loadOrders() {
    setOrders(await fetch('/api/billing/orders').then((r) => r.json()));
  }

  const loadUsage = useCallback(async (page: number) => {
    const res = await fetch(`/api/billing/usage?page=${page}&pageSize=10`);
    if (!res.ok) return;
    const d = await res.json();
    setBalance(d.balance);
    setUsage(d.items ?? []);
    setUsageTotal(d.total ?? 0);
    setUsageTotalPages(d.totalPages ?? 1);
  }, []);

  // eslint-disable-next-line react-hooks/set-state-in-effect -- setState 实际发生在 await 之后
  useEffect(() => { loadOrders(); }, []);
  // 首次加载与翻页时拉取用量明细
  // eslint-disable-next-line react-hooks/set-state-in-effect -- setState 实际发生在 await 之后
  useEffect(() => { loadUsage(usagePage); }, [usagePage, loadUsage]);

  async function recharge(amount: number) {
    setMsg('');
    const res = await fetch('/api/billing/orders', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ amount }),
    });
    const data = await res.json();
    if (!res.ok) { setMsg(data.error); return; }
    window.location.assign(data.payUrl);
  }

  // 继续支付：为待支付订单重建支付链接并跳转
  async function continuePay(id: number) {
    setMsg('');
    const res = await fetch(`/api/billing/orders/${id}/pay`, { method: 'POST' });
    const data = await res.json();
    if (!res.ok) { setMsg(data.error); loadOrders(); return; }
    window.location.assign(data.payUrl);
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      {/* 页头：大标题 + 右侧主操作 */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">账单与用量</h1>
          <p className="mt-1 text-sm text-muted">管理账户余额、充值订单与 Token 用量</p>
        </div>
        <button
          onClick={() => { if (selected !== null) recharge(selected); }}
          disabled={selected === null}
          className="rounded-md bg-accent px-4 py-2 text-sm font-medium text-white transition-colors duration-150 hover:bg-accent-hover focus:outline-none focus:ring-2 focus:ring-accent/40 disabled:cursor-not-allowed disabled:opacity-50"
        >
          立即充值
        </button>
      </div>

      {/* 余额卡片 + 充值档位 */}
      <section className="mt-8 rounded-lg border border-border bg-card shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4 p-6">
          <div>
            <p className="text-sm text-muted">当前余额</p>
            <p className="mt-1 font-mono text-3xl font-semibold tracking-tight text-success">¥{balance}</p>
          </div>
          {msg && <p className="text-sm text-danger">{msg}</p>}
        </div>
        <div className="border-t border-border p-6">
          <p className="text-sm font-medium">选择充值金额</p>
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5">
            {AMOUNTS.map((a) => (
              <button key={a} onClick={() => setSelected(a)}
                className={`rounded-md border px-4 py-3 text-center transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-accent/40 ${
                  selected === a
                    ? 'border-accent ring-1 ring-accent'
                    : 'border-border hover:bg-card-hover'
                }`}
              >
                <span className="block font-mono text-base font-semibold">¥{a}</span>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* 订单 */}
      <section className="mt-10">
        <h2 className="text-lg font-semibold tracking-tight">订单</h2>
        <div className="mt-3 overflow-x-auto rounded-lg border border-border bg-card shadow-sm">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border">
                <th className="px-4 py-3 text-left font-normal text-muted">单号</th>
                <th className="px-4 py-3 text-left font-normal text-muted">金额</th>
                <th className="px-4 py-3 text-left font-normal text-muted">状态</th>
                <th className="px-4 py-3 text-left font-normal text-muted">时间</th>
                <th className="px-4 py-3 text-right font-normal text-muted">操作</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => (
                <tr key={o.id} className="border-b border-border transition-colors duration-150 last:border-b-0 hover:bg-card-hover">
                  <td className="whitespace-nowrap px-4 py-3 font-mono text-xs">{o.outTradeNo}</td>
                  <td className="px-4 py-3 font-mono">¥{o.amount}</td>
                  <td className="px-4 py-3">
                    {o.status === 'paid' ? (
                      <span className="inline-flex items-center gap-1.5 text-success">
                        <span className="h-1.5 w-1.5 rounded-full bg-success" />已支付
                      </span>
                    ) : o.status === 'cancelled' ? (
                      <span className="inline-flex items-center gap-1.5 text-muted">
                        <span className="h-1.5 w-1.5 rounded-full bg-muted" />已取消
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-warning">
                        <span className="h-1.5 w-1.5 rounded-full bg-warning" />待支付
                      </span>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-muted">{new Date(o.createdAt).toLocaleString()}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-right">
                    {o.status === 'pending' && (
                      <button
                        onClick={() => continuePay(o.id)}
                        className="rounded-md border border-accent px-2 py-1 text-xs text-accent transition-colors duration-150 hover:bg-accent/10"
                      >
                        继续支付
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {orders.length === 0 && (
                <tr><td colSpan={5} className="px-4 py-8 text-center text-muted">暂无订单</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* 用量明细 */}
      <section className="mt-10">
        <h2 className="text-lg font-semibold tracking-tight">用量明细</h2>
        <div className="mt-3 overflow-x-auto rounded-lg border border-border bg-card shadow-sm">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border">
                <th className="px-4 py-3 text-left font-normal text-muted">时间</th>
                <th className="px-4 py-3 text-left font-normal text-muted">输入</th>
                <th className="px-4 py-3 text-left font-normal text-muted">输出</th>
                <th className="px-4 py-3 text-left font-normal text-muted">费用</th>
              </tr>
            </thead>
            <tbody>
              {usage.map((u) => (
                <tr key={u.id} className="border-b border-border transition-colors duration-150 last:border-b-0 hover:bg-card-hover">
                  <td className="whitespace-nowrap px-4 py-3 text-muted">{new Date(u.createdAt).toLocaleString()}</td>
                  <td className="px-4 py-3 font-mono">{u.inputTokens}</td>
                  <td className="px-4 py-3 font-mono">{u.outputTokens}</td>
                  <td className="px-4 py-3 font-mono">¥{Number(u.cost).toFixed(4)}</td>
                </tr>
              ))}
              {usage.length === 0 && (
                <tr><td colSpan={4} className="px-4 py-8 text-center text-muted">暂无用量记录</td></tr>
              )}
            </tbody>
          </table>
          <div className="border-t border-border">
            <Pagination page={usagePage} totalPages={usageTotalPages} total={usageTotal} onPageChange={setUsagePage} />
          </div>
        </div>
      </section>
    </div>
  );
}
