/**
 * 作用：项目聊天主界面，管理会话列表与历史消息，基于 useChat 完成发送、流式渲染与文件上传；
 *       进入项目时自动打开最近一次会话。
 * 位置：app/(site)/projects/[id]/page.tsx。
 * 输入：props { email, role, balance, modelName, projectId, projectName }；消息 POST /api/chat。
 * 输出：会话抽屉 + 消息流 + 输入框 + 文件抽屉的完整聊天界面 JSX。
 */
'use client';

import { useChat } from '@ai-sdk/react';
import { DefaultChatTransport, type UIMessage } from 'ai';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowUp, Check, ChevronDown, ChevronLeft, FolderOpen, Loader2, Paperclip, Plus, Sparkles, Square, Trash2 } from 'lucide-react';
import { useConfirm } from '@/components/ConfirmProvider';
import MessageParts from '@/components/MessageParts';
import ProjectFiles from '@/components/ProjectFiles';

interface Conv { id: number; title: string; }
interface StoredMsg { id: number; role: string; parts: unknown; }
interface ModelOption { id: number; displayName: string; }

/** 模型选择下拉：展示当前生效模型，点击展开启用模型清单，选择后保存为用户偏好 */
function ModelPicker({ current, options, onSelect, loading }: {
  current: string;
  options: ModelOption[];
  onSelect: (id: number) => void;
  loading: boolean;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  // 点击外部收起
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

export default function ChatClient(props: {
  email: string; role: string; balance: string; modelName: string | null;
  projectId: number; projectName: string;
}) {
  const confirmDialog = useConfirm();
  const [convs, setConvs] = useState<Conv[]>([]);
  const [convId, setConvId] = useState<number | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploaded, setUploaded] = useState<string[]>([]);
  const [sidebarOpen, setSidebarOpen] = useState(false); // 移动端会话抽屉开关
  const [filesOpen, setFilesOpen] = useState(false); // <lg 下项目文件抽屉开关
  const [filesSignal, setFilesSignal] = useState(0); // 递增触发项目文件面板自动刷新
  // 用户模型偏好：清单 + 当前选择
  const [modelOptions, setModelOptions] = useState<ModelOption[]>([]);
  const [preferredModelId, setPreferredModelId] = useState<number | null>(null);
  const [modelLoading, setModelLoading] = useState(true);
  const pendingUploads = useRef<string[]>([]);
  // 会话 id 的 ref 镜像：useChat 请求体每次发请求时实时读取，保证「新建会话后立即发送」也能带上最新 id
  const convIdRef = useRef<number | null>(null);
  // 进入项目后自动选中会话只做一次（避免 StrictMode 双调用或重复刷新列表时反复覆盖用户的选择）
  const autoSelected = useRef(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  // 消息滚动容器与「贴底跟随」标记：用户向上滚动时暂停自动跟随，滚回底部附近恢复
  const scrollRef = useRef<HTMLDivElement>(null);
  const stickToBottom = useRef(true);

  function selectConv(id: number | null) {
    convIdRef.current = id;
    setConvId(id);
  }

  const {
    messages, sendMessage, status, stop, error, setMessages,
  } = useChat({
    // 会话 id 通过 sendMessage 的第二参 body 显式传入（见 sendWithUploads），避免依赖请求闭包
    transport: new DefaultChatTransport({ api: '/api/chat' }),
  });

  // 监听滚动：距底部 <80px 视为贴底（自动跟随）；用户向上滚（滚轮/触摸）立即解除跟随，
  // 避免流式输出把视口拽回去
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const onScroll = () => {
      stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
    };
    const onUserScrollUp = () => { stickToBottom.current = false; };
    el.addEventListener('scroll', onScroll, { passive: true });
    // wheel deltaY<0 = 向上滚；touchmove 向上滑同理。比"滚动位置阈值"更早、更准确地捕捉用户意图
    const onWheel = (e: WheelEvent) => { if (e.deltaY < 0) onUserScrollUp(); };
    let lastTouchY = 0;
    const onTouchStart = (e: TouchEvent) => { lastTouchY = e.touches[0].clientY; };
    const onTouchMove = (e: TouchEvent) => {
      const y = e.touches[0].clientY;
      if (y > lastTouchY) onUserScrollUp();
      lastTouchY = y;
    };
    el.addEventListener('wheel', onWheel, { passive: true });
    el.addEventListener('touchstart', onTouchStart, { passive: true });
    el.addEventListener('touchmove', onTouchMove, { passive: true });
    return () => {
      el.removeEventListener('scroll', onScroll);
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
    };
  }, []);

  // 自动滚动：仅在贴底时跟随，直接设置容器 scrollTop——
  // 不用 scrollIntoView（会连带滚动所有祖先容器）也不用 smooth（动画期间与用户滚动互相拉扯）
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || !stickToBottom.current) return;
    el.scrollTop = el.scrollHeight;
  }, [messages, status]);
  // Agent 跑完后（streaming → ready/error）自动刷新一次项目文件面板，让新产出的资源及时出现
  const prevStatus = useRef(status);
  useEffect(() => {
    if (prevStatus.current === 'streaming' && status !== 'streaming') setFilesSignal((s) => s + 1);
    prevStatus.current = status;
  }, [status]);

  /** 新建会话，返回新会话 id（失败返回 null），供「无会话时发送自动新建」复用 */
  async function newConversation(): Promise<number | null> {
    const res = await fetch('/api/conversations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ projectId: props.projectId }),
    });
    if (!res.ok) return null;
    const conv = await res.json();
    setConvs((c) => [conv, ...c]);
    selectConv(conv.id);
    setMessages([]);
    setSidebarOpen(false);
    return conv.id;
  }

  async function openConv(id: number) {
    selectConv(id);
    const res = await fetch(`/api/conversations/${id}`);
    if (res.ok) {
      const data = await res.json();
      const history = (data.messages as StoredMsg[]).map<UIMessage>((m) => ({
        id: String(m.id),
        role: m.role as UIMessage['role'],
        parts: m.parts as UIMessage['parts'],
      }));
      setMessages(history);
      setSidebarOpen(false);
    }
  }

  async function loadConvs() {
    const res = await fetch(`/api/conversations?projectId=${props.projectId}`);
    if (!res.ok) return;
    const list: Conv[] = await res.json();
    setConvs(list);
    // 列表按 id 倒序，首项即最近一次会话；进入项目自动载入它，避免中间区域是一片空白。
    // 仅在没有会话被选中时才兜底，用户已手动切换（或已新建）时不覆盖其选择
    if (!autoSelected.current && convIdRef.current === null && list.length > 0) {
      autoSelected.current = true;
      await openConv(list[0].id);
    }
  }

  // eslint-disable-next-line react-hooks/set-state-in-effect -- setState 实际发生在 await 之后
  useEffect(() => { loadConvs(); }, []);

  // 加载启用模型清单与当前偏好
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

  /** 切换偏好模型：保存到服务端，乐观更新本地选中态 */
  async function selectModel(id: number) {
    const prev = preferredModelId;
    setPreferredModelId(id);
    const res = await fetch('/api/user/model', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ modelId: id }),
    });
    if (!res.ok) setPreferredModelId(prev); // 保存失败回滚
  }

  async function deleteConv(id: number, title: string) {
    if (!(await confirmDialog({
      title: `删除会话「${title}」？`,
      description: '该会话的全部消息将被永久删除，此操作不可恢复。',
      confirmText: '删除',
    }))) return;
    await fetch(`/api/conversations/${id}`, { method: 'DELETE' });
    setConvs((c) => c.filter((x) => x.id !== id));
    if (convId === id) { selectConv(null); setMessages([]); }
  }

  async function upload(file: File) {
    setUploading(true);
    const fd = new FormData();
    fd.append('file', file);
    fd.append('projectId', String(props.projectId));
    const res = await fetch('/api/upload', { method: 'POST', body: fd });
    const data = await res.json();
    setUploading(false);
    // 上传后不立即发消息：记录待提及的文件，下次发送需求时自动附带，让 Agent 主动读取
    if (res.ok) {
      pendingUploads.current.push(data.filename);
      setUploaded((f) => [...f, data.filename]);
      // 刷新项目文件面板并自动打开（让用户立刻看到刚上传的文件）
      setFilesSignal((s) => s + 1);
      setFilesOpen(true);
    }
  }

  /** 发送消息：若存在刚上传、尚未提及的文件，自动在消息末尾附上数据说明 */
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

  return (
    <div className="flex h-dvh bg-background text-foreground">
      {/* 移动端抽屉遮罩 */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-30 bg-black/40 md:hidden" onClick={() => setSidebarOpen(false)} />
      )}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col gap-3 border-r border-border bg-background p-3 transition-transform duration-200 md:static md:z-auto md:translate-x-0 ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="flex items-center justify-between px-1">
          <Link href="/projects" className="flex min-w-0 items-center gap-1 truncate text-sm font-medium transition-colors duration-150 hover:text-accent">
            <ChevronLeft size={16} strokeWidth={1.8} aria-hidden />
            {props.projectName}
          </Link>
        </div>
        <button onClick={newConversation}
          className="flex items-center justify-center gap-1.5 rounded-lg bg-accent py-2 text-sm text-white transition-colors duration-150 hover:bg-accent-hover">
          <Plus size={15} strokeWidth={2} aria-hidden />
          新对话
        </button>
        <div className="flex flex-1 flex-col gap-0.5 overflow-y-auto">
          {convs.map((c) => (
            <div key={c.id}
              className={`group flex cursor-pointer items-center justify-between rounded-md px-3 py-2 text-sm transition-colors duration-150 hover:bg-card-hover ${c.id === convId ? 'bg-card-hover font-medium' : ''}`}
              onClick={() => openConv(c.id)}>
              <span className="truncate">{c.title}</span>
              <button aria-label="删除会话"
                className="shrink-0 text-muted transition-colors duration-150 hover:text-danger md:hidden md:group-hover:block"
                onClick={(e) => { e.stopPropagation(); deleteConv(c.id, c.title); }}>
                <Trash2 size={14} strokeWidth={1.8} />
              </button>
            </div>
          ))}
        </div>
      </aside>

      <main className="flex min-w-0 flex-1 flex-col">
        {/* 移动端顶栏：汉堡开会话抽屉 + 项目名 + 当前模型 + 项目文件入口（<lg 显示） */}
        <div className="flex items-center gap-3 border-b border-border px-3 py-2 lg:hidden">
          <Link href="/projects" className="flex min-w-0 items-center gap-1 truncate text-sm font-medium transition-colors duration-150 hover:text-accent">
            <ChevronLeft size={16} strokeWidth={1.8} aria-hidden />
            {props.projectName}
          </Link>
          <button aria-label="打开会话列表" onClick={() => setSidebarOpen(true)}
            className="rounded-md border border-border px-2 py-1 text-sm transition-colors duration-150 hover:bg-card-hover md:hidden">☰</button>
          <span className="ml-auto hidden truncate text-xs text-muted sm:inline">{props.modelName ?? '未配置模型'}</span>
          <button aria-label="项目文件" onClick={() => setFilesOpen(true)}
            className="rounded-md border border-border p-1.5 text-muted transition-colors duration-150 hover:bg-card-hover hover:text-foreground">
            <FolderOpen size={16} strokeWidth={1.8} />
          </button>
        </div>
        <div ref={scrollRef} className="flex-1 overflow-y-auto">
          <div className="mx-auto max-w-3xl px-3 py-4 md:px-6 md:py-8">
            {messages.length === 0 && (
              <p className="mt-24 text-center text-sm text-muted">上传数据文件或直接输入分析需求</p>
            )}
            {messages.map((m) => (
              <div key={m.id} className="mb-6 min-w-0">
                {m.role === 'user' ? (
                  <div className="flex justify-end">
                    <div className="max-w-[85%] min-w-0 rounded-lg bg-foreground px-4 py-2.5 text-left text-[15px] text-background sm:max-w-[75%]">
                      <MessageParts parts={m.parts} />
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
        <div className="p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] md:p-4">
          <form className="mx-auto max-w-3xl"
            onSubmit={async (e) => {
              e.preventDefault();
              const input = (e.currentTarget.elements.namedItem('text') as HTMLInputElement);
              const text = input.value.trim();
              if (!text) return;
              // 尚未选择会话时自动新建一个，再发送当前消息
              if (!convIdRef.current) {
                const created = await newConversation();
                if (!created) return; // 新建失败（如未登录），保留输入内容
              }
              sendWithUploads(text);
              input.value = '';
              input.style.height = 'auto';
            }}>
            {/* 输入卡片：圆角大卡 + 无边框输入 + 底部工具行 */}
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
                placeholder="描述你的分析任务，将自动创建新对话…（Enter 发送，Shift+Enter 换行）"
                onKeyDown={(e) => {
                  // 中文输入法选词期间的回车不发送
                  if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
                  // Shift+Enter 换行（浏览器默认行为），Enter 发送
                  if (e.shiftKey) return;
                  e.preventDefault();
                  e.currentTarget.form?.requestSubmit();
                }}
                onInput={(e) => {
                  // 自适应高度：先复位再取 scrollHeight，最大 6 行左右（max-h-48 截断滚动）
                  const el = e.currentTarget;
                  el.style.height = 'auto';
                  el.style.height = `${el.scrollHeight}px`;
                }} />
              <div className="mt-3 flex items-center gap-1.5">
                {/* 左侧工具：附件 + 模型信息 */}
                <input ref={fileRef} type="file" hidden
                  onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
                <button type="button" title="上传数据文件" disabled={uploading} onClick={() => fileRef.current?.click()}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-muted transition-colors duration-150 hover:bg-card-hover hover:text-foreground">
                  {uploading ? <Loader2 size={16} strokeWidth={1.8} className="animate-spin" aria-hidden /> : <Paperclip size={16} strokeWidth={1.8} aria-hidden />}
                </button>
                <ModelPicker
                  current={modelOptions.find((m) => m.id === preferredModelId)?.displayName
                    ?? props.modelName ?? '未配置模型'}
                  options={modelOptions}
                  onSelect={selectModel}
                  loading={modelLoading}
                />

                {/* 右侧：圆形发送/停止按钮 */}
                <div className="ml-auto flex items-center">
                  {status === 'streaming'
                    ? <button type="button" title="停止" onClick={stop}
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-danger text-white transition-colors duration-150 hover:bg-danger/90">
                        <Square size={15} strokeWidth={2} aria-hidden />
                      </button>
                    : <button title="发送" aria-label="发送"
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent text-white transition-colors duration-150 hover:bg-accent-hover">
                        <ArrowUp size={17} strokeWidth={2.2} aria-hidden />
                      </button>}
                </div>
              </div>
            </div>
            <p className="mt-2 text-center text-xs text-muted">Simple Agent 也可能会出错，请仔细核对分析结论</p>
          </form>
        </div>
      </main>

      {/* 项目文件面板：≥lg 右侧常驻 */}
      <div className="hidden w-72 shrink-0 border-l border-border lg:flex">
        <ProjectFiles projectId={props.projectId} signal={filesSignal} />
      </div>
      {/* 项目文件面板：<lg 覆盖式抽屉 */}
      {filesOpen && (
        <div className="fixed inset-0 z-30 bg-black/40 lg:hidden" onClick={() => setFilesOpen(false)} />
      )}
      <div
        className={`fixed inset-y-0 right-0 z-40 flex w-80 max-w-[85vw] border-l border-border bg-background transition-transform duration-200 lg:hidden ${filesOpen ? 'translate-x-0' : 'translate-x-full'}`}>
        <ProjectFiles projectId={props.projectId} signal={filesSignal} onClose={() => setFilesOpen(false)} />
      </div>
    </div>
  );
}
