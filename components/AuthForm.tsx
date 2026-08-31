// 登录/注册表单组件：根据 mode 调用对应认证接口，成功后跳转首页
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
    <form onSubmit={submit} className="mx-auto mt-32 flex w-80 flex-col gap-4">
      <h1 className="text-center text-xl font-semibold">
        {mode === 'login' ? '登录' : '注册'}
      </h1>
      <input className="rounded border px-3 py-2" placeholder="邮箱" type="email"
        value={email} onChange={(e) => setEmail(e.target.value)} required />
      <input className="rounded border px-3 py-2" placeholder="密码" type="password"
        value={password} onChange={(e) => setPassword(e.target.value)} required />
      {error && <p className="text-sm text-red-500">{error}</p>}
      <button disabled={loading}
        className="rounded bg-black py-2 text-white disabled:opacity-50 dark:bg-white dark:text-black">
        {loading ? '请稍候…' : mode === 'login' ? '登录' : '注册'}
      </button>
      <Link className="text-center text-sm text-zinc-500" href={mode === 'login' ? '/register' : '/login'}>
        {mode === 'login' ? '没有账号？注册' : '已有账号？登录'}
      </Link>
    </form>
  );
}
