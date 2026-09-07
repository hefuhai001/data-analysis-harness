/**
 * 作用：资源中心页面组件，分页列出项目，展开时按需加载（带缓存）该项目文件，支持预览/下载/删除。
 * 位置：app/(site)/resources/page.tsx。
 * 输入：props 无；数据来自 GET /api/resources，删除走 DELETE。
 * 输出：可折叠项目卡片列表 JSX。
 */
'use client';

import { useCallback, useEffect, useState } from 'react';
import ImageLightbox from './ImageLightbox';
import Pagination from './Pagination';
import { useConfirm } from './ConfirmProvider';

interface ResourceFile { path: string; size: number; mtime: string; }
interface ProjectLite { projectId: number; name: string; }

const IMG_EXT = /\.(png|jpe?g|gif|webp|svg)$/i;

function formatSize(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(2)} MB`;
}

export default function ResourceCenter() {
  const confirm = useConfirm();
  const [projects, setProjects] = useState<ProjectLite[]>([]);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState('');
  const [preview, setPreview] = useState<{ src: string; name: string } | null>(null);
  // 项目分页
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  // 展开状态：当前展开的项目 id
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [expanding, setExpanding] = useState(false);
  // 项目文件缓存：展开过一次后不再重复请求
  const [cache, setCache] = useState<Record<number, ResourceFile[]>>({});

  const loadProjects = useCallback(async (p: number) => {
    setLoading(true);
    const res = await fetch(`/api/resources?page=${p}&pageSize=10`);
    const d = await res.json().catch(() => ({}));
    if (res.ok) {
      setProjects(d.items ?? []);
      setTotal(d.total ?? 0);
      setTotalPages(d.totalPages ?? 1);
      if ((d.items ?? []).length === 0 && (d.page ?? 1) > 1) setPage(d.page - 1);
    }
    setLoading(false);
  }, []);

  // eslint-disable-next-line react-hooks/set-state-in-effect -- setState 实际发生在 await 之后
  useEffect(() => { loadProjects(page); }, [page, loadProjects]);

  /** 折叠/展开项目卡片；展开时才按需请求该项目文件（命中缓存直接展示） */
  async function toggleProject(id: number) {
    if (expandedId === id) { setExpandedId(null); return; }
    setExpandedId(id);
    if (cache[id] !== undefined) return;
    setExpanding(true);
    const res = await fetch(`/api/resources?projectId=${id}`);
    const d = await res.json().catch(() => ({ items: [] }));
    if (res.ok) {
      const group = (d.items ?? []).find((g: { projectId: number }) => g.projectId === id);
      setCache((c) => ({ ...c, [id]: group?.files ?? [] }));
      setMsg('');
    } else {
      setCache((c) => ({ ...c, [id]: [] }));
      setMsg(d.error ?? '加载失败');
    }
    setExpanding(false);
  }

  async function remove(projectId: number, rel: string) {
    if (!(await confirm({
      title: `删除文件「${rel.split('/').pop()}」？`,
      description: '删除后不可恢复。',
      confirmText: '删除',
    }))) return;
    const res = await fetch(`/api/resources?path=${encodeURIComponent(`${projectId}/${rel}`)}`, { method: 'DELETE' });
    if (res.ok) {
      setCache((c) => ({
        ...c,
        [projectId]: (c[projectId] ?? []).filter((f) => f.path !== rel),
      }));
      setMsg('');
    } else {
      setMsg((await res.json()).error ?? '删除失败');
    }
  }

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6">
      <div className="mb-8 flex items-end justify-between border-b border-border pb-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">资源中心</h1>
          <p className="mt-1 text-sm text-muted">
            {loading ? '加载中…' : `共 ${total} 个项目，点击项目展开查看文件`}
          </p>
        </div>
        <button onClick={() => loadProjects(page)} className="rounded-lg border border-border px-3 py-2 text-sm transition-colors duration-150 hover:bg-card-hover">
          刷新
        </button>
      </div>
      {msg && <p className="mb-4 text-sm text-danger">{msg}</p>}
      {!loading && projects.length === 0 && (
        <p className="rounded-lg border border-border bg-card py-16 text-center text-sm text-muted shadow-sm">
          暂无项目，进入项目聊天里让 Agent 生成分析结果吧
        </p>
      )}
      <div className="flex flex-col gap-3">
        {projects.map((p) => {
          const open = expandedId === p.projectId;
          const files = cache[p.projectId];
          const isExpanding = open && expanding && files === undefined;
          return (
            <section key={p.projectId} className="rounded-lg border border-border bg-card shadow-sm">
              <button
                onClick={() => toggleProject(p.projectId)}
                className="flex w-full items-center justify-between px-6 py-3.5 text-left transition-colors duration-150 hover:bg-card-hover"
              >
                <span className="text-sm font-medium">{p.name}</span>
                <span className="flex items-center gap-2 text-xs text-muted">
                  {files !== undefined && `${files.length} 个文件`}
                  <span className={`inline-block transition-transform duration-200 ${open ? 'rotate-90' : ''}`}>›</span>
                </span>
              </button>
              {open && (
                <div className="border-t border-border">
                  {isExpanding ? (
                    <p className="px-6 py-6 text-center text-xs text-muted">加载中…</p>
                  ) : (files ?? []).length === 0 ? (
                    <p className="px-6 py-6 text-center text-xs text-muted">该项目暂无文件</p>
                  ) : (
                    <ul className="divide-y divide-border">
                      {files!.map((f) => {
                        const isImg = IMG_EXT.test(f.path);
                        const src = `/api/files/${p.projectId}/${f.path}`;
                        return (
                          <li key={f.path} className="flex items-center gap-4 px-6 py-3 transition-colors duration-150 hover:bg-card-hover">
                            <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-md border border-border bg-card-hover">
                              {isImg ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={src}
                                  alt={f.path}
                                  className="h-full w-full cursor-zoom-in object-cover"
                                  loading="lazy"
                                  onClick={() => setPreview({ src, name: f.path })}
                                />
                              ) : (
                                <span className="font-mono text-[10px] text-muted">{f.path.split('.').pop()?.toUpperCase()}</span>
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm" title={f.path}>
                                {isImg ? (
                                  <button className="cursor-zoom-in hover:text-accent" onClick={() => setPreview({ src, name: f.path })}>{f.path}</button>
                                ) : (
                                  f.path
                                )}
                              </p>
                              <p className="font-mono text-xs text-muted">
                                {formatSize(f.size)} · {new Date(f.mtime).toLocaleString()}
                              </p>
                            </div>
                            <div className="flex shrink-0 gap-2">
                              <a href={src} download className="rounded-md border border-border px-2.5 py-1 text-xs transition-colors duration-150 hover:bg-card-hover">下载</a>
                              <button
                                onClick={() => remove(p.projectId, f.path)}
                                className="rounded-md border border-danger/40 px-2.5 py-1 text-xs text-danger transition-colors duration-150 hover:bg-danger/10"
                              >删除</button>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              )}
            </section>
          );
        })}
      </div>
      <div className="mt-4 flex justify-end rounded-lg border border-border bg-card">
        <Pagination page={page} totalPages={totalPages} total={total} onPageChange={setPage} />
      </div>
      {preview && <ImageLightbox src={preview.src} name={preview.name} onClose={() => setPreview(null)} />}
    </div>
  );
}
