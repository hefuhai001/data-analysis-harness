/**
 * 作用：项目列表卡片（分页），支持新建、重命名、删除与进入项目。
 * 位置：app/(site)/projects/page.tsx。
 * 输入：props 无；数据来自 /api/projects（GET/POST/PATCH/DELETE）。
 * 输出：项目卡片网格 JSX，点击进入 /projects/[id]。
 */
'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Pagination from './Pagination';
import { useConfirm, usePrompt } from './ConfirmProvider';

interface Project { id: number; name: string; createdAt: string; }

export default function ProjectsClient() {
  const router = useRouter();
  const confirm = useConfirm();
  const promptDialog = usePrompt();
  const [projects, setProjects] = useState<Project[]>([]);
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [msg, setMsg] = useState('');
  // 分页
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  async function load(p: number) {
    setLoading(true);
    try {
      const res = await fetch(`/api/projects?page=${p}&pageSize=12`);
      if (!res.ok) { setProjects([]); return; }
      const d = await res.json();
      setProjects(d.items ?? []);
      setTotal(d.total ?? 0);
      setTotalPages(d.totalPages ?? 1);
      // 删除导致当前页为空且非首页时回退
      if ((d.items ?? []).length === 0 && d.page > 1) setPage(d.page - 1);
    } finally {
      setLoading(false);
    }
  }

  // eslint-disable-next-line react-hooks/set-state-in-effect -- setState 实际发生在 await 之后
  useEffect(() => { load(1); }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- setState 实际发生在 await 之后
  useEffect(() => { load(page); }, [page]);

  async function create() {
    const trimmed = name.trim();
    if (!trimmed) return;
    setCreating(true);
    const res = await fetch('/api/projects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: trimmed }),
    });
    setCreating(false);
    if (res.ok) {
      const proj = await res.json();
      setMsg('');
      router.push(`/projects/${proj.id}`);
    } else {
      setMsg((await res.json()).error ?? '创建失败');
    }
  }

  async function rename(p: Project) {
    const next = await promptDialog({
      title: '重命名项目',
      initialValue: p.name,
      placeholder: '项目名称，如：用户行为分析',
      confirmText: '重命名',
    });
    if (!next || next === p.name) return;
    const res = await fetch('/api/projects', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: p.id, name: next }),
    });
    if (res.ok) setProjects((ps) => ps.map((x) => (x.id === p.id ? { ...x, name: next } : x)));
    else setMsg((await res.json()).error ?? '重命名失败');
  }

  async function remove(p: Project) {
    if (!(await confirm({
      title: `删除项目「${p.name}」？`,
      description: '该项目下的全部会话、沙箱容器与文件将被永久删除，此操作不可恢复。',
      confirmText: '删除',
    }))) return;
    const res = await fetch(`/api/projects?id=${p.id}`, { method: 'DELETE' });
    if (res.ok) {
      setMsg('');
      load(page);
    } else {
      setMsg((await res.json()).error ?? '删除失败');
    }
  }

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6">
      {/* 页头：与资源中心/账单页统一 */}
      <div className="mb-8 border-b border-border pb-6">
        <h1 className="text-2xl font-semibold tracking-tight">项目</h1>
        <p className="mt-1 text-sm text-muted">管理你的数据分析项目，每个项目拥有独立的沙箱容器与会话空间</p>
      </div>

      {/* 新建项目 */}
      <section className="mb-8 rounded-lg border border-border bg-card shadow-sm">
        <div className="border-b border-border px-6 py-4">
          <h2 className="text-sm font-medium">新建项目</h2>
          <p className="mt-0.5 text-xs text-muted">创建后进入对话界面，直接输入分析需求</p>
        </div>
        <div className="flex gap-2 px-6 py-4">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && create()}
            placeholder="项目名称，如：用户行为分析"
            className="flex-1 rounded-md border border-border bg-input-bg px-3 py-2 text-sm transition-colors focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/40"
            maxLength={128}
          />
          <button
            onClick={create}
            disabled={creating || !name.trim()}
            className="rounded-md bg-accent px-4 py-2 text-sm text-white transition-colors duration-150 hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50"
          >
            {creating ? '创建中…' : '创建项目'}
          </button>
        </div>
        {msg && <p className="px-6 pb-4 text-sm text-danger">{msg}</p>}
      </section>

      {/* 项目列表 */}
      {loading ? (
        <p className="text-sm text-muted">加载中…</p>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {projects.map((p) => (
              <div
                key={p.id}
                onClick={() => router.push(`/projects/${p.id}`)}
                className="group cursor-pointer rounded-lg border border-border bg-card p-5 shadow-sm transition-all duration-150 hover:border-foreground/30 hover:shadow-md"
              >
                <div className="flex items-start justify-between">
                  <div className="min-w-0">
                    <h2 className="truncate text-base font-medium">{p.name}</h2>
                    <p className="mt-1 font-mono text-xs text-muted">{new Date(p.createdAt).toLocaleString()}</p>
                  </div>
                  <span className="text-xs text-muted opacity-0 transition-opacity duration-150 group-hover:opacity-100">进入 →</span>
                </div>
                <div className="mt-4 flex gap-2 border-t border-border pt-3 text-xs">
                  <button
                    onClick={(e) => { e.stopPropagation(); rename(p); }}
                    className="text-muted transition-colors duration-150 hover:text-foreground"
                  >
                    重命名
                  </button>
                  <button
                    onClick={(e) => { e.stopPropagation(); remove(p); }}
                    className="text-muted transition-colors duration-150 hover:text-danger"
                  >
                    删除
                  </button>
                </div>
              </div>
            ))}
            {projects.length === 0 && (
              <p className="col-span-full py-10 text-center text-sm text-muted">还没有项目，先创建一个吧</p>
            )}
          </div>
          <div className="mt-4 flex justify-end rounded-lg border border-border bg-card">
            <Pagination page={page} totalPages={totalPages} total={total} onPageChange={setPage} />
          </div>
        </>
      )}
    </div>
  );
}
