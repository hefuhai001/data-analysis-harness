// 资源中心客户端组件：展示当前用户全部沙箱文件，图片缩略图预览（点击查看大图）、下载与删除
'use client';

import { useCallback, useEffect, useState } from 'react';
import ImageLightbox from './ImageLightbox';

interface ResourceFile {
  path: string;
  size: number;
  mtime: string;
}

const IMG_EXT = /\.(png|jpe?g|gif|webp|svg)$/i;

function formatSize(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(2)} MB`;
}

export default function ResourceCenter() {
  const [files, setFiles] = useState<ResourceFile[]>([]);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState('');
  const [preview, setPreview] = useState<ResourceFile | null>(null);

  // 初始加载：effect 内异步 fetch，回调中才 setState，避免同步级联渲染
  useEffect(() => {
    let active = true;
    fetch('/api/resources')
      .then((r) => (r.ok ? r.json() : { files: [] }))
      .then((d) => {
        if (active) {
          setFiles(d.files ?? []);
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
    if (res.ok) setFiles((await res.json()).files ?? []);
    setLoading(false);
  }, []);

  async function remove(rel: string) {
    if (!confirm(`确定删除 ${rel} 吗？此操作不可恢复。`)) return;
    const res = await fetch(`/api/resources?path=${encodeURIComponent(rel)}`, { method: 'DELETE' });
    if (res.ok) {
      setFiles((f) => f.filter((x) => x.path !== rel));
      setMsg('');
    } else {
      setMsg((await res.json()).error ?? '删除失败');
    }
  }

  return (
    <div className="rounded-lg border border-border bg-card shadow-sm">
      <div className="flex items-center justify-between border-b border-border px-6 py-4">
        <span className="text-sm font-medium">全部文件（{loading ? '…' : files.length}）</span>
        <button onClick={refresh} className="rounded-md border border-border px-2.5 py-1 text-xs transition-colors duration-150 hover:bg-card-hover">
          刷新
        </button>
      </div>
      {msg && <p className="px-6 py-2 text-sm text-danger">{msg}</p>}
      {!loading && files.length === 0 && (
        <p className="px-6 py-10 text-center text-sm text-muted">暂无资源，去聊天里让 Agent 生成分析结果吧</p>
      )}
      {files.length > 0 && (
        <ul className="divide-y divide-border">
          {files.map((f) => {
            const isImg = IMG_EXT.test(f.path);
            return (
              <li key={f.path} className="flex items-center gap-4 px-6 py-3 transition-colors duration-150 hover:bg-card-hover">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-md border border-border bg-card-hover">
                  {isImg ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={`/api/files/${f.path}`}
                      alt={f.path}
                      className="h-full w-full cursor-zoom-in object-cover"
                      loading="lazy"
                      onClick={() => setPreview(f)}
                    />
                  ) : (
                    <span className="font-mono text-[10px] text-muted">{f.path.split('.').pop()?.toUpperCase()}</span>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm" title={f.path}>
                    {isImg ? (
                      <button className="cursor-zoom-in hover:text-accent" onClick={() => setPreview(f)}>{f.path}</button>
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
                    href={`/api/files/${f.path}`}
                    download
                    className="rounded-md border border-border px-2.5 py-1 text-xs transition-colors duration-150 hover:bg-card-hover"
                  >
                    下载
                  </a>
                  <button
                    onClick={() => remove(f.path)}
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
      {preview && <ImageLightbox src={`/api/files/${preview.path}`} name={preview.path} onClose={() => setPreview(null)} />}
    </div>
  );
}
