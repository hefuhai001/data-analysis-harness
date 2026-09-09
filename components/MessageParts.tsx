/**
 * 作用：按 parts 渲染消息内容：文本走 Markdown，工具调用（含子代理任务）渲染为可折叠卡片。
 * 位置：ChatClient.tsx 渲染每条消息时调用。
 * 输入：消息 parts 数组（UIMessage['parts']）。
 * 输出：文本 + 工具调用卡片的 JSX（memo 包裹，避免流式时全量重渲染）。
 */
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

interface PlanItem { id?: string; title: string; status: string; note?: string; }

// 计划步骤状态 → 图标与样式
const PLAN_STATUS: Record<string, { icon: string; cls: string }> = {
  completed: { icon: '✓', cls: 'text-success' },
  in_progress: { icon: '●', cls: 'text-warning animate-pulse' },
  failed: { icon: '✕', cls: 'text-danger' },
  pending: { icon: '○', cls: 'text-muted' },
};

// 计划卡片：标题行显示进度，展开可看全部步骤状态与备注
function PlanCard({ items }: { items: PlanItem[] }) {
  const completed = items.filter((i) => i.status === 'completed').length;
  const failed = items.filter((i) => i.status === 'failed').length;
  const inProgress = items.findIndex((i) => i.status === 'in_progress');
  const allDone = completed + failed === items.length;
  return (
    <details open={!allDone} className="rounded-lg border border-border bg-card text-sm">
      <summary className="flex cursor-pointer flex-wrap items-center gap-2 px-3 py-2 text-xs">
        <span className="font-medium text-foreground">📋 任务计划</span>
        <span className={`rounded-full border px-2 py-0.5 ${
          allDone
            ? failed > 0
              ? 'border-danger/40 bg-danger/10 text-danger'
              : 'border-success/40 bg-success/10 text-success'
            : 'border-warning/40 bg-warning/10 text-warning'
        }`}>
          {allDone && failed === 0 ? '✓ 全部完成' : `${completed}/${items.length}`}
        </span>
        {!allDone && inProgress >= 0 && (
          <span className="truncate text-muted">{items[inProgress].title}</span>
        )}
      </summary>
      <ol className="mx-3 mb-3 flex flex-col gap-1.5 border-t border-border pt-2.5">
        {items.map((item, idx) => {
          const s = PLAN_STATUS[item.status] ?? PLAN_STATUS.pending;
          return (
            <li key={item.id ?? idx} className="flex items-start gap-2 text-xs">
              <span className={`mt-0.5 shrink-0 font-mono ${s.cls}`}>{s.icon}</span>
              <div className="min-w-0">
                <span className={item.status === 'completed' ? 'text-muted line-through' : item.status === 'in_progress' ? 'font-medium' : ''}>
                  {item.title}
                </span>
                {item.note && <p className="mt-0.5 text-[11px] leading-relaxed text-muted">{item.note}</p>}
              </div>
            </li>
          );
        })}
      </ol>
    </details>
  );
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
  // 计划只渲染最新状态：定位最后一个计划类工具 part（其 output 携带全量快照）
  const isPlanPart = (t: string) => t === 'tool-create_plan' || t === 'tool-update_plan';
  let lastPlanIdx = -1;
  parts.forEach((p, i) => { if (isPlanPart(p.type)) lastPlanIdx = i; });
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
          if (name === 'create_plan' || name === 'update_plan') {
            // 历史快照隐藏，仅展示最新计划（来自最近一次工具输出的全量快照）
            if (i !== lastPlanIdx || state !== 'output-available') return null;
            const raw = (output as { plan?: unknown } | undefined)?.plan;
            const items = Array.isArray(raw)
              ? (raw as PlanItem[]).filter((it) => it && typeof it.title === 'string')
              : [];
            if (items.length === 0) return null;
            return <PlanCard key={i} items={items} />;
          }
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
