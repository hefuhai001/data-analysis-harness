// 管理后台-模型管理组件：添加/删除模型，启用停用并设置默认模型
'use client';

import { useEffect, useState } from 'react';

interface Model { id: number; name: string; displayName: string; baseUrl: string; apiKey: string; inputPrice: string; outputPrice: string; enabled: boolean; }

export default function AdminModels() {
  const [list, setList] = useState<Model[]>([]);
  const [defaultId, setDefaultId] = useState<string>('');
  const [form, setForm] = useState({ name: '', displayName: '', baseUrl: '', apiKey: '', inputPrice: '0', outputPrice: '0' });

  async function load() {
    const [models, settings] = await Promise.all([
      fetch('/api/admin/models').then((r) => r.json()),
      fetch('/api/admin/settings').then((r) => r.json()),
    ]);
    setList(models); setDefaultId(String(settings.defaultModelId ?? ''));
  }
  // eslint-disable-next-line react-hooks/set-state-in-effect -- setState 实际发生在 await 之后
  useEffect(() => { load(); }, []);

  async function add() {
    await fetch('/api/admin/models', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
    });
    setForm({ name: '', displayName: '', baseUrl: '', apiKey: '', inputPrice: '0', outputPrice: '0' });
    load();
  }

  async function patch(id: number, body: object) {
    await fetch(`/api/admin/models/${id}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    load();
  }

  return (
    <div>
      <h1 className="text-xl font-semibold">模型管理</h1>
      <table className="mt-4 w-full text-sm">
        <thead className="text-left text-zinc-500">
          <tr><th>名称</th><th>BaseURL</th><th>输入价</th><th>输出价</th><th>状态</th><th>操作</th></tr>
        </thead>
        <tbody>{list.map((m) => (
          <tr key={m.id} className="border-t dark:border-zinc-800">
            <td className="py-2">{m.displayName || m.name}{String(m.id) === defaultId && ' ⭐'}</td>
            <td className="max-w-40 truncate font-mono text-xs">{m.baseUrl}</td>
            <td>¥{m.inputPrice}/M</td>
            <td>¥{m.outputPrice}/M</td>
            <td>{m.enabled ? '启用' : '停用'}</td>
            <td className="space-x-2">
              {!m.enabled && <button className="text-blue-500" onClick={() => patch(m.id, { enabled: true })}>启用</button>}
              {m.enabled && <button className="text-orange-500" onClick={() => patch(m.id, { enabled: false })}>停用</button>}
              <button className="text-green-600" onClick={() => patch(m.id, { isDefault: true })}>设为默认</button>
              <button className="text-red-500" onClick={async () => { await fetch(`/api/admin/models/${m.id}`, { method: 'DELETE' }); load(); }}>删除</button>
            </td>
          </tr>
        ))}</tbody>
      </table>

      <h2 className="mt-8 font-medium">新增模型</h2>
      <div className="mt-2 grid grid-cols-2 gap-2 text-sm">
        <input className="rounded border px-2 py-1.5" placeholder="模型名（如 deepseek-chat）" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        <input className="rounded border px-2 py-1.5" placeholder="显示名" value={form.displayName} onChange={(e) => setForm({ ...form, displayName: e.target.value })} />
        <input className="rounded border px-2 py-1.5 col-span-2" placeholder="BaseURL（如 https://api.deepseek.com/v1）" value={form.baseUrl} onChange={(e) => setForm({ ...form, baseUrl: e.target.value })} />
        <input className="rounded border px-2 py-1.5 col-span-2" placeholder="API Key" value={form.apiKey} onChange={(e) => setForm({ ...form, apiKey: e.target.value })} />
        <input className="rounded border px-2 py-1.5" placeholder="输入价 元/百万token" value={form.inputPrice} onChange={(e) => setForm({ ...form, inputPrice: e.target.value })} />
        <input className="rounded border px-2 py-1.5" placeholder="输出价 元/百万token" value={form.outputPrice} onChange={(e) => setForm({ ...form, outputPrice: e.target.value })} />
      </div>
      <button onClick={add} className="mt-3 rounded bg-black px-4 py-2 text-sm text-white dark:bg-white dark:text-black">添加</button>
    </div>
  );
}
