/**
 * 作用：登出接口，删除会话 Cookie。
 * 位置：components/LogoutButton.tsx。
 * 输入：无。
 * 输出：{ ok: true }。
 */
import { destroySession } from '@/lib/auth';

export async function POST() {
  await destroySession();
  return Response.json({ ok: true });
}
