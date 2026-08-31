// 资源中心客户端组件：按项目分组展示当前用户全部沙箱文件，图片缩略图预览（点击查看大图）、下载与删除
'use client';

import { useCallback, useEffect, useState } from 'react';
import ImageLightbox from './ImageLightbox';

interface ResourceFile {
  path: string;
  size: number;
  mtime: string;
}
interface Group {
  projectId: number;
  name: string;
  files: ResourceFile[];
}

const IMG_EXT = /\.(png|jpe?g|gif|webp|svg)$/i;

function formatSize(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(2)} MB`;
}

export default function ResourceCenter() {
  const [groups, setGroups] = useState<Group[]>([]);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState('');
  const [preview, setPreview] = useState<{ src: string; name: string } | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/resources')
      .then((r) => (r.ok ? r.json() : { groups: [] }))
      .then((d) => {
        if (active) {
          setGroups(d.groups ?? []);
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

  const refresh = useCallback(async () => {
    setLoading(true);
    const res = await fetch('/api/resources');
    if (res.ok) setGroups((await res.json()).groups ?? []);
    setLoading(false);
  }, []);

  async function remove(projectId: number, rel: string) {
    if (!confirm(`确定删除 ${rel} 吗？此操作不可恢复。`)) return;
    const res = await fetch(`/api/resources?path=${encodeURIComponent(`${projectId}/${rel}`)}`, { method: 'DELETE' });
    if (res.ok) {
      setGroups((gs) =>
        gs.map((g) => (g.projectId === projectId ? { ...g, files: g.files.filter((f) => f.path !== rel) } : g)),
      );
      setMsg('');
    } else {
      setMsg((await res.json()).error ?? '删除失败');
    }
  }

  const total = groups.reduce((n, g) => n + g.files.length, 0);

  return (
    <div className="mx-auto w-full max-w-4xl">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-lg font-medium">资源中心</h1>
          <p className="text-xs text-muted">按项目汇总全部分析结果（{loading ? '…' : `${groups.length} 个项目 · ${total} 个文件`}）</p>
        </div>
        <button onClick={refresh} className="rounded-md border border-border px-2.5 py-1 text-xs transition-colors duration-150 hover:bg-card-hover">
          刷新
        </button>
      </div>
      {msg && <p className="mb-4 text-sm text-danger">{msg}</p>}
      {!loading && total === 0 && (
        <p className="rounded-lg border border-border bg-card py-16 text-center text-sm text-muted shadow-sm">
          暂无资源，进入项目聊天里让 Agent 生成分析结果吧
        </p>
      )}
      <div className="flex flex-col gap-6">
        {groups.map((g) => (
          <section key={g.projectId} className="rounded-lg border border-border bg-card shadow-sm">
            <div className="border-b border-border px-6 py-3">
              <span className="text-sm font-medium">{g.name}</span>
              <span className="ml-2 font-mono text-xs text-muted">{g.files.length} 个文件</span>
            </div>
            {g.files.length === 0 ? (
              <p className="px-6 py-6 text-center text-xs text-muted">该项目暂无文件</p>
            ) : (
              <ul className="divide-y divide-border">
                {g.files.map((f) => {
                  const isImg = IMG_EXT.test(f.path);
                  const src = `/api/files/${g.projectId}/${f.path}`;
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
                        <a
                          href={src}
                          download
                          className="rounded-md border border-border px-2.5 py-1 text-xs transition-colors duration-150 hover:bg-card-hover"
                        >
                          下载
                        </a>
                        <button
                          onClick={() => remove(g.projectId, f.path)}
                          className="rounded-md border border-danger/40 px-2.5 py-1 text-xs text-danger transition-colors duration-150 hover:bg-danger/10"
                        >
                          删除
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        ))}
      </div>
      {preview && <ImageLightbox src={preview.src} name={preview.name} onClose={() => setPreview(null)} />}
    </div>
  );
}
