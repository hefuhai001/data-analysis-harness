/**
 * 作用：项目工作台（项目列表与对话界面融合后的单一界面）。
 *       左侧可折叠侧边栏：项目列表（选中项目展开会话列表）、加号新建项目；
 *       主区在未选中项目/会话时显示产品介绍卡片，选中后进入对话（输入卡片 + 模型选择 + 文件面板）。
 * 位置：app/(site)/projects/page.tsx（/projects?project=id 预选项目）。
 * 输入：props { email, role }；数据来自 /api/projects、/api/conversations、/api/chat、/api/user/model。
 * 输出：工作台 JSX；消息 POST /api/chat。
 */
'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useChat } from '@ai-sdk/react';
import { DefaultChatTransport, type UIMessage } from 'ai';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowUp, Check, ChevronDown, ChevronLeft, Copy, Database, FolderKanban, FolderOpen,
  Loader2, MessageSquare, PanelLeftClose, PanelLeftOpen, Paperclip, Pencil,
  Plus, ReceiptText, ShieldCheck, Sparkles, Square, Trash2,
} from 'lucide-react';
import { useConfirm, usePrompt } from './ConfirmProvider';
import MessageParts from './MessageParts';
import ResourceCenter from './ResourceCenter';
import BillingClient from './BillingClient';
import ProjectFiles from './ProjectFiles';
import Logo from './Logo';
import UserMenu from './UserMenu';
import ThemeToggle from './ThemeToggle';

interface Project { id: number; name: string; createdAt: string; }
interface Conv { id: number; title: string; }
interface StoredMsg { id: number; role: string; parts: unknown; }
interface ModelOption { id: number; displayName: string; }

/* ------------------------------------------------------------
   模型选择下拉
   ------------------------------------------------------------ */
