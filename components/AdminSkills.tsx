/**
 * 作用：管理后台 Skill 管理，列表启停/删除、粘贴 SKILL.md 新建、编辑正文与脚本。
 * 位置：app/admin/skills/page.tsx。
 * 输入：无 props；数据来自 GET /api/admin/skills，写操作走 POST / PATCH / DELETE。
 * 输出：Skill 列表与表单 JSX。
 */
'use client';

import { useEffect, useState } from 'react';

interface SkillRow {
  id: number;
  name: string;
  description: string;
  content: string;
  scripts: Record<string, string>;
  enabled: boolean;
}

const inputCls = 'w-full rounded-md border border-border bg-input-bg px-3 py-2 text-sm placeholder:text-muted transition-colors duration-150 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/40';
const actionCls = 'rounded-md border px-2 py-1 text-xs transition-colors duration-150';

export default function AdminSkills() {
  const [list, setList] = useState<SkillRow[]>([]);
  const [raw, setRaw] = useState('');
  const [scriptsText, setScriptsText] = useState('');
  const [msg, setMsg] = useState('');
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editContent, setEditContent] = useState('');
  const [editScripts, setEditScripts] = useState('');

  async function load() {
    const rows = await fetch('/api/admin/skills').then((r) => r.json());
    setList(Array.isArray(rows) ? rows : []);
  }
  // eslint-disable-next-line react-hooks/set-state-in-effect -- setState 实际发生在 await 之后
  useEffect(() => { load(); }, []);

  async function add() {
    let scripts: Record<string, string> | undefined;
    if (scriptsText.trim()) {
      try {
        scripts = JSON.parse(scriptsText);
      } catch {
        setMsg('脚本 JSON 格式错误');
        return;
      }
    }
    const res = await fetch('/api/admin/skills', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: raw, scripts }),
    });
    if (res.ok) {
      setRaw(''); setScriptsText(''); setMsg('');
      load();
    } else {
      setMsg((await res.json()).error ?? '创建失败');
    }
  }

  async function patch(id: number, body: object) {
    const res = await fetch(`/api/admin/skills/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!res.ok) setMsg((await res.json()).error ?? '保存失败');
    else setMsg('');
    load();
  }

  function startEdit(s: SkillRow) {
    setEditingId(s.id);
    setEditContent(s.content);
    setEditScripts(JSON.stringify(s.scripts ?? {}, null, 2));
  }

  async function saveEdit(id: number) {
    let scripts: Record<string, string> | undefined;
    if (editScripts.trim()) {
      try { scripts = JSON.parse(editScripts); } catch { setMsg('脚本 JSON 格式错误'); return; }
    }
    await patch(id, { content: editContent, ...(scripts ? { scripts } : {}) });
    setEditingId(null);
  }

  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight">Skill 管理</h1>
      <p className="mt-1 text-sm text-muted">维护代理可用的 Skills（SKILL.md + 脚本）。启用中的 skill 会注入主代理提示词清单。</p>
      {msg && <p className="mt-2 text-sm text-danger">{msg}</p>}

      <div className="mt-6 space-y-4">
        {list.map((s) => (
          <div key={s.id} className="rounded-lg border border-border bg-card">
            <div className="flex flex-wrap items-center gap-3 px-6 py-4">
              <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs ${s.enabled ? 'border-success/40 bg-success/10 text-success' : 'border-border text-muted'}`}>
                {s.enabled ? '启用' : '停用'}
              </span>
              <span className="font-mono text-sm font-medium">{s.name}</span>
              <span className="text-sm text-muted">{s.description}</span>
              <span className="ml-auto flex items-center gap-2">
                <button className={`${actionCls} border-border text-foreground hover:bg-card-hover`} onClick={() => startEdit(s)}>编辑</button>
                {!s.enabled && <button className={`${actionCls} border-border text-foreground hover:bg-card-hover`} onClick={() => patch(s.id, { enabled: true })}>启用</button>}
                {s.enabled && <button className={`${actionCls} border-border text-muted hover:bg-card-hover hover:text-foreground`} onClick={() => patch(s.id, { enabled: false })}>停用</button>}
                <button className={`${actionCls} border-danger/40 text-danger hover:bg-danger/10`} onClick={async () => { await fetch(`/api/admin/skills/${s.id}`, { method: 'DELETE' }); load(); }}>删除</button>
              </span>
            </div>
            {editingId === s.id && (
              <div className="space-y-3 border-t border-border p-6">
                <textarea className={`${inputCls} min-h-64 font-mono`} value={editContent} onChange={(e) => setEditContent(e.target.value)} placeholder="SKILL.md 正文" />
                <textarea className={`${inputCls} min-h-32 font-mono`} value={editScripts} onChange={(e) => setEditScripts(e.target.value)} placeholder='脚本 JSON，如 {"extract.py": "print(1)"}' />
                <button onClick={() => saveEdit(s.id)} className="rounded-md bg-foreground px-4 py-2 text-sm font-medium text-background transition-opacity duration-150 hover:opacity-90">保存</button>
              </div>
            )}
          </div>
        ))}
      </div>

      <div className="mt-8 rounded-lg border border-border bg-card">
        <div className="border-b border-border px-6 py-4 font-medium">新增 Skill</div>
        <div className="space-y-3 p-6">
          <textarea className={`${inputCls} min-h-64 font-mono`} value={raw} onChange={(e) => setRaw(e.target.value)} placeholder={'粘贴完整 SKILL.md，例如：\n---\nname: csv-profiler\ndescription: 分析 CSV 数据质量，输出列类型与缺失率报告。\n---\n\n# CSV 数据质量分析\n1. 运行 python3 .skills/csv-profiler/profile.py /data/xxx.csv\n...'} />
          <textarea className={`${inputCls} min-h-24 font-mono`} value={scriptsText} onChange={(e) => setScriptsText(e.target.value)} placeholder='脚本（可选）：JSON 对象，如 {"profile.py": "import sys\\n..."}' />
          <button onClick={add} className="rounded-md bg-foreground px-4 py-2 text-sm font-medium text-background transition-opacity duration-150 hover:opacity-90">创建</button>
        </div>
      </div>
    </div>
  );
}
