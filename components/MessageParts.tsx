// 消息内容渲染组件：按消息 parts 分别渲染文本片段与工具调用（含子代理任务）的折叠详情
'use client';

import type { UIMessage } from 'ai';

function isToolPart(part: { type: string }): part is { type: string } & Record<string, unknown> {
  return part.type.startsWith('tool-');
}

export default function MessageParts({ parts }: { parts: UIMessage['parts'] }) {
  return (
    <div className="flex flex-col gap-2">
      {parts.map((part, i) => {
        if (part.type === 'text') return <p key={i} className="whitespace-pre-wrap">{part.text}</p>;
        if (part.type === 'step-start') return null;
        if (isToolPart(part)) {
          const name = part.type.slice(5);
          const input = (part as { input?: unknown }).input as Record<string, unknown> | undefined;
          const output = (part as { output?: unknown }).output;
          const state = (part as { state?: string }).state;
          if (name === 'task') {
            return (
              <details key={i} className="rounded-lg border border-blue-300 bg-blue-50 p-2 text-xs dark:border-blue-800 dark:bg-blue-950">
                <summary className="cursor-pointer font-medium">🤖 子代理：{String(input?.description ?? '运行中…')}</summary>
                <pre className="mt-2 max-h-60 overflow-auto whitespace-pre-wrap">{String(output ?? '执行中…')}</pre>
              </details>
            );
          }
          return (
            <details key={i} className="rounded-lg border border-zinc-300 bg-zinc-50 p-2 text-xs dark:border-zinc-700 dark:bg-zinc-900">
              <summary className="cursor-pointer font-mono">
                ⚙️ {name}{state === 'output-available' ? '' : '（运行中）'}
              </summary>
              {input?.command != null && (
                <pre className="mt-1 whitespace-pre-wrap text-zinc-500">$ {String(input.command)}</pre>
              )}
              <pre className="mt-1 max-h-60 overflow-auto whitespace-pre-wrap">{String(output ?? '')}</pre>
            </details>
          );
        }
        return null;
      })}
    </div>
  );
}
