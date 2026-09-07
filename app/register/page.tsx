/**
 * 作用：注册页 · 商业版分屏布局：左侧产品介绍，右侧注册表单。
 * 位置：路由 /register。
 */
import AuthForm from '@/components/AuthForm';
import AuthMarketing from '@/components/AuthMarketing';

export default function RegisterPage() {
  return (
    <main className="grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
      <AuthMarketing />
      <section className="flex items-center justify-center px-4 py-16 sm:px-8">
        <div className="w-full max-w-sm">
          <div className="mb-8 lg:hidden flex justify-center"><AuthMarketing.Mark /></div>
          <p className="mono-label mb-3 reveal">Sign up / 02</p>
          <h1 className="mb-6 text-2xl font-semibold tracking-tight reveal" style={{ animationDelay: '60ms' }}>
            创建账户
          </h1>
          <AuthForm mode="register" />
        </div>
      </section>
    </main>
  );
}
