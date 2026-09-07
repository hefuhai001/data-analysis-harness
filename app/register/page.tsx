/**
 * 作用：注册页 · 居中卡片布局：氛围底纹 + 居中品牌卡片（产品简介与注册表单一体）。
 * 位置：路由 /register。
 */
import AuthForm from '@/components/AuthForm';
import AuthCard from '@/components/AuthCard';

export default function RegisterPage() {
  return (
    <main className="relative flex min-h-dvh items-center justify-center overflow-hidden px-4 py-10">
      <div aria-hidden className="grid-bg absolute inset-0" />
      <div aria-hidden className="glow-bg absolute inset-0" />
      <AuthCard
        title="创建账户"
        subtitle="注册即可开始，前 1 万 Token 免费体验"
      >
        <AuthForm mode="register" />
      </AuthCard>
    </main>
  );
}
