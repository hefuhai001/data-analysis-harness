// 计费页面客户端组件：展示余额、用量与订单列表，并提供充值入口（创建订单后跳转支付）
'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

interface Usage { id: number; inputTokens: number; outputTokens: number; cost: string; createdAt: string; }
interface Order { id: number; outTradeNo: string; amount: string; status: string; createdAt: string; }

const AMOUNTS = [5, 10, 30, 50, 100];

export default function BillingClient() {
  const [balance, setBalance] = useState('');
  const [usage, setUsage] = useState<Usage[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [msg, setMsg] = useState('');

  async function load() {
    const [u, o] = await Promise.all([
      fetch('/api/billing/usage').then((r) => r.json()),
      fetch('/api/billing/orders').then((r) => r.json()),
    ]);
    setBalance(u.balance); setUsage(u.records); setOrders(o);
  }

  // eslint-disable-next-line react-hooks/set-state-in-effect -- setState 实际发生在 await 之后
  useEffect(() => { load(); }, []);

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

  return (
    <div className="mx-auto max-w-3xl p-6">
      <Link href="/" className="text-sm text-zinc-500">← 返回聊天</Link>
      <h1 className="mt-4 text-xl font-semibold">余额：¥{balance}</h1>
      {msg && <p className="text-sm text-red-500">{msg}</p>}
      <div className="mt-4 flex gap-2">
        {AMOUNTS.map((a) => (
          <button key={a} onClick={() => recharge(a)}
            className="rounded border px-4 py-2 hover:bg-zinc-100 dark:hover:bg-zinc-900">充 ¥{a}</button>
        ))}
      </div>

      <h2 className="mt-8 font-medium">订单</h2>
      <table className="mt-2 w-full text-sm">
        <thead className="text-left text-zinc-500"><tr><th>单号</th><th>金额</th><th>状态</th><th>时间</th></tr></thead>
        <tbody>{orders.map((o) => (
          <tr key={o.id} className="border-t dark:border-zinc-800">
            <td className="py-1 font-mono text-xs">{o.outTradeNo}</td>
            <td>¥{o.amount}</td>
            <td>{o.status === 'paid' ? '✅ 已支付' : '⏳ 待支付'}</td>
            <td>{new Date(o.createdAt).toLocaleString()}</td>
          </tr>
        ))}</tbody>
      </table>

      <h2 className="mt-8 font-medium">用量明细（最近 100 条）</h2>
      <table className="mt-2 w-full text-sm">
        <thead className="text-left text-zinc-500"><tr><th>时间</th><th>输入</th><th>输出</th><th>费用</th></tr></thead>
        <tbody>{usage.map((u) => (
          <tr key={u.id} className="border-t dark:border-zinc-800">
            <td className="py-1">{new Date(u.createdAt).toLocaleString()}</td>
            <td>{u.inputTokens}</td>
            <td>{u.outputTokens}</td>
            <td>¥{Number(u.cost).toFixed(4)}</td>
          </tr>
        ))}</tbody>
      </table>
    </div>
  );
}
