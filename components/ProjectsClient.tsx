// 项目列表/新建客户端组件：展示项目卡片、创建项目、重命名、删除、进入项目
'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import LogoutButton from './LogoutButton';

interface Project { id: number; name: string; createdAt: string; }

export default function ProjectsClient({ email, role }: { email: string; role: string }) {
  const router = useRouter();
  const [projects, setProjects] = useState<Project[]>([]);
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    let active = true;
    fetch('/api/projects')
      .then((r) => (r.ok ? r.json() : []))
      .then((d) => {
        if (active) {
          setProjects(d);
          setLoading(false);
        }
      })
      .catch(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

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
      setProjects((p) => [...p, proj]);
      setName('');
      setMsg('');
      router.push(`/projects/${proj.id}`);
    } else {
      setMsg((await res.json()).error ?? '创建失败');
    }
  }

  async function rename(p: Project) {
    const next = prompt('新的项目名称', p.name)?.trim();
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
    if (!confirm(`确定删除项目「${p.name}」吗？\n该项目下的全部会话、沙箱容器与文件将被永久删除。`)) return;
    const res = await fetch(`/api/projects?id=${p.id}`, { method: 'DELETE' });
    if (res.ok) {
      setProjects((ps) => ps.filter((x) => x.id !== p.id));
      setMsg('');
    } else {
      setMsg((await res.json()).error ?? '删除失败');
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <header className="border-b border-border">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-6">
          <span className="text-sm font-medium">我的项目</span>
          <div className="flex items-center gap-3 text-xs text-muted">
            <span className="hidden sm:inline">{email}</span>
            {role === 'admin' && <a href="/admin" className="transition-colors duration-150 hover:text-foreground">后台</a>}
            <a href="/resources" className="transition-colors duration-150 hover:text-foreground">资源中心</a>
            <a href="/billing" className="transition-colors duration-150 hover:text-foreground">账单</a>
            <LogoutButton className="transition-colors duration-150 hover:text-danger" />
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-6 py-10">
        {/* 新建项目 */}
        <section className="mb-10 rounded-lg border border-border bg-card shadow-sm">
          <div className="border-b border-border px-6 py-4">
            <h1 className="text-sm font-medium">新建项目</h1>
            <p className="mt-0.5 text-xs text-muted">每个项目拥有独立的沙箱容器、数据目录与会话空间</p>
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
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {projects.map((p) => (
              <div
                key={p.id}
                onClick={() => router.push(`/projects/${p.id}`)}
                className="group cursor-pointer rounded-lg border border-border bg-card p-5 shadow-sm transition-all duration-150 hover:border-foreground/30 hover:shadow-md"
              >
                <div className="flex items-start justify-between">
                  <div className="min-w-0">
                    <h2 className="truncate text-sm font-medium">{p.name}</h2>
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
        )}
      </main>
    </div>
  );
}
