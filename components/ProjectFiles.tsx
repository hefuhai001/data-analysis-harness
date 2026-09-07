/**
 * 作用：项目文件面板，按「上传数据 / 输出资源」分组展示文件，支持刷新/下载/删除/大图预览。
 * 位置：ChatClient.tsx 的右侧栏与移动端抽屉。
 * 输入：props { projectId, signal?, onClose? }；数据来自 GET /api/resources?projectId=。
 * 输出：文件列表 JSX；删除/下载分别走 /api/resources 与 /api/files/<projectId>/<path>。
 */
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
const UPLOAD_PREFIX = /^\d{13}-/; // 上传文件命名前缀（毫秒时间戳）

function formatSize(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(2)} MB`;
}

// 上传数据的展示名：去掉时间戳前缀，露出原始文件名
function displayName(p: string): string {
  return UPLOAD_PREFIX.test(p) ? p.replace(UPLOAD_PREFIX, '') : p;
}

// 单个分组的文件列表（上传数据 / 输出资源）
function FileList({ projectId, items, tag, onPreview, onRemove }: {
  projectId: number;
  items: ResourceFile[];
  tag: 'upload' | 'output';
  onPreview: (src: string, name: string) => void;
  onRemove: (rel: string) => void;
}) {
  if (items.length === 0) return null;
  return (
    <section>
      <div className="flex items-center justify-between px-3 pb-1 pt-2.5">
        <span className="text-xs font-medium text-muted">
          {tag === 'upload' ? '↑ 上传数据' : '↓ 输出资源'}
        </span>
        <span className="font-mono text-[10px] text-muted">{items.length}</span>
      </div>
      <ul className="divide-y divide-border">
        {items.map((f) => {
          const isImg = IMG_EXT.test(f.path);
          const src = `/api/files/${projectId}/${f.path}`;
          const ext = f.path.split('.').pop()?.toUpperCase() || '?';
          const label = tag === 'upload' ? displayName(f.path) : f.path;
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
                    onClick={() => onPreview(src, label)}
                  />
                ) : (
                  <span className="font-mono text-[9px] text-muted">{ext}</span>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs" title={f.path}>
                  {isImg ? (
                    <button className="cursor-zoom-in hover:text-accent" onClick={() => onPreview(src, label)}>{label}</button>
                  ) : (
                    label
                  )}
                </p>
                <p className="font-mono text-[10px] text-muted">{formatSize(f.size)} · {new Date(f.mtime).toLocaleString()}</p>
              </div>
              <div className="flex shrink-0 flex-col gap-1">
                <a href={src} download className="rounded-md border border-border px-2 py-0.5 text-center text-[11px] transition-colors duration-150 hover:bg-card-hover">
                  下载
                </a>
                <button onClick={() => onRemove(f.path)} className="rounded-md border border-danger/40 px-2 py-0.5 text-[11px] text-danger transition-colors duration-150 hover:bg-danger/10">
                  删除
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export default function ProjectFiles({ projectId, signal = 0, onClose }: Props) {
  const [files, setFiles] = useState<ResourceFile[]>([]);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState('');
  const [preview, setPreview] = useState<{ src: string; name: string } | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    const res = await fetch(`/api/resources?projectId=${projectId}`);
    const data = await res.json().catch(() => ({ items: [] }));
    if (res.ok) {
      const group = (data.items ?? []).find((g: { projectId: number }) => g.projectId === projectId);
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

  const uploads = files.filter((f) => UPLOAD_PREFIX.test(f.path));
  const outputs = files.filter((f) => !UPLOAD_PREFIX.test(f.path));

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
        <p className="mt-0.5 text-xs text-muted">
          {loading ? '加载中…' : `上传数据 ${uploads.length} · 输出资源 ${outputs.length}`}
        </p>
      </div>

      {msg && <p className="px-3 pt-2 text-xs text-danger">{msg}</p>}

      <div className="min-h-0 flex-1 overflow-y-auto pb-2">
        {files.length === 0 ? (
          <p className="px-3 py-10 text-center text-xs text-muted">
            {loading ? '加载中…' : '暂无文件，上传数据或让 Agent 生成结果后会自动出现在这里'}
          </p>
        ) : (
          <>
            <FileList projectId={projectId} items={uploads} tag="upload"
              onPreview={(src, name) => setPreview({ src, name })} onRemove={remove} />
            <FileList projectId={projectId} items={outputs} tag="output"
              onPreview={(src, name) => setPreview({ src, name })} onRemove={remove} />
          </>
        )}
      </div>
      {preview && <ImageLightbox src={preview.src} name={preview.name} onClose={() => setPreview(null)} />}
    </div>
  );
}
