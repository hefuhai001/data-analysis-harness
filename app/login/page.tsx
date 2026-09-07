/**
 * 作用：登录页，提供标题与居中容器，表单由 AuthForm 渲染。
 * 位置：路由 /login。
 * 输入：无（表单输入由 AuthForm 处理）。
 * 输出：<AuthForm mode="login" /> 页面 JSX。
 */
import AuthForm from '@/components/AuthForm';

export default function LoginPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-4">
      <div className="mb-6 flex flex-col items-center gap-2 text-center">
        <span aria-hidden className="text-xl leading-none">▲</span>
        <h1 className="text-2xl font-semibold tracking-tight">登录</h1>
      </div>
      <AuthForm mode="login" />
    </main>
  );
}
