/**
 * 作用：管理后台模型管理，添加/行内编辑/删除模型，启停并设置默认模型。
 * 位置：app/admin/page.tsx。
 * 输入：无 props；数据来自 GET /api/admin/models。
 * 输出：模型卡片 + 表格 JSX；写操作调用 /api/admin/models 与 /api/admin/models/[id]。
 */
'use client';

import { useEffect, useState } from 'react';

interface Model {
  id: number;
  name: string;
  displayName: string;
  baseUrl: string;
  apiKey: string;
  inputPrice: string;
  outputPrice: string;
  enabled: boolean;
}

const inputCls = 'w-full rounded-md border border-border bg-input-bg px-3 py-2 text-sm placeholder:text-muted transition-colors duration-150 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/40';
const actionCls = 'rounded-md border px-2 py-1 text-xs transition-colors duration-150';
const cellInputCls = 'w-full min-w-20 rounded-md border border-border bg-input-bg px-2 py-1.5 text-sm transition-colors duration-150 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/40';

const emptyForm = { name: '', displayName: '', baseUrl: '', apiKey: '', inputPrice: '0', outputPrice: '0' };

export default function AdminModels() {
  const [list, setList] = useState<Model[]>([]);
  const [defaultId, setDefaultId] = useState<string>('');
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editForm, setEditForm] = useState(emptyForm);
  const [msg, setMsg] = useState('');

  async function load() {
    const [models, settings] = await Promise.all([
      fetch('/api/admin/models').then((r) => r.json()),
      fetch('/api/admin/settings').then((r) => r.json()),
    ]);
    setList(models);
    setDefaultId(String(settings.defaultModelId ?? ''));
  }
  // eslint-disable-next-line react-hooks/set-state-in-effect -- setState 实际发生在 await 之后
  useEffect(() => { load(); }, []);

  async function add() {
    const res = await fetch('/api/admin/models', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
    });
    if (res.ok) {
      setForm(emptyForm);
      setMsg('');
      load();
    } else {
      setMsg((await res.json()).error ?? '添加失败');
    }
  }

  async function patch(id: number, body: object) {
    const res = await fetch(`/api/admin/models/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!res.ok) setMsg((await res.json()).error ?? '保存失败');
    else setMsg('');
    load();
  }

  function startEdit(m: Model) {
    setEditingId(m.id);
    setEditForm({ name: m.name, displayName: m.displayName, baseUrl: m.baseUrl, apiKey: m.apiKey, inputPrice: m.inputPrice, outputPrice: m.outputPrice });
  }

  async function saveEdit(id: number) {
    if (!editForm.name.trim() || !editForm.baseUrl.trim()) {
      setMsg('模型名和 BaseURL 不能为空');
      return;
    }
    await patch(id, {
      name: editForm.name.trim(),
      displayName: editForm.displayName.trim(),
      baseUrl: editForm.baseUrl.trim(),
      apiKey: editForm.apiKey,
      inputPrice: editForm.inputPrice,
      outputPrice: editForm.outputPrice,
    });
    setEditingId(null);
  }

  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight">模型管理</h1>
      <p className="mt-1 text-sm text-muted">管理可用模型、计费价格与默认模型</p>
      {msg && <p className="mt-2 text-sm text-danger">{msg}</p>}

      <div className="mt-6 overflow-x-auto rounded-lg border border-border bg-card">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-muted">
              <th className="px-4 py-3 font-medium">模型名</th>
              <th className="px-4 py-3 font-medium">显示名</th>
              <th className="px-4 py-3 font-medium">BaseURL</th>
              <th className="px-4 py-3 font-medium">API Key</th>
              <th className="px-4 py-3 font-medium">输入价</th>
              <th className="px-4 py-3 font-medium">输出价</th>
              <th className="px-4 py-3 font-medium">状态</th>
              <th className="px-4 py-3 font-medium">操作</th>
            </tr>
          </thead>
          <tbody>{list.map((m) => (
            <tr key={m.id} className="border-b border-border transition-colors duration-150 last:border-b-0 hover:bg-card-hover">
              {editingId === m.id ? (
                <>
                  <td className="px-4 py-2"><input className={cellInputCls} value={editForm.name} onChange={(e) => setEditForm({ ...editForm, name: e.target.value })} /></td>
                  <td className="px-4 py-2"><input className={cellInputCls} value={editForm.displayName} onChange={(e) => setEditForm({ ...editForm, displayName: e.target.value })} /></td>
                  <td className="px-4 py-2"><input className={cellInputCls} value={editForm.baseUrl} onChange={(e) => setEditForm({ ...editForm, baseUrl: e.target.value })} /></td>
                  <td className="px-4 py-2"><input className={cellInputCls} value={editForm.apiKey} onChange={(e) => setEditForm({ ...editForm, apiKey: e.target.value })} /></td>
                  <td className="px-4 py-2"><input className={cellInputCls} value={editForm.inputPrice} onChange={(e) => setEditForm({ ...editForm, inputPrice: e.target.value })} /></td>
                  <td className="px-4 py-2"><input className={cellInputCls} value={editForm.outputPrice} onChange={(e) => setEditForm({ ...editForm, outputPrice: e.target.value })} /></td>
                  <td className="px-4 py-2 text-xs text-muted">编辑中</td>
                  <td className="whitespace-nowrap px-4 py-2">
                    <span className="inline-flex space-x-2">
                      <button className="rounded-md bg-foreground px-2 py-1 text-xs text-background transition-opacity duration-150 hover:opacity-90" onClick={() => saveEdit(m.id)}>保存</button>
                      <button className={`${actionCls} border-border text-muted hover:bg-card-hover`} onClick={() => setEditingId(null)}>取消</button>
                    </span>
                  </td>
                </>
              ) : (
                <>
                  <td className="whitespace-nowrap px-4 py-3 font-medium">{m.name}{String(m.id) === defaultId && ' ⭐'}</td>
                  <td className="whitespace-nowrap px-4 py-3">{m.displayName || <span className="text-muted">—</span>}</td>
                  <td className="max-w-40 truncate px-4 py-3 font-mono text-xs text-muted">{m.baseUrl}</td>
                  <td className="max-w-24 truncate px-4 py-3 font-mono text-xs text-muted">{m.apiKey ? `${m.apiKey.slice(0, 4)}****` : '—'}</td>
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
                      <button className={`${actionCls} border-border text-foreground hover:bg-card-hover`} onClick={() => startEdit(m)}>编辑</button>
                      {!m.enabled && <button className={`${actionCls} border-border text-foreground hover:bg-card-hover`} onClick={() => patch(m.id, { enabled: true })}>启用</button>}
                      {m.enabled && <button className={`${actionCls} border-border text-muted hover:bg-card-hover hover:text-foreground`} onClick={() => patch(m.id, { enabled: false })}>停用</button>}
                      <button className="rounded-md bg-foreground px-2 py-1 text-xs text-background transition-opacity duration-150 hover:opacity-90" onClick={() => patch(m.id, { isDefault: true })}>设为默认</button>
                      <button className={`${actionCls} border-danger/40 text-danger hover:bg-danger/10`} onClick={async () => { await fetch(`/api/admin/models/${m.id}`, { method: 'DELETE' }); load(); }}>删除</button>
                    </span>
                  </td>
                </>
              )}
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
