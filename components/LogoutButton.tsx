/**
 * 作用：退出登录按钮，清除会话 Cookie 后跳转登录页。
 * 位置：AppHeader.tsx、AdminHeader 所在的管理端布局。
 * 输入：props { className? }。
 * 输出：按钮 JSX；点击调用 POST /api/auth/logout 后 router.push('/login')。
 */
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
