/**
 * 作用：品牌 Logo（六边形 Agent 编排图形 + 产品名），导航与登录页共用。
 * 输入：props { compact?: boolean } — compact 只显示图形不显示文字。
 */
export default function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <svg
        width="24" height="24" viewBox="0 0 40 40" fill="none" aria-hidden
        className="shrink-0 text-foreground"
        style={{ ['--logo-fg' as string]: 'var(--background)' }}
      >
        <rect width="40" height="40" rx="9" fill="currentColor" />
        <g stroke="var(--logo-fg)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M20 7.5 30 13.25v11.5L20 30.5 10 24.75V13.25z" opacity="0.5" />
          <path d="M20 14 24 16.3v4.6L20 23.2l-4-2.3v-4.6z" />
          <path d="M20 12.4V7.5M28.4 19h4.6M11.6 19H7" />
        </g>
        <circle cx="20" cy="18.6" r="2.6" fill="var(--logo-fg)" />
      </svg>
      {!compact && (
        <span className="text-sm font-semibold tracking-tight">
          Simple Agent
        </span>
      )}
    </span>
  );
}
