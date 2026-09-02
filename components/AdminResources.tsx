// 管理端资源管理组件：按用户 → 项目两级分组展示全部沙箱文件，管理员可预览大图、下载与删除
'use client';

import { useCallback, useEffect, useState } from 'react';
import ImageLightbox from './ImageLightbox';
import Pagination from './Pagination';

interface ResourceFile {
  path: string;
  size: number;
  mtime: string;
}
interface ProjectGroup {
  projectId: number;
  name: string;
  files: ResourceFile[];
}
interface Group {
  userId: number;
  email: string;
  projects: ProjectGroup[];
}

const IMG_EXT = /\.(png|jpe?g|gif|webp|svg)$/i;

function formatSize(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(2)} MB`;
}

export default function AdminResources() {
  const [groups, setGroups] = useState<Group[]>([]);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState('');
  const [preview, setPreview] = useState<{ src: string; name: string } | null>(null);
  // 用户分组分页
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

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

  const refresh = useCallback(() => { load(page); }, [load, page]);

  async function remove(userId: number, projectId: number, rel: string) {
    if (!confirm(`确定删除用户 #${userId} 的 ${rel} 吗？`)) return;
    const res = await fetch(
      `/api/admin/resources?userId=${userId}&path=${encodeURIComponent(`${projectId}/${rel}`)}`,
      { method: 'DELETE' },
    );
    if (res.ok) {
      setGroups((gs) =>
        gs
          .map((g) =>
            g.userId === userId
              ? { ...g, projects: g.projects.map((p) => (p.projectId === projectId ? { ...p, files: p.files.filter((f) => f.path !== rel) } : p)) }
              : g,
          )
          .filter((g) => g.projects.some((p) => p.files.length > 0)),
      );
      setMsg('');
    } else {
      setMsg((await res.json()).error ?? '删除失败');
    }
  }

  if (loading) return <p className="text-sm text-muted">加载中…</p>;
  if (groups.length === 0) return <p className="text-sm text-muted">暂无任何用户资源</p>;

  return (
    <div className="flex flex-col gap-8">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted">有文件的用户分组共 {total} 组</p>
        <button onClick={refresh} className="rounded-md border border-border px-2.5 py-1 text-xs transition-colors duration-150 hover:bg-card-hover">
          刷新
        </button>
      </div>
      {msg && <p className="text-sm text-danger">{msg}</p>}
      {groups.map((g) => (
        <section key={g.userId} className="rounded-lg border border-border bg-card shadow-sm">
          <div className="border-b border-border px-6 py-4">
            <span className="text-sm font-medium">
              {g.email} <span className="ml-1 font-mono text-xs text-muted">#{g.userId}</span>
            </span>
          </div>
          <div className="divide-y divide-border">
            {g.projects.filter((p) => p.files.length > 0).map((p) => (
              <div key={p.projectId} className="px-6 py-4">
                <p className="mb-2 text-xs font-medium">
                  项目：{p.name} <span className="ml-1 font-mono text-muted">#{p.projectId} · {p.files.length} 个文件</span>
                </p>
                <ul className="divide-y divide-border rounded-md border border-border">
                  {p.files.map((f) => {
                    const isImg = IMG_EXT.test(f.path);
                    const src = `/api/files/${p.projectId}/${f.path}`;
                    return (
                      <li key={f.path} className="flex items-center gap-4 px-4 py-3 transition-colors duration-150 hover:bg-card-hover">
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
                          <a
                            href={src}
                            download
                            className="rounded-md border border-border px-2.5 py-1 text-xs transition-colors duration-150 hover:bg-card-hover"
                          >
                            下载
                          </a>
                          <button
                            onClick={() => remove(g.userId, p.projectId, f.path)}
                            className="rounded-md border border-danger/40 px-2.5 py-1 text-xs text-danger transition-colors duration-150 hover:bg-danger/10"
                          >
                            删除
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        </section>
      ))}
      <div className="flex justify-end rounded-lg border border-border bg-card">
        <Pagination page={page} totalPages={totalPages} total={total} onPageChange={setPage} />
      </div>
      {preview && <ImageLightbox src={preview.src} name={preview.name} onClose={() => setPreview(null)} />}
    </div>
  );
}
