/**
 * 作用：登录页 · 居中卡片布局：氛围底纹 + 居中品牌卡片（产品简介与登录表单一体）。
 * 位置：路由 /login。
 */
import AuthForm from '@/components/AuthForm';
import AuthCard from '@/components/AuthCard';

export default function LoginPage() {
  return (
    <main className="relative flex min-h-dvh items-center justify-center overflow-hidden px-4 py-10">
      <div aria-hidden className="grid-bg absolute inset-0" />
      <div aria-hidden className="glow-bg absolute inset-0" />
      <AuthCard
        title="登录"
        subtitle="使用邮箱继续，进入你的分析工作台"
      >
        <AuthForm mode="login" />
      </AuthCard>
    </main>
  );
}
