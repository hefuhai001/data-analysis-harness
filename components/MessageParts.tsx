// 消息内容渲染组件（Vercel 风格）：按消息 parts 分别渲染文本片段与工具调用（含子代理任务）的折叠详情卡片
// 用 React.memo 包裹：流式更新时历史消息的 parts 引用不变，跳过重渲染，避免整棵消息树随每个 token 全量重建
'use client';

import { memo } from 'react';
import type { UIMessage } from 'ai';
import Markdown from './Markdown';

function isToolPart(part: { type: string }): part is { type: string } & Record<string, unknown> {
  return part.type.startsWith('tool-');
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
            return (
              <details key={i} className="rounded-lg border border-border bg-card text-sm transition-colors duration-150">
                <summary className="cursor-pointer px-3 py-2 text-xs text-muted">🤖 子代理：{String(input?.description ?? '运行中…')}</summary>
                <pre className="mx-3 mb-3 max-h-60 overflow-auto whitespace-pre-wrap rounded-md border border-border bg-card p-2 font-mono text-xs">{String(output ?? '执行中…')}</pre>
              </details>
            );
          }
          return (
            <details key={i} className="rounded-lg border border-border bg-card text-sm transition-colors duration-150">
              <summary className="cursor-pointer px-3 py-2 font-mono text-xs text-muted">
                ⚙️ {name}{state === 'output-available' ? '' : '（运行中）'}
              </summary>
              {input?.command != null && (
                <pre className="mx-3 whitespace-pre-wrap font-mono text-xs text-muted">$ {String(input.command)}</pre>
              )}
              <pre className="mx-3 mb-3 mt-1 max-h-60 overflow-auto whitespace-pre-wrap rounded-md border border-border bg-card p-2 font-mono text-xs">{String(output ?? '')}</pre>
            </details>
          );
        }
        return null;
      })}
    </div>
  );
}

export default memo(MessageParts);
