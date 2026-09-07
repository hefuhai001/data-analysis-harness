/**
 * 作用：项目文件面板，顶部为图标 tab 栏（文件列表 / 文件树 / 容器详情）：
 *       - 文件列表：按「上传数据 / 输出资源」分组展示，支持刷新/下载/删除/大图预览；
 *       - 文件树：按目录层级折叠展示，支持展开收起、下载/预览；
 *       - 容器详情：占位 tab，暂未实现（禁用态）。
 * 位置：ChatClient.tsx 的右侧栏与移动端抽屉。
 * 输入：props { projectId, signal?, onClose? }；数据来自 GET /api/resources?projectId=。
 * 输出：文件列表 / 文件树 JSX；删除/下载分别走 /api/resources 与 /api/files/<projectId>/<path>。
 */
'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Container,
  Cpu,
  Download,
  File as FileIcon,
  FileImage,
  Folder,
  HardDrive,
  Image as ImageIcon,
  List,
  Loader2,
  RefreshCw,
  Server,
  Trash2,
  X,
} from 'lucide-react';
import ImageLightbox from './ImageLightbox';
import { useConfirm } from './ConfirmProvider';

interface ResourceFile { path: string; size: number; mtime: string; }
/** 与 lib/sandbox.getSandboxInfo 返回结构对应 */
interface SandboxInfo {
  exists: boolean;
  running: boolean;
  id?: string;
  name?: string;
  image?: string;
  status?: string;
  createdAt?: string;
  startedAt?: string;
  memoryLimitBytes?: number;
  cpuLimit?: number;
  dataBind?: string;
  error?: string;
}
interface Props {
  projectId: number;
  /** 外部信号（如上传完成/流式结束）变化时自动刷新 */
  signal?: number;
  /** 移动端抽屉容器传入：在标题行显示关闭按钮 */
  onClose?: () => void;
}

