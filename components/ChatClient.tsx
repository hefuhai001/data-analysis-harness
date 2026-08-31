// 聊天主界面客户端组件：管理会话列表与历史消息，基于 useChat 完成对话发送、流式渲染与文件上传
'use client';

import { useChat } from '@ai-sdk/react';
import { DefaultChatTransport, type UIMessage } from 'ai';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import MessageParts from '@/components/MessageParts';

interface Conv { id: number; title: string; }
interface StoredMsg { id: number; role: string; parts: unknown; }

export default function ChatClient(props: {
  email: string; role: string; balance: string; modelName: string | null;
}) {
  const router = useRouter();
  const [convs, setConvs] = useState<Conv[]>([]);
  const [convId, setConvId] = useState<number | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const {
    messages, sendMessage, status, stop, error, setMessages,
  } = useChat({
    transport: new DefaultChatTransport({
      api: '/api/chat',
      body: () => ({ conversationId: convId }),
    }),
  });

  async function loadConvs() {
    const res = await fetch('/api/conversations');
    if (res.ok) setConvs(await res.json());
  }

  // eslint-disable-next-line react-hooks/set-state-in-effect -- setState 实际发生在 await 之后
  useEffect(() => { loadConvs(); }, []);
  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages]);

  async function newConversation() {
    const res = await fetch('/api/conversations', { method: 'POST' });
    const conv = await res.json();
    setConvs((c) => [conv, ...c]);
    setConvId(conv.id);
    setMessages([]);
  }

  async function openConv(id: number) {
    setConvId(id);
    const res = await fetch(`/api/conversations/${id}`);
    if (res.ok) {
      const data = await res.json();
      const history = (data.messages as StoredMsg[]).map<UIMessage>((m) => ({
        id: String(m.id),
        role: m.role as UIMessage['role'],
        parts: m.parts as UIMessage['parts'],
      }));
      setMessages(history);
    }
  }

  async function deleteConv(id: number) {
    await fetch(`/api/conversations/${id}`, { method: 'DELETE' });
    setConvs((c) => c.filter((x) => x.id !== id));
    if (convId === id) { setConvId(null); setMessages([]); }
  }

  async function upload(file: File) {
    setUploading(true);
    const fd = new FormData();
    fd.append('file', file);
    const res = await fetch('/api/upload', { method: 'POST', body: fd });
    const data = await res.json();
    setUploading(false);
    if (res.ok) sendMessage({ text: `我上传了数据文件 /data/${data.filename}，请基于它开始分析。` });
  }

  return (
    <div className="flex h-screen">
      <aside className="flex w-60 flex-col border-r p-3 gap-2 dark:border-zinc-800">
        <button onClick={newConversation}
          className="rounded bg-black py-2 text-sm text-white dark:bg-white dark:text-black">＋ 新对话</button>
        <div className="flex-1 overflow-y-auto">
          {convs.map((c) => (
            <div key={c.id}
              className={`group flex items-center justify-between rounded px-2 py-1.5 text-sm cursor-pointer hover:bg-zinc-100 dark:hover:bg-zinc-900 ${c.id === convId ? 'bg-zinc-100 dark:bg-zinc-900' : ''}`}
              onClick={() => openConv(c.id)}>
              <span className="truncate">{c.title}</span>
              <button className="hidden text-xs text-red-500 group-hover:block"
                onClick={(e) => { e.stopPropagation(); deleteConv(c.id); }}>删</button>
            </div>
          ))}
        </div>
        <div className="border-t pt-2 text-xs text-zinc-500 dark:border-zinc-800">
          <p className="truncate">{props.email}</p>
          <p>余额 ¥{props.balance}</p>
          <p>模型：{props.modelName ?? '未配置'}</p>
          <div className="mt-1 flex gap-2">
            <Link href="/billing" className="hover:underline">账单</Link>
            {props.role === 'admin' && <Link href="/admin" className="hover:underline">后台</Link>}
            <button onClick={async () => { await fetch('/api/auth/logout', { method: 'POST' }); router.push('/login'); }}
              className="hover:underline">退出</button>
          </div>
        </div>
      </aside>

      <main className="flex flex-1 flex-col">
        <div className="flex-1 overflow-y-auto p-6">
          {messages.length === 0 && (
            <p className="mt-24 text-center text-zinc-400">上传数据文件或直接输入分析需求</p>
          )}
          {messages.map((m) => (
            <div key={m.id} className={`mb-4 ${m.role === 'user' ? 'text-right' : ''}`}>
              <div className={`inline-block max-w-[85%] rounded-2xl px-4 py-2 text-left text-sm ${m.role === 'user' ? 'bg-black text-white dark:bg-white dark:text-black' : 'bg-zinc-100 dark:bg-zinc-900'}`}>
                <MessageParts parts={m.parts} />
              </div>
            </div>
          ))}
          {error && <p className="text-center text-sm text-red-500">{error.message}</p>}
          <div ref={bottomRef} />
        </div>
        <div className="border-t p-4 dark:border-zinc-800">
          <form className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              const input = (e.currentTarget.elements.namedItem('text') as HTMLInputElement);
              if (!input.value.trim() || !convId) { if (!convId) alert('请先新建对话'); return; }
              sendMessage({ text: input.value });
              input.value = '';
            }}>
            <input name="text" className="flex-1 rounded border px-3 py-2 dark:border-zinc-700"
              placeholder={convId ? '输入分析需求…' : '先点击「新对话」'} autoFocus />
            <input ref={fileRef} type="file" hidden
              onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
            <button type="button" disabled={uploading} onClick={() => fileRef.current?.click()}
              className="rounded border px-3 dark:border-zinc-700">{uploading ? '…' : '上传'}</button>
            {status === 'streaming'
              ? <button type="button" onClick={stop} className="rounded bg-red-500 px-4 text-white">停止</button>
              : <button className="rounded bg-black px-4 text-white dark:bg-white dark:text-black">发送</button>}
          </form>
        </div>
      </main>
    </div>
  );
}