function ModelPicker({ current, options, onSelect, loading }: {
  current: string;
  options: ModelOption[];
  onSelect: (id: number) => void;
  loading: boolean;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open}
        disabled={options.length === 0}
        title={options.length === 0 ? current : '切换模型'}
        className="badge max-w-48 cursor-pointer truncate transition-colors duration-150 hover:text-foreground disabled:cursor-default">
        <Sparkles size={12} strokeWidth={1.8} aria-hidden />
        <span className="truncate">{current}</span>
        {options.length > 0 && (
          <ChevronDown size={12} strokeWidth={2}
            className={`shrink-0 transition-transform duration-200 ${open ? 'rotate-180' : ''}`} aria-hidden />
        )}
      </button>
      {open && (
        <div className="card card-elevated absolute bottom-full left-0 z-50 mb-2 w-64 overflow-hidden rounded-xl p-1.5">
          <p className="mono-label px-2.5 py-1.5">选择模型</p>
          <div className="flex flex-col">
            {loading ? (
              <p className="px-2.5 py-2 text-xs text-muted">加载中…</p>
            ) : options.map((m) => (
              <button key={m.id} type="button"
                onClick={() => { onSelect(m.id); setOpen(false); }}
                className={`flex items-center justify-between rounded-md px-2.5 py-1.5 text-xs transition-colors duration-150 ${
                  m.displayName === current
                    ? 'bg-accent-soft font-medium text-accent'
                    : 'text-muted hover:bg-card-hover hover:text-foreground'
                }`}>
                <span className="truncate" title={m.displayName}>{m.displayName}</span>
                {m.displayName === current && <Check size={13} strokeWidth={2} aria-hidden />}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------
   空态：项目介绍卡片
   ------------------------------------------------------------ */
const INTRO_FEATURES = [
  { no: '01', title: '自然语言下达任务', desc: '描述目标即可，Agent 制定计划并逐步执行。' },
  { no: '02', title: '独立沙箱安全执行', desc: '每项目独享隔离容器，代码在沙箱内运行。' },
  { no: '03', title: '计划驱动与产物交付', desc: '执行过程透明可查，图表与文件可直接下载。' },
];

function IntroCard({ onCreateProject, hasProject }: {
  onCreateProject: () => void;
  hasProject: boolean;
}) {
  return (
    <div className="flex min-h-full flex-1 items-center justify-center overflow-hidden px-4 py-10">
      <div aria-hidden className="grid-bg absolute inset-0" />
      <div aria-hidden className="glow-bg absolute inset-0" />
      <div className="reveal relative z-10 w-full max-w-xl text-center">
        <div className="flex justify-center"><Logo /></div>
        <h1 className="mt-5 text-3xl font-semibold tracking-tight">
          让数据自己<span className="text-accent">回答问题</span>
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-muted">
          {hasProject
            ? '选择或新建一个会话，开始你的数据分析任务'
            : '创建一个项目开始：每个项目拥有独立的沙箱容器、数据目录与会话空间'}
        </p>
        <ul className="mt-8 flex flex-col gap-3 text-left">
          {INTRO_FEATURES.map((f) => (
            <li key={f.no} className="flex items-baseline gap-4 border-l-2 border-border pl-4 transition-colors duration-150 hover:border-accent">
              <span className="mono-label w-6 shrink-0">{f.no}</span>
              <div>
                <h3 className="text-sm font-semibold">{f.title}</h3>
                <p className="mt-0.5 text-xs leading-relaxed text-muted">{f.desc}</p>
              </div>
            </li>
          ))}
        </ul>
        <button onClick={onCreateProject}
          className="btn btn-primary mx-auto mt-8 gap-1.5 rounded-full px-6">
          <Plus size={15} strokeWidth={2} aria-hidden />
          {hasProject ? '新建对话' : '新建项目'}
        </button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------
   工作台主体
   ------------------------------------------------------------ */
export default function WorkspaceClient({ email, role }: { email: string; role: string }) {
  const confirmDialog = useConfirm();
  const promptDialog = usePrompt();
  const searchParams = useSearchParams();

  const [projects, setProjects] = useState<Project[]>([]);
  const [projectsLoading, setProjectsLoading] = useState(true);
  const [selectedProjectId, setSelectedProjectId] = useState<number | null>(null);

  const [convsByProject, setConvsByProject] = useState<Record<number, Conv[]>>({});
  const [convId, setConvId] = useState<number | null>(null);
  /** 同时展开会话列表的项目集合（点击项目 = 选中并切换展开状态） */
  const [expandedIds, setExpandedIds] = useState<Set<number>>(new Set());

  // 侧边栏折叠（桌面）与移动端抽屉
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const [uploading, setUploading] = useState(false);
  const [uploaded, setUploaded] = useState<string[]>([]);
  const [filesSignal, setFilesSignal] = useState(0);

  const [modelOptions, setModelOptions] = useState<ModelOption[]>([]);
  const [preferredModelId, setPreferredModelId] = useState<number | null>(null);
  const [modelLoading, setModelLoading] = useState(true);
  /** SPA 视图：工作台（项目/对话）/ 资源中心 / 账单，切换不卸载聊天状态 */
  const [view, setView] = useState<'chat' | 'resources' | 'billing'>('chat');

  const convIdRef = useRef<number | null>(null);
  const pendingUploads = useRef<string[]>([]);
  const autoSelected = useRef(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const stickToBottom = useRef(true);
  // 切换/恢复会话时的整批消息载入：直接定位到底部，不做平滑滚动动画
  const instantScroll = useRef(false);

  function selectConv(id: number | null) {
    convIdRef.current = id;
    setConvId(id);
  }

  const {
    messages, sendMessage, status, stop, error, setMessages,
  } = useChat({
    transport: new DefaultChatTransport({ api: '/api/chat' }),
  });

  // 贴底跟随：向上翻阅时暂停自动滚动
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const onScroll = () => {
      stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => el.removeEventListener('scroll', onScroll);
  }, []);
  useEffect(() => {
    if (!stickToBottom.current) return;
    const behavior = instantScroll.current || status === 'streaming' ? 'auto' : 'smooth';
    instantScroll.current = false;
    bottomRef.current?.scrollIntoView({ behavior });
  }, [messages, status]);

  // 模型偏好
  // eslint-disable-next-line react-hooks/set-state-in-effect -- setState 实际发生在 await 之后
  useEffect(() => {
    fetch('/api/user/model')
      .then((r) => (r.ok ? r.json() : { models: [], preferredModelId: null }))
      .then((d) => {
        setModelOptions(d.models ?? []);
        setPreferredModelId(d.preferredModelId ?? null);
      })
      .catch(() => setModelOptions([]))
      .finally(() => setModelLoading(false));
  }, []);

  async function selectModel(id: number) {
    const prev = preferredModelId;
    setPreferredModelId(id);
    const res = await fetch('/api/user/model', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ modelId: id }),
    });
    if (!res.ok) setPreferredModelId(prev);
  }

  const loadProjects = useCallback(async () => {
    setProjectsLoading(true);
    try {
      const res = await fetch('/api/projects?page=1&pageSize=100');
      const d = await res.json();
      setProjects(d.items ?? []);
    } finally {
      setProjectsLoading(false);
    }
  }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- setState 实际发生在 await 之后
  useEffect(() => { loadProjects(); }, [loadProjects]);

  async function openConv(id: number, projectId?: number) {
    setView('chat'); // 其他视图（资源中心/账单）下点会话需切回聊天视图
    selectConv(id);
    // 从其他项目的会话列表点入时，同步切换项目（文件面板/上传目录随之切换）
    if (projectId != null && projectId !== selectedProjectId) {
      setSelectedProjectId(projectId);
      localStorage.setItem('sa:lastProject', String(projectId));
    }
    localStorage.setItem('sa:lastConv', String(id));
    const res = await fetch(`/api/conversations/${id}`);
    if (res.ok) {
      const data = await res.json();
      const history = (data.messages as StoredMsg[]).map<UIMessage>((m) => ({
        id: String(m.id),
        role: m.role as UIMessage['role'],
        parts: m.parts as UIMessage['parts'],
      }));
      instantScroll.current = true; // 整批载入：直接定位底部
      setMessages(history);
      setMobileOpen(false);
    }
  }

  /** 选中项目：切换其展开状态；选中并加载会话（已选中的项目仅切换展开） */
  async function selectProject(id: number, restoreConvId?: number) {
    setMobileOpen(false);
    localStorage.setItem('sa:lastProject', String(id));
    // 已展开过则仅切换折叠，不影响当前选中项
    if (expandedIds.has(id) && selectedProjectId === id) {
      setExpandedIds((s) => { const n = new Set(s); n.delete(id); return n; });
      return;
    }
    setExpandedIds((s) => new Set(s).add(id));
    const isSwitch = selectedProjectId !== id;
    setSelectedProjectId(id);
    setView('chat');
    if (!isSwitch) return;
    autoSelected.current = false;
    selectConv(null);
    setMessages([]);
    // 有缓存用缓存，否则拉取（list 为本次实际数据，避免读到 setState 前的旧闭包值）
    let list = convsByProject[id];
    if (!list) {
      const res = await fetch(`/api/conversations?projectId=${id}`);
      if (!res.ok) return;
      list = await res.json();
      setConvsByProject((c) => ({ ...c, [id]: list }));
    }
    // 恢复场景：优先还原上次的会话；否则自动打开最近一次
    if (restoreConvId && list.some((c) => c.id === restoreConvId)) {
      await openConv(restoreConvId);
      return;
    }
    if (!autoSelected.current && convIdRef.current === null && list.length > 0) {
      autoSelected.current = true;
      await openConv(list[0].id);
    }
  }

  // 首次挂载：URL 参数优先，其次恢复上次选中的项目与会话（刷新后保持现场）
  // eslint-disable-next-line react-hooks/set-state-in-effect -- setState 实际发生在 await 之后
  useEffect(() => {
    const q = Number(searchParams.get('project'));
    const v = searchParams.get('view');
    if (v === 'resources' || v === 'billing') setView(v);
    const savedP = Number(localStorage.getItem('sa:lastProject'));
    const savedC = Number(localStorage.getItem('sa:lastConv'));
    const pid = Number.isInteger(q) && q > 0 ? q : savedP > 0 ? savedP : 0;
    if (pid > 0) {
      selectProject(pid, Number.isInteger(savedC) && savedC > 0 ? savedC : undefined);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function newConversation(projectId?: number) {
    const pid = projectId ?? selectedProjectId;
    if (!pid) return;
    const res = await fetch('/api/conversations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ projectId: pid }),
    });
    if (!res.ok) return null;
    const conv = await res.json();
    setConvsByProject((c) => ({ ...c, [pid]: [conv, ...(c[pid] ?? [])] }));
    setExpandedIds((s) => new Set(s).add(pid));
    setSelectedProjectId(pid);
    selectConv(conv.id);
    localStorage.setItem('sa:lastProject', String(pid));
    localStorage.setItem('sa:lastConv', String(conv.id));
    setMessages([]);
    setMobileOpen(false);
    return conv.id;
  }

  async function deleteConv(id: number, title: string) {
    if (!(await confirmDialog({
      title: `删除会话「${title}」？`,
      description: '该会话的全部消息将被永久删除，此操作不可恢复。',
      confirmText: '删除',
    }))) return;
    await fetch(`/api/conversations/${id}`, { method: 'DELETE' });
    if (selectedProjectId == null) return;
    setConvsByProject((c) => ({
      ...c,
      [selectedProjectId]: (c[selectedProjectId] ?? []).filter((x: Conv) => x.id !== id),
    }));
    if (convId === id) {
      selectConv(null); setMessages([]);
      localStorage.removeItem('sa:lastConv');
    }
  }

  async function deleteProject(p: Project) {
    if (!(await confirmDialog({
      title: `删除项目「${p.name}」？`,
      description: '该项目下的全部会话、沙箱容器与文件将被永久删除，此操作不可恢复。',
      confirmText: '删除',
    }))) return;
    const res = await fetch(`/api/projects?id=${p.id}`, { method: 'DELETE' });
    if (res.ok) {
      setProjects((ps) => ps.filter((x) => x.id !== p.id));
      setExpandedIds((s) => { const n = new Set(s); n.delete(p.id); return n; });
      if (selectedProjectId === p.id) {
        setSelectedProjectId(null);
        selectConv(null); setMessages([]);
        localStorage.removeItem('sa:lastProject');
        localStorage.removeItem('sa:lastConv');
      }
    }
  }

  /** 新建项目（侧边栏项目区加号），成功后直接选中 */
  async function createProject() {
    const name = await promptDialog({
      title: '新建项目',
      placeholder: '项目名称，如：用户行为分析',
      confirmText: '创建',
    });
    if (!name?.trim()) return;
    const res = await fetch('/api/projects', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: name.trim() }),
    });
    if (!res.ok) return;
    const proj: Project = await res.json();
    setProjects((ps) => [proj, ...ps]);
    await selectProject(proj.id);
  }

  async function upload(file: File) {
    if (!selectedProjectId) return;
    setUploading(true);
    const fd = new FormData();
    fd.append('file', file);
    fd.append('projectId', String(selectedProjectId));
    const res = await fetch('/api/upload', { method: 'POST', body: fd });
    const data = await res.json();
    setUploading(false);
    if (res.ok) {
      pendingUploads.current.push(data.filename);
      setUploaded((f) => [...f, data.filename]);
      setFilesSignal((s) => s + 1);
    }
  }

  /** 提取消息的纯文本（用户消息操作按钮用） */
  function msgText(m: UIMessage): string {
    return m.parts.filter((p) => p.type === 'text').map((p) => (p as { text: string }).text).join('');
  }

  /** 编辑用户消息：文本回填输入框，并截断该条及之后的消息（重新发送即修改） */
  function editMessage(idx: number) {
    const text = msgText(messages[idx]);
    setMessages(messages.slice(0, idx));
    const el = inputRef.current;
    if (el) {
      el.value = text;
      el.style.height = 'auto';
      el.style.height = `${el.scrollHeight}px`;
      el.focus();
    }
  }

  async function copyMessage(idx: number) {
    try { await navigator.clipboard.writeText(msgText(messages[idx])); } catch { /* 剪贴板不可用则忽略 */ }
  }

  /** 删除用户消息：确认后执行；已入库的消息（纯数字 id）调用接口真实删除，未入库消息仅移除视图 */
  async function deleteMessage(idx: number) {
    if (!(await confirmDialog({
      title: '删除这条消息？',
      description: '删除后不可恢复。',
      confirmText: '删除',
    }))) return;
    const target = messages[idx];
    const mid = Number(target.id);
    if (Number.isInteger(mid) && mid > 0) {
      const res = await fetch(`/api/messages/${mid}`, { method: 'DELETE' });
      if (!res.ok) return; // 删除失败则保留，避免前后端状态不一致
    }
    setMessages(messages.filter((_, i) => i !== idx));
  }

  function sendWithUploads(text: string) {
    let final = text;
    if (pendingUploads.current.length > 0) {
      const files = pendingUploads.current.map((f) => `/data/${f}`).join('、');
      final = `${text}\n\n[系统提示：本次会话新上传了数据文件：${files}，如与需求相关请先自动读取分析]`;
      pendingUploads.current = [];
      setUploaded([]);
    }
    sendMessage(
      { text: final },
      { body: { conversationId: convIdRef.current } },
    );
  }

  const selectedProject = projects.find((p) => p.id === selectedProjectId) ?? null;
  const hasSelection = Boolean(selectedProjectId && convId);
  const currentModel = modelOptions.find((m) => m.id === preferredModelId)?.displayName ?? '默认模型';

  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground md:h-dvh md:flex-row md:overflow-hidden">
      {/* 移动端遮罩 */}
      {mobileOpen && (
        <div className="fixed inset-0 z-30 bg-black/40 md:hidden" onClick={() => setMobileOpen(false)} />
      )}

      {/* 侧边栏：折叠/展开，项目 → 会话两级 */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex shrink-0 flex-col border-r border-border bg-background transition-all duration-200 md:static md:z-auto md:h-dvh md:translate-x-0 ${
          collapsed ? 'w-14' : 'w-64'
        } ${mobileOpen ? 'translate-x-0' : '-translate-x-full'}`}>
        {/* 顶栏：折叠开关 */}
        <div className={`flex h-14 shrink-0 items-center border-b border-border px-2 ${collapsed ? 'justify-center' : 'justify-between'}`}>
          {!collapsed && <Link href="/projects" className="transition-opacity duration-150 hover:opacity-80"><Logo /></Link>}
          <button
            onClick={() => { setCollapsed((c) => !c); setMobileOpen(false); }}
            aria-label={collapsed ? '展开侧边栏' : '折叠侧边栏'}
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-muted transition-colors duration-150 hover:bg-card-hover hover:text-foreground">
            {collapsed
              ? <PanelLeftOpen size={17} strokeWidth={1.8} aria-hidden />
              : <PanelLeftClose size={17} strokeWidth={1.8} aria-hidden />}
          </button>
        </div>

        {/* 项目区：标题 + 加号 */}
        <div className={`flex h-10 shrink-0 items-center gap-1 px-3 pt-2 ${collapsed ? 'justify-center px-0' : 'justify-between'}`}>
          {!collapsed && <p className="mono-label">项目</p>}
          <button onClick={createProject} title="新建项目"
            className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted transition-colors duration-150 hover:bg-card-hover hover:text-foreground">
            <Plus size={16} strokeWidth={1.8} aria-hidden />
          </button>
        </div>

        <nav className={`min-h-0 flex-1 overflow-y-auto py-1 ${collapsed ? 'px-1.5' : 'px-2'}`}>
          {projectsLoading ? (
            <p className="px-3 py-2 text-xs text-muted">加载中…</p>
          ) : projects.length === 0 ? (
            !collapsed && <p className="px-3 py-2 text-xs text-muted">还没有项目，点击上方 + 创建</p>
          ) : (
            <div className="flex flex-col gap-0.5">
              {projects.map((p) => {
                const active = p.id === selectedProjectId;
                return (
                  <div key={p.id}>
                    {/* 外层用 div（button 不能嵌套 button），键盘可达性由 role+tabIndex 保证 */}
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => selectProject(p.id)}
                      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') selectProject(p.id); }}
                      title={p.name}
                      className={`group flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm transition-colors duration-150 ${
                        active ? 'bg-accent-soft font-medium text-accent' : 'text-muted hover:bg-card-hover hover:text-foreground'
                      } ${collapsed ? 'justify-center px-0' : ''}`}>
                      <FolderKanban size={16} strokeWidth={1.8} className="shrink-0" aria-hidden />
                      {!collapsed && (
                        <>
                          <span className="min-w-0 flex-1 truncate text-left">{p.name}</span>
                          <button aria-label="删除项目"
                            className="hidden shrink-0 cursor-pointer text-muted transition-colors duration-150 hover:text-danger group-hover:block"
                            onClick={(e) => { e.stopPropagation(); deleteProject(p); }}>
                            <Trash2 size={14} strokeWidth={1.8} />
                          </button>
                        </>
                      )}
                    </div>
                    {/* 两级展开：展开的项目下显示会话列表（可多个项目同时展开） */}
                    {expandedIds.has(p.id) && !collapsed && (
                      <div className="ml-4 flex flex-col gap-0.5 border-l border-border pl-2">
                        <button onClick={() => { setSelectedProjectId(p.id); newConversation(); }}
                          className="flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 text-xs text-muted transition-colors duration-150 hover:bg-card-hover hover:text-foreground">
                          <Plus size={13} strokeWidth={1.8} aria-hidden />新对话
                        </button>
                        {(convsByProject[p.id] ?? []).map((c) => (
                          <div key={c.id}
                            onClick={() => openConv(c.id, p.id)}
                            className={`group flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 text-xs transition-colors duration-150 ${
                              c.id === convId ? 'bg-card-hover font-medium text-foreground' : 'text-muted hover:bg-card-hover hover:text-foreground'
                            }`}>
                            <MessageSquare size={13} strokeWidth={1.8} className="shrink-0" aria-hidden />
                            <span className="min-w-0 flex-1 truncate">{c.title}</span>
                            <button aria-label="删除会话"
                              className="hidden shrink-0 cursor-pointer text-muted transition-colors duration-150 hover:text-danger group-hover:block"
                              onClick={(e) => { e.stopPropagation(); deleteConv(c.id, c.title); }}>
                              <Trash2 size={12} strokeWidth={1.8} />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </nav>

        {/* 站点导航：资源中心 / 账单（站内视图切换）+ 后台（独立区域） */}
        <div className={`shrink-0 border-t border-border py-2 ${collapsed ? 'px-1.5' : 'px-2'}`}>
          {!collapsed && <p className="mono-label mb-1 px-2.5">导航</p>}
          <div className="flex flex-col gap-0.5">
            {([
              { key: 'resources', label: '资源中心', icon: Database },
              { key: 'billing', label: '账单', icon: ReceiptText },
            ] as const).map((n) => (
              <button key={n.key}
                onClick={() => { setView(n.key); setMobileOpen(false); }}
                title={n.label}
                className={`flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm transition-colors duration-150 ${
                  view === n.key
                    ? 'bg-accent-soft font-medium text-accent'
                    : 'text-muted hover:bg-card-hover hover:text-foreground'
                } ${collapsed ? 'justify-center px-0' : ''}`}>
                <n.icon size={16} strokeWidth={1.8} aria-hidden />
                {!collapsed && n.label}
              </button>
            ))}
            {role === 'admin' && (
              <Link href="/admin" onClick={() => setMobileOpen(false)} title="管理后台"
                className={`flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-muted transition-colors duration-150 hover:bg-card-hover hover:text-foreground ${
                  collapsed ? 'justify-center px-0' : ''
                }`}>
                <ShieldCheck size={16} strokeWidth={1.8} aria-hidden />
                {!collapsed && '管理后台'}
              </Link>
            )}
          </div>
        </div>

        {/* 底部：用户菜单（内含主题切换） */}
        <div className="shrink-0 border-t border-border p-2">
          {collapsed ? (
            <button onClick={() => setCollapsed(false)} aria-label="展开侧边栏"
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-accent text-xs font-semibold text-white">
              {email.slice(0, 1).toUpperCase()}
            </button>
          ) : (
            <UserMenu email={email} role={role} />
          )}
        </div>
      </aside>

      {/* 主区：SPA 视图容器 —— 聊天视图常驻挂载（保留 useChat 状态），其余视图按需渲染 */}
      <main className="flex min-w-0 flex-1 flex-col md:h-dvh md:overflow-hidden">
        <div className={view === 'chat' ? 'flex min-h-0 flex-1 flex-col' : 'hidden'}>
        {/* 移动端顶栏 */}
        <div className="flex items-center gap-3 border-b border-border px-3 py-2 md:hidden">
          <button aria-label="打开侧边栏" onClick={() => setMobileOpen(true)}
            className="rounded-lg border border-border px-2 py-1 text-sm transition-colors duration-150 hover:bg-card-hover">☰</button>
          {selectedProject ? (
            <Link href="/projects" className="flex min-w-0 items-center gap-1 truncate text-sm font-medium transition-colors duration-150 hover:text-accent">
              <ChevronLeft size={16} strokeWidth={1.8} aria-hidden />
              {selectedProject.name}
            </Link>
          ) : (
            <Logo />
          )}
          <ThemeToggle className="ml-auto" />
        </div>

        {!selectedProject ? (
          <>
            {/* 桌面端顶栏（无项目时也要有主题入口） */}
            <div className="hidden items-center justify-end gap-2 border-b border-border px-4 py-2 md:flex">
              <ThemeToggle />
            </div>
            <div className="relative flex min-h-0 flex-1 flex-col md:overflow-y-auto">
              <IntroCard onCreateProject={createProject} hasProject={false} />
            </div>
          </>
        ) : !convId ? (
          <div className="relative flex min-h-0 flex-1 flex-col md:overflow-y-auto">
            <IntroCard onCreateProject={() => newConversation()} hasProject />
          </div>
        ) : (
          <>
            {/* 消息区 */}
            <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto">
              <div className="mx-auto max-w-3xl px-3 py-4 md:px-6 md:py-8">
                {messages.length === 0 && (
                  <p className="mt-24 text-center text-sm text-muted">上传数据文件或直接输入分析需求</p>
                )}
                {messages.map((m, i) => (
                  <div key={m.id} className="mb-6 min-w-0">
                    {m.role === 'user' ? (
                      <div className="group flex flex-col items-end">
                        <div className="max-w-[85%] min-w-0 rounded-lg bg-foreground px-4 py-2.5 text-left text-[15px] text-background sm:max-w-[75%]">
                          <MessageParts parts={m.parts} />
                        </div>
                        {/* 气泡下方操作条：编辑 / 复制 / 删除（悬停显示） */}
                        <div className="mt-1 flex gap-0.5 opacity-0 transition-opacity duration-150 group-hover:opacity-100">
                          <button title="编辑（文本回填输入框，重新发送即修改）" aria-label="编辑"
                            onClick={() => editMessage(i)}
                            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-muted transition-colors duration-150 hover:bg-card-hover hover:text-foreground">
                            <Pencil size={13} strokeWidth={1.8} aria-hidden />
                          </button>
                          <button title="复制" aria-label="复制"
                            onClick={() => copyMessage(i)}
                            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-muted transition-colors duration-150 hover:bg-card-hover hover:text-foreground">
                            <Copy size={13} strokeWidth={1.8} aria-hidden />
                          </button>
                          <button title="删除" aria-label="删除"
                            onClick={() => deleteMessage(i)}
                            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-muted transition-colors duration-150 hover:bg-danger/10 hover:text-danger">
                            <Trash2 size={13} strokeWidth={1.8} aria-hidden />
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="min-w-0">
                        <div className="mb-1 text-xs uppercase tracking-wide text-muted">{m.role}</div>
                        <MessageParts parts={m.parts} />
                      </div>
                    )}
                  </div>
                ))}
                {status === 'streaming' && (
                  <div className="flex items-center gap-1 py-1" aria-hidden="true">
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-muted"></span>
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-muted [animation-delay:150ms]"></span>
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-muted [animation-delay:300ms]"></span>
                  </div>
                )}
                {error && <p className="text-center text-sm text-danger">{error.message}</p>}
                <div ref={bottomRef} />
              </div>
            </div>

            {/* 输入卡片 */}
            <div className="shrink-0 p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] md:p-4">
              <form className="mx-auto max-w-3xl"
                onSubmit={async (e) => {
                  e.preventDefault();
                  const input = (e.currentTarget.elements.namedItem('text') as HTMLTextAreaElement);
                  const text = input.value.trim();
                  if (!text) return;
                  if (!convIdRef.current) {
                    const created = await newConversation();
                    if (!created) return;
                  }
                  sendWithUploads(text);
                  input.value = '';
                  input.style.height = 'auto';
                }}>
                <div className="rounded-2xl border border-border bg-card px-4 pb-2.5 pt-3.5 shadow-sm transition-colors duration-150 focus-within:border-accent/60">
                  {uploaded.length > 0 && (
                    <div className="mb-2 flex flex-wrap items-center gap-2 text-xs text-muted">
                      <span>已上传（发送下一条消息时自动告知 Agent）：</span>
                      {uploaded.map((f) => (
                        <span key={f} className="rounded-md border border-border bg-card-hover px-2 py-0.5 font-mono">{f}</span>
                      ))}
                    </div>
                  )}
                  <textarea name="text" rows={1} ref={inputRef}
                    className="block max-h-48 w-full min-w-0 resize-none bg-transparent px-0.5 text-[15px] leading-relaxed outline-none placeholder:text-muted"
                    placeholder="描述你的分析任务…（Enter 发送，Shift+Enter 换行）"
                    onKeyDown={(e) => {
                      if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
                      if (e.shiftKey) return;
                      e.preventDefault();
                      e.currentTarget.form?.requestSubmit();
                    }}
                    onInput={(e) => {
                      const el = e.currentTarget;
                      el.style.height = 'auto';
                      el.style.height = `${el.scrollHeight}px`;
                    }} />
                  <div className="mt-3 flex items-center gap-1.5">
                    <input ref={fileRef} type="file" hidden
                      onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
                    <button type="button" title="上传数据文件" disabled={uploading} onClick={() => fileRef.current?.click()}
                      className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted transition-colors duration-150 hover:bg-card-hover hover:text-foreground">
                      {uploading ? <Loader2 size={16} strokeWidth={1.8} className="animate-spin" aria-hidden /> : <Paperclip size={16} strokeWidth={1.8} aria-hidden />}
                    </button>
                    <ModelPicker
                      current={currentModel}
                      options={modelOptions}
                      onSelect={selectModel}
                      loading={modelLoading}
                    />
                    <div className="ml-auto flex items-center">
                      {status === 'streaming'
                        ? <button type="button" title="停止" onClick={stop}
                            className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-danger text-white transition-colors duration-150 hover:bg-danger/90">
                            <Square size={15} strokeWidth={2} aria-hidden />
                          </button>
                        : <button title="发送" aria-label="发送"
                            className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-accent text-white transition-colors duration-150 hover:bg-accent-hover">
                            <ArrowUp size={17} strokeWidth={2.2} aria-hidden />
                          </button>}
                    </div>
                  </div>
                </div>
                <p className="mt-2 text-center text-xs text-muted">Simple Agent 也可能会出错，请仔细核对分析结论</p>
              </form>
            </div>
          </>
        )}
        </div>

        {/* 资源中心视图 */}
        {view === 'resources' && (
          <div className="min-h-0 flex-1 overflow-y-auto">
            <ResourceCenter />
          </div>
        )}

        {/* 账单视图 */}
        {view === 'billing' && (
          <div className="min-h-0 flex-1 overflow-y-auto">
            <BillingClient />
          </div>
        )}
      </main>

      {/* 项目文件面板：聊天视图下选中项目后 ≥lg 右侧常驻（key 绑定项目，切换时强制刷新） */}
      {view === 'chat' && selectedProjectId && hasSelection && (
        <div className="hidden w-72 shrink-0 border-l border-border lg:flex">
          <ProjectFiles key={selectedProjectId} projectId={selectedProjectId} signal={filesSignal} />
        </div>
      )}
      {view === 'chat' && selectedProjectId && hasSelection && (
        <MobileFilesDrawer projectId={selectedProjectId} signal={filesSignal} />
      )}
    </div>
  );
}

/** 移动端文件抽屉：由顶栏 FolderOpen 按钮唤起 */
function MobileFilesDrawer({ projectId, signal }: { projectId: number; signal: number }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button aria-label="项目文件" onClick={() => setOpen(true)}
        className="fixed bottom-24 right-4 z-20 flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-border bg-card text-muted shadow-md transition-colors duration-150 hover:text-foreground lg:hidden">
        <FolderOpen size={18} strokeWidth={1.8} />
      </button>
      {open && (
        <div className="fixed inset-0 z-30 bg-black/40 lg:hidden" onClick={() => setOpen(false)} />
      )}
      <div className={`fixed inset-y-0 right-0 z-40 flex w-80 max-w-[85vw] border-l border-border bg-background transition-transform duration-200 lg:hidden ${open ? 'translate-x-0' : 'translate-x-full'}`}>
        <ProjectFiles projectId={projectId} signal={signal} onClose={() => setOpen(false)} />
      </div>
    </>
  );
}
