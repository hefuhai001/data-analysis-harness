// 注册页：居中窄容器 + 页面标题，表单卡片由通用 AuthForm 组件渲染
import AuthForm from '@/components/AuthForm';

export default function RegisterPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-4">
      <div className="mb-6 flex flex-col items-center gap-2 text-center">
        <span aria-hidden className="text-xl leading-none">▲</span>
        <h1 className="text-2xl font-semibold tracking-tight">注册</h1>
      </div>
      <AuthForm mode="register" />
    </main>
  );
}
