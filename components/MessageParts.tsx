// 消息内容渲染组件（Vercel 风格）：按消息 parts 分别渲染文本片段与工具调用（含子代理任务）的折叠详情卡片
// 子代理卡片展示任务描述、状态与耗时（运行中每秒实时计时，完成后显示总耗时，兼容旧消息的字符串输出）
// 用 React.memo 包裹：流式更新时历史消息的 parts 引用不变，跳过重渲染，避免整棵消息树随每个 token 全量重建
'use client';

import { memo, useEffect, useState } from 'react';
import type { UIMessage } from 'ai';
import Markdown from './Markdown';

function isToolPart(part: { type: string }): part is { type: string } & Record<string, unknown> {
  return part.type.startsWith('tool-');
}

function formatDuration(ms: number): string {
  if (ms >= 60_000) return `${Math.floor(ms / 60_000)}m${Math.round((ms % 60_000) / 1000)}s`;
  return `${(ms / 1000).toFixed(1)}s`;
}

// 运行中的实时计时器：挂载后每秒 +1
function LiveElapsed() {
  const [sec, setSec] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setSec((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, []);
  return <span>已运行 {sec}s</span>;
}

interface TaskCardProps {
  description: string;
  output: unknown;
  state?: string;
}

// 子代理任务卡片：状态点（运行中/完成/失败）+ 耗时徽标 + 结果详情
function TaskCard({ description, output, state }: TaskCardProps) {
  const failed = state === 'output-error';
  const done = state === 'output-available';
  const structured = typeof output === 'object' && output !== null && 'result' in (output as Record<string, unknown>)
    ? (output as { result: string; durationMs?: number })
    : null;
  const detail = failed ? String(output) : structured?.result ?? (output != null ? String(output) : '执行中…');
  return (
    <details className="rounded-lg border border-border bg-card text-sm transition-colors duration-150">
      <summary className="flex cursor-pointer flex-wrap items-center gap-2 px-3 py-2 text-xs">
        <span className="font-medium text-foreground">🤖 子代理：{description || '运行中…'}</span>
        {done && (
          <span className="inline-flex items-center gap-1 rounded-full border border-success/40 bg-success/10 px-2 py-0.5 text-success">
            ✓{structured?.durationMs != null && ` 耗时 ${formatDuration(structured.durationMs)}`}
          </span>
        )}
        {!done && !failed && (
          <span className="inline-flex items-center gap-1 rounded-full border border-warning/40 bg-warning/10 px-2 py-0.5 text-warning">
            <span className="inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-warning" />
            <LiveElapsed />
          </span>
        )}
        {failed && (
          <span className="inline-flex items-center rounded-full border border-danger/40 bg-danger/10 px-2 py-0.5 text-danger">✕ 失败</span>
        )}
      </summary>
      <pre className="mx-3 mb-3 max-h-60 overflow-auto whitespace-pre-wrap rounded-md border border-border bg-card p-2 font-mono text-xs">{detail}</pre>
    </details>
  );
}

function MessageParts({ parts }: { parts: UIMessage['parts'] }) {
  return (
    <div className="flex flex-col gap-2">
      {parts.map((part, i) => {
        if (part.type === 'text') return <Markdown key={i}>{part.text}</Markdown>;
        if (part.type === 'step-start') return null;
        if (isToolPart(part)) {
          const name = part.type.slice(5);
          const input = (part as { input?: unknown }).input as Record<string, unknown> | undefined;
          const output = (part as { output?: unknown }).output;
          const state = (part as { state?: string }).state;
          if (name === 'task') {
            return <TaskCard key={i} description={String(input?.description ?? '')} output={output} state={state} />;
          }
          // 通用工具卡片：结构化输出时在标题行展示耗时
          const structuredOut = typeof output === 'object' && output !== null && 'result' in (output as Record<string, unknown>)
            ? (output as { result: string; durationMs?: number })
            : null;
          return (
            <details key={i} className="rounded-lg border border-border bg-card text-sm transition-colors duration-150">
              <summary className="flex cursor-pointer flex-wrap items-center gap-2 px-3 py-2 font-mono text-xs text-muted">
                <span>⚙️ {name}{state === 'output-available' ? '' : '（运行中）'}</span>
                {structuredOut?.durationMs != null && (
                  <span className="rounded-full border border-border px-2 py-0.5 font-sans">耗时 {formatDuration(structuredOut.durationMs)}</span>
                )}
              </summary>
              {input?.command != null && (
                <pre className="mx-3 whitespace-pre-wrap font-mono text-xs text-muted">$ {String(input.command)}</pre>
              )}
              <pre className="mx-3 mb-3 mt-1 max-h-60 overflow-auto whitespace-pre-wrap rounded-md border border-border bg-card p-2 font-mono text-xs">{structuredOut?.result ?? String(output ?? '')}</pre>
            </details>
          );
        }
        return null;
      })}
    </div>
  );
}

export default memo(MessageParts);
