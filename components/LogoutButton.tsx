// 退出登录按钮组件：调用 /api/auth/logout 清除会话后跳转登录页，供各页面顶部导航栏复用
'use client';

import { useRouter } from 'next/navigation';

export default function LogoutButton({ className = '' }: { className?: string }) {
  const router = useRouter();
  return (
    <button
      onClick={async () => {
        await fetch('/api/auth/logout', { method: 'POST' });
        router.push('/login');
      }}
      className={className || 'transition-colors duration-150 hover:text-danger'}
    >
      退出
    </button>
  );
}
