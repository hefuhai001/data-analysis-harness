/**
 * 作用：登录页 · 商业版分屏布局：左侧产品介绍（品牌、卖点、指标），右侧登录表单。
 * 位置：路由 /login。
 */
import AuthForm from '@/components/AuthForm';
import AuthMarketing from '@/components/AuthMarketing';

export default function LoginPage() {
  return (
    <main className="grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
      <AuthMarketing />
      <section className="flex items-center justify-center px-4 py-16 sm:px-8">
        <div className="w-full max-w-sm">
          <div className="mb-8 lg:hidden flex justify-center"><AuthMarketing.Mark /></div>
          <p className="mono-label mb-3 reveal">Sign in / 01</p>
          <h1 className="mb-6 text-2xl font-semibold tracking-tight reveal" style={{ animationDelay: '60ms' }}>
            欢迎回来
          </h1>
          <AuthForm mode="login" />
        </div>
      </section>
    </main>
  );
}