type Tab = 'list' | 'tree' | 'container';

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
          {tag === 'upload' ? '上传数据' : '输出资源'}
        </span>
        <span className="font-mono text-[10px] text-muted">{items.length}</span>
      </div>
      <ul className="divide-y divide-border">
        {items.map((f) => {
          const isImg = IMG_EXT.test(f.path);
          const src = `/api/files/${projectId}/${f.path}`;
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
                  <FileIcon size={16} strokeWidth={1.8} className="text-muted" aria-hidden />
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
              <div className="flex shrink-0 items-center gap-1">
                <a href={src} download title="下载"
                  className="rounded-md p-1.5 text-muted transition-colors duration-150 hover:bg-card-hover hover:text-foreground">
                  <Download size={14} strokeWidth={1.8} aria-hidden />
                </a>
                <button onClick={() => onRemove(f.path)} title="删除"
                  className="rounded-md p-1.5 text-muted transition-colors duration-150 hover:bg-danger/10 hover:text-danger">
                  <Trash2 size={14} strokeWidth={1.8} aria-hidden />
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/* ------------------------------------------------------------
   文件树：扁平 path 列表 → 目录树，支持折叠
   ------------------------------------------------------------ */
interface TreeNode {
  name: string;
  path: string;
  file?: ResourceFile;
  children: TreeNode[];
}

function buildTree(files: ResourceFile[]): TreeNode[] {
  const root: TreeNode = { name: '', path: '', children: [] };
  for (const f of files) {
    const parts = f.path.split('/');
    let cur = root;
    parts.forEach((part, i) => {
      const isLeaf = i === parts.length - 1;
      const path = parts.slice(0, i + 1).join('/');
      let next = cur.children.find((c) => c.name === part && (isLeaf ? c.file : !c.file));
      if (!next) {
        next = { name: part, path, children: [], ...(isLeaf ? { file: f } : {}) };
        cur.children.push(next);
      }
      cur = next;
    });
  }
  // 目录在前、文件在后，各自按名称排序
  const sortNode = (n: TreeNode) => {
    n.children.sort((a, b) => {
      const da = a.file ? 1 : 0, db = b.file ? 1 : 0;
      return da !== db ? da - db : a.name.localeCompare(b.name);
    });
    n.children.forEach(sortNode);
  };
  sortNode(root);
  return root.children;
}

function TreeItem({ projectId, node, depth, onPreview }: {
  projectId: number;
  node: TreeNode;
  depth: number;
  onPreview: (src: string, name: string) => void;
}) {
  const [open, setOpen] = useState(depth < 2); // 前两层默认展开，深层折叠

  if (node.file) {
    const f = node.file;
    const isImg = IMG_EXT.test(f.path);
    const src = `/api/files/${projectId}/${f.path}`;
    return (
      <div className="flex items-center gap-1.5 rounded-md py-1 pr-2 transition-colors duration-150 hover:bg-card-hover"
        style={{ paddingLeft: `${depth * 14 + 8}px` }}>
        {isImg
          ? <FileImage size={14} strokeWidth={1.8} className="shrink-0 text-accent" aria-hidden />
          : <FileIcon size={14} strokeWidth={1.8} className="shrink-0 text-muted" aria-hidden />}
        {isImg ? (
          <button className="min-w-0 cursor-zoom-in truncate text-xs hover:text-accent"
            onClick={() => onPreview(src, node.name)}>{node.name}</button>
        ) : (
          <span className="min-w-0 truncate text-xs" title={f.path}>{node.name}</span>
        )}
        <span className="ml-auto shrink-0 font-mono text-[10px] text-muted">{formatSize(f.size)}</span>
        <a href={src} download title="下载"
          className="shrink-0 rounded-md p-1 text-muted transition-colors duration-150 hover:bg-card-hover hover:text-foreground">
          <Download size={12} strokeWidth={1.8} aria-hidden />
        </a>
      </div>
    );
  }

  return (
    <div>
      <button
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center gap-1.5 rounded-md py-1 pr-2 text-left transition-colors duration-150 hover:bg-card-hover"
        style={{ paddingLeft: `${depth * 14 + 4}px` }}>
        {open
          ? <ChevronDown size={13} strokeWidth={1.8} className="shrink-0 text-muted" aria-hidden />
          : <ChevronRight size={13} strokeWidth={1.8} className="shrink-0 text-muted" aria-hidden />}
        <Folder size={14} strokeWidth={1.8} className="shrink-0 text-accent" aria-hidden />
        <span className="min-w-0 truncate text-xs font-medium">{node.name}</span>
        <span className="ml-auto shrink-0 font-mono text-[10px] text-muted">{node.children.length}</span>
      </button>
      {open && node.children.map((c) => (
        <TreeItem key={c.path} projectId={projectId} node={c} depth={depth + 1} onPreview={onPreview} />
      ))}
    </div>
  );
}

function FileTree({ projectId, files, onPreview }: {
  projectId: number;
  files: ResourceFile[];
  onPreview: (src: string, name: string) => void;
}) {
  const tree = useMemo(() => buildTree(files), [files]);
  return (
    <div className="px-1.5 py-2">
      {tree.map((n) => (
        <TreeItem key={n.path} projectId={projectId} node={n} depth={0} onPreview={onPreview} />
      ))}
    </div>
  );
}

/* ------------------------------------------------------------
   容器详情：展示沙箱容器基本信息
   ------------------------------------------------------------ */
function formatBytes(n?: number): string {
  if (!n) return '—';
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / 1024 / 1024).toFixed(0)} MB`;
  return `${(n / 1024 / 1024 / 1024).toFixed(1)} GB`;
}

function InfoRow({ icon: Icon, label, children }: {
  icon: typeof Server;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-start gap-3 px-3 py-2.5 transition-colors duration-150 hover:bg-card-hover">
      <Icon size={15} strokeWidth={1.8} className="mt-0.5 shrink-0 text-muted" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="text-[11px] text-muted">{label}</p>
        <div className="mt-0.5 min-w-0 break-all text-xs">{children}</div>
      </div>
    </div>
  );
}

function ContainerInfo({ projectId }: { projectId: number }) {
  const [info, setInfo] = useState<SandboxInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setErr('');
    try {
      const res = await fetch(`/api/sandbox?projectId=${projectId}`);
      const data = await res.json();
      if (res.ok) setInfo(data);
      else setErr(data.error ?? '加载失败');
    } catch {
      setErr('加载失败');
    }
    setLoading(false);
  }, [projectId]);

  // 首次进入 tab 时加载
  // eslint-disable-next-line react-hooks/set-state-in-effect -- setState 实际发生在 await 之后
  useEffect(() => { load(); }, [load]);

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 py-10 text-xs text-muted">
        <Loader2 size={14} strokeWidth={1.8} className="animate-spin" aria-hidden /> 加载中…
      </div>
    );
  }
  if (err) return <p className="px-3 py-6 text-center text-xs text-danger">{err}</p>;
  if (!info?.exists) {
    return (
      <p className="px-3 py-10 text-center text-xs leading-relaxed text-muted">
        沙箱容器尚未创建
        <br />首次执行命令或对话时会自动创建
      </p>
    );
  }

  return (
    <div className="divide-y divide-border py-1">
      <InfoRow icon={Server} label="状态">
        <span className={`inline-flex items-center gap-1.5 ${info.running ? 'text-success' : 'text-muted'}`}>
          <span className={`h-1.5 w-1.5 rounded-full ${info.running ? 'animate-pulse bg-success' : 'bg-muted'}`} aria-hidden />
          {info.running ? '运行中' : '已停止'}
        </span>
      </InfoRow>
      <InfoRow icon={Container} label="容器">{info.name ?? '—'}</InfoRow>
      <InfoRow icon={Cpu} label="容器 ID">
        <span className="font-mono">{info.id}</span>
      </InfoRow>
      <InfoRow icon={ImageIcon} label="镜像">
        <span className="font-mono">{info.image}</span>
      </InfoRow>
      <InfoRow icon={HardDrive} label="内存上限">{formatBytes(info.memoryLimitBytes)}</InfoRow>
      <InfoRow icon={Cpu} label="CPU 上限">
        {info.cpuLimit ? `${info.cpuLimit / 1e9} 核` : '—'}
      </InfoRow>
      <InfoRow icon={Folder} label="数据卷挂载">
        <span className="font-mono">{info.dataBind ?? '—'}</span>
      </InfoRow>
      <InfoRow icon={Container} label="创建时间">
        {info.createdAt ? new Date(info.createdAt).toLocaleString() : '—'}
      </InfoRow>
    </div>
  );
}

/* ------------------------------------------------------------ */

export default function ProjectFiles({ projectId, signal = 0, onClose }: Props) {
  const confirm = useConfirm();
  const [files, setFiles] = useState<ResourceFile[]>([]);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState('');
  const [preview, setPreview] = useState<{ src: string; name: string } | null>(null);
  const [tab, setTab] = useState<Tab>('list');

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
    if (!(await confirm({
      title: `删除文件「${displayName(rel)}」？`,
      description: '删除后不可恢复。',
      confirmText: '删除',
    }))) return;
    const res = await fetch(`/api/resources?path=${encodeURIComponent(`${projectId}/${rel}`)}`, { method: 'DELETE' });
    if (res.ok) {
      setFiles((fs) => fs.filter((f) => f.path !== rel));
    } else {
      setMsg((await res.json()).error ?? '删除失败');
    }
  }

  const uploads = files.filter((f) => UPLOAD_PREFIX.test(f.path));
  const outputs = files.filter((f) => !UPLOAD_PREFIX.test(f.path));

  const tabs: { key: Tab; icon: typeof List; title: string }[] = [
    { key: 'list', icon: List, title: '文件列表' },
    { key: 'tree', icon: Folder, title: '文件树' },
    { key: 'container', icon: Container, title: '容器详情' },
  ];

  return (
    <div className="flex h-full min-h-0 w-full flex-col text-sm">
      <div className="border-b border-border px-3 py-2.5">
        <div className="flex items-center justify-between">
          <span className="font-medium">项目资源</span>
          <span className="flex items-center gap-1">
            <button onClick={refresh} title="刷新" aria-label="刷新"
              className="rounded-md p-1 text-muted transition-colors duration-150 hover:bg-card-hover hover:text-foreground">
              {loading ? <Loader2 size={14} strokeWidth={1.8} className="animate-spin" aria-hidden /> : <RefreshCw size={14} strokeWidth={1.8} aria-hidden />}
            </button>
            {onClose && (
              <button onClick={onClose} aria-label="关闭"
                className="rounded-md p-1 text-muted transition-colors duration-150 hover:bg-card-hover hover:text-foreground">
                <X size={14} strokeWidth={1.8} aria-hidden />
              </button>
            )}
          </span>
        </div>

        {/* 图标 tab 栏：文件列表 / 文件树 / 容器详情 */}
        <div className="mt-2 flex items-center gap-0.5 rounded-lg border border-border bg-card-hover/50 p-0.5">
          {tabs.map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              title={t.title}
              aria-label={t.title}
              aria-selected={tab === t.key}
              className={`flex flex-1 items-center justify-center rounded-md py-1.5 transition-colors duration-150 ${
                tab === t.key
                  ? 'bg-card text-accent shadow-xs'
                  : 'text-muted hover:text-foreground'
              }`}>
              <t.icon size={15} strokeWidth={1.8} aria-hidden />
            </button>
          ))}
        </div>
        <p className="mt-1.5 text-xs text-muted">
          {loading ? '加载中…' : `上传数据 ${uploads.length} · 输出资源 ${outputs.length}`}
        </p>
      </div>

      {msg && <p className="px-3 pt-2 text-xs text-danger">{msg}</p>}

      <div className="min-h-0 flex-1 overflow-y-auto pb-2">
        {tab === 'container' ? (
          <ContainerInfo projectId={projectId} />
        ) : files.length === 0 ? (
          <p className="px-3 py-10 text-center text-xs text-muted">
            {loading ? '加载中…' : '暂无文件，上传数据或让 Agent 生成结果后会自动出现在这里'}
          </p>
        ) : tab === 'list' ? (
          <>
            <FileList projectId={projectId} items={uploads} tag="upload"
              onPreview={(src, name) => setPreview({ src, name })} onRemove={remove} />
            <FileList projectId={projectId} items={outputs} tag="output"
              onPreview={(src, name) => setPreview({ src, name })} onRemove={remove} />
          </>
        ) : (
          <FileTree projectId={projectId} files={files}
            onPreview={(src, name) => setPreview({ src, name })} />
        )}
      </div>
      {preview && <ImageLightbox src={preview.src} name={preview.name} onClose={() => setPreview(null)} />}
    </div>
  );
}
