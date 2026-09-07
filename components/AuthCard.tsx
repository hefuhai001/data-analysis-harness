/**
 * 作用：登录/注册页居中大卡片，内部左右布局：
 *       左栏 = 品牌与产品介绍（卖点、指标），右栏 = 表单插槽。
 *       悬浮于网格氛围底纹之上，小屏时介绍栏隐藏、退化为单列表单。
 * 位置：app/login/page.tsx、app/register/page.tsx。
 * 输入：props { title, subtitle, children }。
 */
import Logo from './Logo';
import ThemeToggle from './ThemeToggle';

const FEATURES = [
  { no: '01', title: '自然语言下达任务', desc: '描述目标即可，Agent 自动拆解并派发子代理执行。' },
  { no: '02', title: '独立沙箱安全执行', desc: '每用户独享隔离容器，数据不落地、资源有上限。' },
  { no: '03', title: '透明按量计费', desc: '按 Token 实际用量结算，明细实时可查。' },
];

const STATS = [
  { value: '99.9%', label: '可用性' },
  { value: '<60s', label: '冷启动' },
  { value: 'T+0', label: '结算' },
];

export default function AuthCard({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <>
      {/* 页面级控件：主题切换 */}
      <div className="absolute right-4 top-4 z-10">
        <ThemeToggle />
      </div>

      <div className="reveal card card-elevated relative z-10 grid w-full max-w-4xl overflow-hidden md:grid-cols-[1.1fr_1fr]">
        {/* 左栏：品牌与产品介绍 */}
        <aside className="relative hidden flex-col justify-between border-r border-border p-8 md:flex">
          <div className="relative z-10">
            <Logo />
            <p className="mono-label mt-6">Data Analysis · Agent Platform</p>
            <h2 className="mt-2 text-2xl font-semibold leading-snug tracking-tight">
              让数据自己<span className="text-accent">回答问题</span>
            </h2>

            <ul className="mt-6 flex flex-col gap-3.5">
              {FEATURES.map((f) => (
                <li key={f.no} className="flex items-baseline gap-3 border-l-2 border-border pl-3 transition-colors duration-150 hover:border-accent">
                  <span className="mono-label shrink-0 w-6">{f.no}</span>
                  <div>
                    <h3 className="text-sm font-semibold">{f.title}</h3>
                    <p className="mt-0.5 text-xs leading-relaxed text-muted">{f.desc}</p>
                  </div>
                </li>
              ))}
            </ul>

            <div className="mt-6 inline-flex items-center gap-6 rounded-lg border border-border bg-card px-4 py-2.5">
              {STATS.map((s, i) => (
                <div key={s.label} className={`flex items-baseline gap-1.5 ${i > 0 ? 'border-l border-border pl-6' : ''}`}>
                  <span className="font-mono text-sm font-semibold tracking-tight">{s.value}</span>
                  <span className="text-xs text-muted">{s.label}</span>
                </div>
              ))}
            </div>
          </div>

          <p className="relative z-10 mt-6 text-xs text-muted">
            © {new Date().getFullYear()} Simple Agent · 安全 · 隔离 · 可审计
          </p>
        </aside>

        {/* 右栏：标题与表单 */}
        <section className="flex flex-col justify-center p-8">
          {/* 小屏时才显示品牌，避免与左栏重复 */}
          <div className="mb-4 flex justify-center md:hidden"><Logo /></div>
          <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
          <p className="mt-1 mb-5 text-sm text-muted">{subtitle}</p>
          {children}
        </section>
      </div>
    </>
  );
}
