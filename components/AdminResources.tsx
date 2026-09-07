/**
 * 作用：管理端资源浏览，两级折叠查看「用户 → 项目 → 文件」，展开时按需加载，支持预览/下载/删除。
 * 位置：app/admin/resources/page.tsx。
 * 输入：无 props；数据来自 GET /api/admin/resources，删除走 DELETE。
 * 输出：分组资源树表格 JSX（预览时渲染 ImageLightbox）。
 */
'use client';

import { useCallback, useEffect, useState } from 'react';
import ImageLightbox from './ImageLightbox';
import Pagination from './Pagination';
import { useConfirm } from './ConfirmProvider';

interface ResourceFile { path: string; size: number; mtime: string; }
interface ProjectLite { projectId: number; name: string; }
interface Group { userId: number; email: string; projects: ProjectLite[]; }

const IMG_EXT = /\.(png|jpe?g|gif|webp|svg)$/i;

function formatSize(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(2)} MB`;
}

export default function AdminResources() {
  const confirm = useConfirm();
  const [groups, setGroups] = useState<Group[]>([]);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState('');
  const [preview, setPreview] = useState<{ src: string; name: string } | null>(null);
  // 用户分组分页
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  // 展开状态：展开的用户、其下展开的项目
  const [openUserId, setOpenUserId] = useState<number | null>(null);
  const [openProjectId, setOpenProjectId] = useState<number | null>(null);
  const [loadingProject, setLoadingProject] = useState(false);
  // 项目文件缓存：展开过一次不再重复请求
  const [cache, setCache] = useState<Record<number, ResourceFile[]>>({});

  const load = useCallback(async (p: number) => {
    setLoading(true);
    const res = await fetch(`/api/admin/resources?page=${p}&pageSize=5`);
    const d = await res.json().catch(() => ({}));
    if (res.ok) {
      setGroups(d.items ?? []);
      setTotal(d.total ?? 0);
      setTotalPages(d.totalPages ?? 1);
      if ((d.items ?? []).length === 0 && (d.page ?? 1) > 1) setPage(d.page - 1);
    }
    setLoading(false);
  }, []);

  // eslint-disable-next-line react-hooks/set-state-in-effect -- setState 实际发生在 await 之后
  useEffect(() => { load(page); }, [page, load]);

  /** 展开/收起用户分组（切换用户时收起之前展开的项目） */
  function toggleUser(userId: number) {
    if (openUserId === userId) {
      setOpenUserId(null);
      setOpenProjectId(null);
    } else {
      setOpenUserId(userId);
      setOpenProjectId(null);
    }
  }

  /** 展开/收起项目：首次展开时才请求该项目文件（命中缓存直接展示） */
  async function toggleProject(projectId: number) {
    if (openProjectId === projectId) { setOpenProjectId(null); return; }
    setOpenProjectId(projectId);
    if (cache[projectId] !== undefined) return;
    setLoadingProject(true);
    const res = await fetch(`/api/admin/resources?projectId=${projectId}`);
    const d = await res.json().catch(() => ({ items: [] }));
    if (res.ok) {
      const group = (d.items ?? []).find((g: { projectId: number }) => g.projectId === projectId);
      setCache((c) => ({ ...c, [projectId]: group?.files ?? [] }));
      setMsg('');
    } else {
      setCache((c) => ({ ...c, [projectId]: [] }));
      setMsg(d.error ?? '加载失败');
    }
    setLoadingProject(false);
  }

  async function remove(userId: number, projectId: number, rel: string) {
    if (!(await confirm({
      title: `删除用户 #${userId} 的文件「${rel.split('/').pop()}」？`,
      description: '删除后不可恢复。',
      confirmText: '删除',
    }))) return;
    const res = await fetch(
      `/api/admin/resources?userId=${userId}&path=${encodeURIComponent(`${projectId}/${rel}`)}`,
      { method: 'DELETE' },
    );
    if (res.ok) {
      setCache((c) => ({ ...c, [projectId]: (c[projectId] ?? []).filter((f) => f.path !== rel) }));
      setMsg('');
    } else {
      setMsg((await res.json()).error ?? '删除失败');
    }
  }

  if (loading) return <p className="text-sm text-muted">加载中…</p>;
  if (groups.length === 0) return <p className="text-sm text-muted">暂无任何用户资源</p>;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted">共 {total} 个用户，点击用户展开查看项目与文件</p>
        <button onClick={() => load(page)} className="rounded-md border border-border px-2.5 py-1 text-xs transition-colors duration-150 hover:bg-card-hover">
          刷新
        </button>
      </div>
      {msg && <p className="text-sm text-danger">{msg}</p>}

      {groups.map((g) => {
        const userOpen = openUserId === g.userId;
        return (
          <section key={g.userId} className="rounded-lg border border-border bg-card shadow-sm">
            <button
              onClick={() => toggleUser(g.userId)}
              className="flex w-full items-center justify-between px-6 py-3.5 text-left transition-colors duration-150 hover:bg-card-hover"
            >
              <span className="text-sm font-medium">
                {g.email} <span className="ml-1 font-mono text-xs text-muted">#{g.userId}</span>
              </span>
              <span className="flex items-center gap-2 text-xs text-muted">
                {g.projects.length} 个项目
                <span className={`inline-block transition-transform duration-200 ${userOpen ? 'rotate-90' : ''}`}>›</span>
              </span>
            </button>

            {userOpen && (
              <div className="border-t border-border divide-y divide-border">
                {g.projects.length === 0 ? (
                  <p className="px-6 py-6 text-center text-xs text-muted">该用户暂无项目</p>
                ) : g.projects.map((p) => {
                  const projOpen = openProjectId === p.projectId;
                  const files = cache[p.projectId];
                  const isLoading = projOpen && loadingProject && files === undefined;
                  return (
                    <div key={p.projectId}>
                      <button
                        onClick={() => toggleProject(p.projectId)}
                        className="flex w-full items-center justify-between px-6 py-3 text-left transition-colors duration-150 hover:bg-card-hover"
                      >
                        <span className="text-xs font-medium">
                          项目：{p.name} <span className="ml-1 font-mono text-muted">#{p.projectId}</span>
                        </span>
                        <span className="flex items-center gap-2 text-xs text-muted">
                          {files !== undefined && `${files.length} 个文件`}
                          <span className={`inline-block transition-transform duration-200 ${projOpen ? 'rotate-90' : ''}`}>›</span>
                        </span>
                      </button>
                      {projOpen && (
                        <div className="border-t border-border bg-background/50 px-6 py-4">
                          {isLoading ? (
                            <p className="py-4 text-center text-xs text-muted">加载中…</p>
                          ) : (files ?? []).length === 0 ? (
                            <p className="py-4 text-center text-xs text-muted">该项目暂无文件</p>
                          ) : (
                            <ul className="divide-y divide-border rounded-md border border-border bg-card">
                              {files!.map((f) => {
                                const isImg = IMG_EXT.test(f.path);
                                const src = `/api/files/${p.projectId}/${f.path}`;
                                return (
                                  <li key={f.path} className="flex items-center gap-4 px-4 py-2.5 transition-colors duration-150 hover:bg-card-hover">
                                    <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-md border border-border bg-card-hover">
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
                                      <p className="truncate font-mono text-xs" title={f.path}>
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
                                        onClick={() => remove(g.userId, p.projectId, f.path)}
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
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        );
      })}

      <div className="flex justify-end rounded-lg border border-border bg-card">
        <Pagination page={page} totalPages={totalPages} total={total} onPageChange={setPage} />
      </div>
      {preview && <ImageLightbox src={preview.src} name={preview.name} onClose={() => setPreview(null)} />}
    </div>
  );
}
