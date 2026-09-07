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
    <form onSubmit={submit} className="reveal flex w-full flex-col gap-4" style={{ animationDelay: '140ms' }}>
      <div>
        <label htmlFor="email" className="label">邮箱</label>
        <input id="email" className="input" placeholder="you@company.com" type="email"
          value={email} onChange={(e) => setEmail(e.target.value)} required />
      </div>
      <div>
        <label htmlFor="password" className="label">密码</label>
        <input id="password" className="input" placeholder="••••••••" type="password"
          value={password} onChange={(e) => setPassword(e.target.value)} required />
      </div>
      {error && <p className="text-sm text-danger">{error}</p>}
      <button disabled={loading}
        className="btn btn-primary mt-2 w-full py-2.5 font-medium">
        {loading ? '请稍候…' : mode === 'login' ? '登 录' : '注 册'}
      </button>
      <p className="text-center text-sm text-muted">
        {mode === 'login' ? '还没有账号？' : '已有账号？'}
        <Link className="link ml-1" href={mode === 'login' ? '/register' : '/login'}>
          {mode === 'login' ? '免费注册' : '直接登录'}
        </Link>
      </p>
      <p className="mt-2 text-center text-xs leading-relaxed text-muted">
        注册即表示同意<a className="link" href="#">服务条款</a>与<a className="link" href="#">隐私政策</a>
      </p>
    </form>
  );
}
