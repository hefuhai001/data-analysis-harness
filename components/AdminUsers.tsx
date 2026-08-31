// 管理后台-用户管理组件：查看用户列表，调整余额并禁用/启用用户
'use client';

import { useEffect, useState } from 'react';

interface U { id: number; email: string; balance: string; role: string; disabled: boolean; }

export default function AdminUsers() {
  const [list, setList] = useState<U[]>([]);

  async function load() { setList(await fetch('/api/admin/users').then((r) => r.json())); }
  // eslint-disable-next-line react-hooks/set-state-in-effect -- setState 实际发生在 await 之后
  useEffect(() => { load(); }, []);

  async function patch(id: number, body: object) {
    await fetch(`/api/admin/users/${id}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    load();
  }

  return (
    <div>
      <h1 className="text-xl font-semibold">用户管理</h1>
      <table className="mt-4 w-full text-sm">
        <thead className="text-left text-zinc-500"><tr><th>邮箱</th><th>余额</th><th>角色</th><th>状态</th><th>操作</th></tr></thead>
        <tbody>{list.map((u) => (
          <tr key={u.id} className="border-t dark:border-zinc-800">
            <td className="py-2">{u.email}</td>
            <td>¥{u.balance}</td>
            <td>{u.role}</td>
            <td>{u.disabled ? '已禁用' : '正常'}</td>
            <td className="space-x-2">
              <button className="text-green-600" onClick={() => patch(u.id, { addBalance: '10' })}>+10元</button>
              <button className="text-orange-500" onClick={() => patch(u.id, { subtractBalance: '10' })}>-10元</button>
              {u.disabled
                ? <button className="text-blue-500" onClick={() => patch(u.id, { disabled: false })}>启用</button>
                : <button className="text-red-500" onClick={() => patch(u.id, { disabled: true })}>禁用</button>}
            </td>
          </tr>
        ))}</tbody>
      </table>
    </div>
  );
}
