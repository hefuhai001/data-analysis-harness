// 管理后台-模型管理组件：添加/删除模型，启用停用并设置默认模型（Vercel 风格卡片 + 表格）
'use client';

import { useEffect, useState } from 'react';

interface Model { id: number; name: string; displayName: string; baseUrl: string; apiKey: string; inputPrice: string; outputPrice: string; enabled: boolean; }

const inputCls = 'w-full rounded-md border border-border bg-input-bg px-3 py-2 text-sm placeholder:text-muted transition-colors duration-150 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/40';
const actionCls = 'rounded-md border px-2 py-1 text-xs transition-colors duration-150';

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
      <h1 className="text-2xl font-semibold tracking-tight">模型管理</h1>
      <p className="mt-1 text-sm text-muted">管理可用模型、计费价格与默认模型</p>

      <div className="mt-6 overflow-x-auto rounded-lg border border-border bg-card">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-muted">
              <th className="px-4 py-3 font-medium">名称</th>
              <th className="px-4 py-3 font-medium">BaseURL</th>
              <th className="px-4 py-3 font-medium">输入价</th>
              <th className="px-4 py-3 font-medium">输出价</th>
              <th className="px-4 py-3 font-medium">状态</th>
              <th className="px-4 py-3 font-medium">操作</th>
            </tr>
          </thead>
          <tbody>{list.map((m) => (
            <tr key={m.id} className="border-b border-border transition-colors duration-150 last:border-b-0 hover:bg-card-hover">
              <td className="whitespace-nowrap px-4 py-3 font-medium">{m.displayName || m.name}{String(m.id) === defaultId && ' ⭐'}</td>
              <td className="max-w-40 truncate px-4 py-3 font-mono text-xs text-muted">{m.baseUrl}</td>
              <td className="whitespace-nowrap px-4 py-3">¥{m.inputPrice}/M</td>
              <td className="whitespace-nowrap px-4 py-3">¥{m.outputPrice}/M</td>
              <td className="px-4 py-3">
                <span className={m.enabled
                  ? 'inline-flex items-center rounded-full border border-success/40 bg-success/10 px-2 py-0.5 text-xs text-success'
                  : 'inline-flex items-center rounded-full border border-border px-2 py-0.5 text-xs text-muted'}
                >{m.enabled ? '启用' : '停用'}</span>
              </td>
              <td className="whitespace-nowrap px-4 py-3">
                <span className="inline-flex space-x-2">
                  {!m.enabled && <button className={`${actionCls} border-border text-foreground hover:bg-card-hover`} onClick={() => patch(m.id, { enabled: true })}>启用</button>}
                  {m.enabled && <button className={`${actionCls} border-border text-muted hover:bg-card-hover hover:text-foreground`} onClick={() => patch(m.id, { enabled: false })}>停用</button>}
                  <button className="rounded-md bg-foreground px-2 py-1 text-xs text-background transition-opacity duration-150 hover:opacity-90" onClick={() => patch(m.id, { isDefault: true })}>设为默认</button>
                  <button className={`${actionCls} border-danger/40 text-danger hover:bg-danger/10`} onClick={async () => { await fetch(`/api/admin/models/${m.id}`, { method: 'DELETE' }); load(); }}>删除</button>
                </span>
              </td>
            </tr>
          ))}</tbody>
        </table>
      </div>

      <div className="mt-8 rounded-lg border border-border bg-card">
        <div className="border-b border-border px-6 py-4 font-medium">新增模型</div>
        <div className="p-6">
          <div className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
            <input className={inputCls} placeholder="模型名（如 deepseek-chat）" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <input className={inputCls} placeholder="显示名" value={form.displayName} onChange={(e) => setForm({ ...form, displayName: e.target.value })} />
            <input className={`${inputCls} sm:col-span-2`} placeholder="BaseURL（如 https://api.deepseek.com/v1）" value={form.baseUrl} onChange={(e) => setForm({ ...form, baseUrl: e.target.value })} />
            <input className={`${inputCls} sm:col-span-2`} placeholder="API Key" value={form.apiKey} onChange={(e) => setForm({ ...form, apiKey: e.target.value })} />
            <input className={inputCls} placeholder="输入价 元/百万token" value={form.inputPrice} onChange={(e) => setForm({ ...form, inputPrice: e.target.value })} />
            <input className={inputCls} placeholder="输出价 元/百万token" value={form.outputPrice} onChange={(e) => setForm({ ...form, outputPrice: e.target.value })} />
          </div>
          <button onClick={add} className="mt-5 rounded-md bg-foreground px-4 py-2 text-sm font-medium text-background transition-opacity duration-150 hover:opacity-90">添加</button>
        </div>
      </div>
    </div>
  );
}
