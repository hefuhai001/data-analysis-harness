/**
 * 作用：登录/注册表单卡片，按 mode 调用对应认证接口，成功后跳转首页。
 * 位置：app/login/page.tsx、app/register/page.tsx。
 * 输入：props { mode: 'login' | 'register' }；用户填写的邮箱与密码。
 * 输出：表单 JSX；提交后调用 POST /api/auth/{mode}，成功 router.push('/projects')。
 */
'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';

export default function AuthForm({ mode }: { mode: 'login' | 'register' }) {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true); setError('');
    const res = await fetch(`/api/auth/${mode}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const data = await res.json();
    setLoading(false);
    if (!res.ok) { setError(data.error ?? '失败'); return; }
    router.push('/');
    router.refresh();
  }

  return (
    <form onSubmit={submit}
      className="flex w-full max-w-sm flex-col gap-4 rounded-lg border border-border bg-card p-8 shadow-sm">
      <input
        className="rounded-md border border-border bg-input-bg px-3 py-2 text-sm transition-colors focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/40"
        placeholder="邮箱" type="email"
        value={email} onChange={(e) => setEmail(e.target.value)} required />
      <input
        className="rounded-md border border-border bg-input-bg px-3 py-2 text-sm transition-colors focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/40"
        placeholder="密码" type="password"
        value={password} onChange={(e) => setPassword(e.target.value)} required />
      {error && <p className="text-sm text-danger">{error}</p>}
      <button disabled={loading}
        className="rounded-md bg-foreground py-2 text-sm font-medium text-background transition-colors duration-150 hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50">
        {loading ? '请稍候…' : mode === 'login' ? '登录' : '注册'}
      </button>
      <Link className="text-center text-sm text-accent hover:underline"
        href={mode === 'login' ? '/register' : '/login'}>
        {mode === 'login' ? '没有账号？注册' : '已有账号？登录'}
      </Link>
    </form>
  );
}
