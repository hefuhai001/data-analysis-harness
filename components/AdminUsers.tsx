/**
 * 作用：管理后台用户管理，分页查看用户列表、调整余额、禁用/启用账号。
 * 位置：app/admin/users/page.tsx。
 * 输入：无 props；数据来自 GET /api/admin/users，写操作走 PATCH /api/admin/users/[id]。
 * 输出：用户表格 JSX。
 */
'use client';

import { useEffect, useState } from 'react';
import Pagination from './Pagination';

interface U { id: number; email: string; balance: string; role: string; disabled: boolean; }

const actionCls = 'rounded-md border px-2 py-1 text-xs transition-colors duration-150';

export default function AdminUsers() {
  const [list, setList] = useState<U[]>([]);
  // 分页
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  async function load(p: number) {
    const res = await fetch(`/api/admin/users?page=${p}&pageSize=10`);
    if (!res.ok) return;
    const d = await res.json();
    setList(d.items ?? []);
    setTotal(d.total ?? 0);
    setTotalPages(d.totalPages ?? 1);
  }
  // eslint-disable-next-line react-hooks/set-state-in-effect -- setState 实际发生在 await 之后
  useEffect(() => { load(page); }, [page]);

  async function patch(id: number, body: object) {
    await fetch(`/api/admin/users/${id}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    load(page);
  }

  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight">用户管理</h1>
      <p className="mt-1 text-sm text-muted">查看用户、调整余额并管理账号状态</p>

      <div className="mt-6 overflow-x-auto rounded-lg border border-border bg-card">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-muted">
              <th className="px-4 py-3 font-medium">邮箱</th>
              <th className="px-4 py-3 font-medium">余额</th>
              <th className="px-4 py-3 font-medium">角色</th>
              <th className="px-4 py-3 font-medium">状态</th>
              <th className="px-4 py-3 font-medium">操作</th>
            </tr>
          </thead>
          <tbody>{list.map((u) => (
            <tr key={u.id} className="border-b border-border transition-colors duration-150 last:border-b-0 hover:bg-card-hover">
              <td className="px-4 py-3">{u.email}</td>
              <td className="whitespace-nowrap px-4 py-3">¥{u.balance}</td>
              <td className="px-4 py-3 font-mono text-xs text-muted">{u.role}</td>
              <td className="px-4 py-3">
                <span className={u.disabled
                  ? 'inline-flex items-center rounded-full border border-danger/40 bg-danger/10 px-2 py-0.5 text-xs text-danger'
                  : 'inline-flex items-center rounded-full border border-success/40 bg-success/10 px-2 py-0.5 text-xs text-success'}
                >{u.disabled ? '已禁用' : '正常'}</span>
              </td>
              <td className="whitespace-nowrap px-4 py-3">
                <span className="inline-flex space-x-2">
                  <button className={`${actionCls} border-border text-foreground hover:bg-card-hover`} onClick={() => patch(u.id, { addBalance: '10' })}>+10元</button>
                  <button className={`${actionCls} border-border text-muted hover:bg-card-hover hover:text-foreground`} onClick={() => patch(u.id, { subtractBalance: '10' })}>-10元</button>
                  {u.disabled
                    ? <button className={`${actionCls} border-border text-foreground hover:bg-card-hover`} onClick={() => patch(u.id, { disabled: false })}>启用</button>
                    : <button className={`${actionCls} border-danger/40 text-danger hover:bg-danger/10`} onClick={() => patch(u.id, { disabled: true })}>禁用</button>}
                </span>
              </td>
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
