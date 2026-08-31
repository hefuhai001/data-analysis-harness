// 登出接口：销毁当前会话
import { destroySession } from '@/lib/auth';

export async function POST() {
  await destroySession();
  return Response.json({ ok: true });
}
