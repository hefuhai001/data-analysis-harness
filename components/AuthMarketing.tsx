/**
 * 作用：登录/注册页左侧商业介绍区：品牌标识、价值主张、产品卖点、可信指标。
 * 位置：app/login/page.tsx、app/register/page.tsx；导出 Mark 供小屏使用。
 */
import Link from 'next/link';
import Logo from './Logo';
import ThemeToggle from './ThemeToggle';

const FEATURES = [
  {
    no: '01',
    title: '自然语言下达任务',
    desc: '直接描述分析目标，主 Agent 自动拆解步骤、派发子代理，无需编写代码。',
  },
  {
    no: '02',
    title: '独立沙箱安全执行',
    desc: '每位用户独享隔离容器，代码在沙箱内运行，数据不落地、资源有上限。',
  },
  {
    no: '03',
    title: '透明按量计费',
    desc: '按 Token 实际用量结算，余额明细实时可查，支持在线充值。',
  },
];

const STATS = [
  { value: '99.9%', label: '服务可用性' },
  { value: '<60s', label: '沙箱冷启动' },
  { value: 'T+0', label: '用量结算' },
];

export default function AuthMarketing() {
  return (
    <aside className="relative hidden overflow-hidden border-r border-border lg:flex lg:flex-col">
      {/* 氛围底纹：网格 + 顶部光晕 */}
      <div aria-hidden className="grid-bg absolute inset-0" />
      <div aria-hidden className="glow-bg absolute inset-0" />

      {/* 顶栏：品牌 + 主题切换 */}
      <header className="relative z-10 flex items-center justify-between px-10 py-6">
        <Link href="/login"><Logo /></Link>
        <ThemeToggle />
      </header>

      <div className="relative z-10 flex flex-1 flex-col justify-center px-10 pb-16">
        <p className="mono-label reveal">Data Analysis · Agent Platform</p>
        <h2 className="display-title mt-5 max-w-xl reveal" style={{ animationDelay: '80ms' }}>
          让数据自己
          <br />
          <span className="text-accent">回答问题</span>
        </h2>
        <p className="mt-6 max-w-md text-base leading-relaxed text-muted reveal" style={{ animationDelay: '160ms' }}>
          Simple Agent 是面向团队的云端数据分析智能体平台。
          一句话描述目标，智能体在安全沙箱中规划、执行、验证，交付可复核的结论。
        </p>

        <ul className="mt-12 flex max-w-md flex-col divide-y divide-border border-y border-border">
          {FEATURES.map((f, i) => (
            <li key={f.no} className="flex gap-5 py-5 reveal" style={{ animationDelay: `${240 + i * 90}ms` }}>
              <span className="mono-label mt-1 shrink-0">{f.no}</span>
              <div>
                <h3 className="text-sm font-semibold">{f.title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-muted">{f.desc}</p>
              </div>
            </li>
          ))}
        </ul>

        <dl className="mt-12 flex gap-12 reveal" style={{ animationDelay: '540ms' }}>
          {STATS.map((s) => (
            <div key={s.label}>
              <dt className="mono-label mb-1">{s.label}</dt>
              <dd className="font-mono text-xl font-semibold tracking-tight">{s.value}</dd>
            </div>
          ))}
        </dl>
      </div>

      <footer className="relative z-10 px-10 pb-8 text-xs text-muted">
        © {new Date().getFullYear()} Simple Agent · 安全 · 隔离 · 可审计
      </footer>
    </aside>
  );
}

/** 品牌图形单体：小屏时显示在表单上方 */
function Mark() {
  return <Logo />;
}
AuthMarketing.Mark = Mark;
