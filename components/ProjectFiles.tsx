// 项目文件面板组件：展示当前项目沙箱目录下的上传数据与 Agent 输出资源（含子目录），支持刷新/下载/删除/图片大图预览
'use client';

import { useCallback, useEffect, useState } from 'react';
import ImageLightbox from './ImageLightbox';

interface ResourceFile { path: string; size: number; mtime: string; }
interface Props {
  projectId: number;
  /** 外部信号（如上传完成/流式结束）变化时自动刷新 */
  signal?: number;
  /** 移动端抽屉容器传入：在标题行显示关闭按钮 */
  onClose?: () => void;
}

const IMG_EXT = /\.(png|jpe?g|gif|webp|svg)$/i;

function formatSize(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(2)} MB`;
}

export default function ProjectFiles({ projectId, signal = 0, onClose }: Props) {
  const [files, setFiles] = useState<ResourceFile[]>([]);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState('');
  const [preview, setPreview] = useState<{ src: string; name: string } | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    const res = await fetch(`/api/resources?projectId=${projectId}`);
    const data = await res.json().catch(() => ({ groups: [] }));
    if (res.ok) {
      const group = (data.groups ?? []).find((g: { projectId: number }) => g.projectId === projectId);
      setFiles(group?.files ?? []);
      setMsg('');
    } else {
      setMsg(data.error ?? '加载失败');
    }
    setLoading(false);
  }, [projectId]);

  // 挂载时加载一次；外部信号变化（新上传/Agent 跑完）时自动刷新
  // eslint-disable-next-line react-hooks/set-state-in-effect -- setState 实际发生在 await 之后
  useEffect(() => { refresh(); }, [refresh, signal]);

  async function remove(rel: string) {
    if (!confirm(`确定删除 ${rel} 吗？此操作不可恢复。`)) return;
    const res = await fetch(`/api/resources?path=${encodeURIComponent(`${projectId}/${rel}`)}`, { method: 'DELETE' });
    if (res.ok) {
      setFiles((fs) => fs.filter((f) => f.path !== rel));
    } else {
      setMsg((await res.json()).error ?? '删除失败');
    }
  }

  return (
    <div className="flex h-full min-h-0 w-full flex-col text-sm">
      <div className="border-b border-border px-3 py-2.5">
        <div className="flex items-center justify-between">
          <span className="font-medium">项目文件</span>
          <span className="flex items-center gap-2">
            <button onClick={refresh} className="text-xs text-muted transition-colors duration-150 hover:text-foreground" title="刷新">
              ↻ 刷新
            </button>
            {onClose && (
              <button onClick={onClose} aria-label="关闭" className="text-xs text-muted transition-colors duration-150 hover:text-foreground">✕</button>
            )}
          </span>
        </div>
        <p className="mt-0.5 text-xs text-muted">上传数据与输出资源{loading ? '（加载中…）' : `（${files.length} 个文件）`}</p>
      </div>

      {msg && <p className="px-3 pt-2 text-xs text-danger">{msg}</p>}

      <div className="min-h-0 flex-1 overflow-y-auto">
        {files.length === 0 ? (
          <p className="px-3 py-10 text-center text-xs text-muted">
            {loading ? '加载中…' : '暂无文件，上传数据或让 Agent 生成结果后会自动出现在这里'}
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {files.map((f) => {
              const isImg = IMG_EXT.test(f.path);
              const src = `/api/files/${projectId}/${f.path}`;
              const ext = f.path.split('.').pop()?.toUpperCase() || '?';
              return (
                <li key={f.path} className="flex items-center gap-3 px-3 py-2.5 transition-colors duration-150 hover:bg-card-hover">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-md border border-border bg-card-hover">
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
                      <span className="font-mono text-[9px] text-muted">{ext}</span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs" title={f.path}>
                      {isImg ? (
                        <button className="cursor-zoom-in hover:text-accent" onClick={() => setPreview({ src, name: f.path })}>{f.path}</button>
                      ) : (
                        f.path
                      )}
                    </p>
                    <p className="font-mono text-[10px] text-muted">{formatSize(f.size)} · {new Date(f.mtime).toLocaleString()}</p>
                  </div>
                  <div className="flex shrink-0 flex-col gap-1">
                    <a href={src} download className="rounded-md border border-border px-2 py-0.5 text-center text-[11px] transition-colors duration-150 hover:bg-card-hover">
                      下载
                    </a>
                    <button onClick={() => remove(f.path)} className="rounded-md border border-danger/40 px-2 py-0.5 text-[11px] text-danger transition-colors duration-150 hover:bg-danger/10">
                      删除
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      {preview && <ImageLightbox src={preview.src} name={preview.name} onClose={() => setPreview(null)} />}
    </div>
  );
}
