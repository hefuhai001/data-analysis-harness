/**
 * 作用：用 react-markdown + GFM 渲染助手消息正文（表格/代码/图片等，Vercel 风格）。
 * 位置：MessageParts.tsx 渲染文本片段时调用。
 * 输入：props children（Markdown 字符串）。
 * 输出：渲染后的 HTML 容器 JSX。
 */
'use client';

import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

export default function Markdown({ children }: { children: string }) {
  return (
    <div className="min-w-0 break-words text-[15px] leading-relaxed">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          h1: (p) => <h1 className="mt-4 mb-2 border-b border-border pb-1 text-xl font-semibold tracking-tight" {...p} />,
          h2: (p) => <h2 className="mt-4 mb-2 text-lg font-semibold tracking-tight" {...p} />,
          h3: (p) => <h3 className="mt-3 mb-1 text-base font-semibold" {...p} />,
          p: (p) => <p className="my-2 whitespace-pre-wrap" {...p} />,
          ul: (p) => <ul className="my-2 list-disc pl-5" {...p} />,
          ol: (p) => <ol className="my-2 list-decimal pl-5" {...p} />,
          li: (p) => <li className="my-0.5" {...p} />,
          a: (p) => <a className="text-accent hover:underline" target="_blank" rel="noreferrer" {...p} />,
          blockquote: (p) => <blockquote className="my-2 border-l-2 border-border pl-3 text-muted" {...p} />,
          hr: () => <hr className="my-3 border-border" />,
          table: (p) => (
            <div className="my-2 overflow-x-auto rounded-md border border-border">
              <table className="w-full text-[13px]" {...p} />
            </div>
          ),
          thead: (p) => <thead className="bg-card-hover" {...p} />,
          th: (p) => <th className="border-b border-border px-3 py-1.5 text-left font-medium" {...p} />,
          td: (p) => <td className="border-b border-border px-3 py-1.5 align-top last:border-b-0" {...p} />,
          code: ({ className, children, ...rest }) => {
            const isBlock = /language-/.test(className ?? '');
            if (isBlock) {
              return (
                <code className="block max-h-96 overflow-auto rounded-md border border-border bg-card p-3 font-mono text-[13px]" {...rest}>
                  {children}
                </code>
              );
            }
            return (
              <code className="rounded border border-border bg-card px-1 py-0.5 font-mono text-[13px]" {...rest}>
                {children}
              </code>
            );
          },
          pre: (p) => <pre className="my-2" {...p} />,
          img: ({ src, alt }) => (
            <span className="my-2 block">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={typeof src === 'string' ? src : undefined} alt={alt ?? ''} className="max-h-96 w-full max-w-full rounded-md border border-border object-contain" loading="lazy" />
              {typeof src === 'string' && (
                <a href={src} download className="mt-1 inline-block text-xs text-accent hover:underline">
                  ⬇ 下载 {alt || '图片'}
                </a>
              )}
            </span>
          ),
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}
