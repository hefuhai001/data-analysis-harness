/**
 * 作用：登录接口，校验邮箱密码（IP 维度限流防爆破），成功后签发会话 Cookie。
 * 位置：components/AuthForm.tsx（mode=login）、app/login/page.tsx。
 * 输入：POST JSON { email, password }。
 * 输出：{ ok: true, role }；账号禁用 403，凭据错误 401，过频 429，参数错误 400。
 */
import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { users } from '@/lib/db/schema';
import { createSession, verifyPassword } from '@/lib/auth';

const WINDOW = 10 * 60_000;
const attempts = new Map<string, { n: number; ts: number }>();

function hitLimit(key: string): boolean {
  const now = Date.now();
  // 惰性清理过期条目
  if (attempts.size > 1000) {
    for (const [k, v] of attempts) if (now - v.ts > WINDOW) attempts.delete(k);
  }
  const rec = attempts.get(key);
  if (!rec || now - rec.ts > WINDOW) return false;
  return rec.n >= 20;
}

function recordFailure(key: string) {
  const now = Date.now();
  const rec = attempts.get(key);
  if (!rec || now - rec.ts > WINDOW) {
    attempts.set(key, { n: 1, ts: now });
  } else {
    rec.n++;
  }
}

export async function POST(req: Request) {
  const ip = req.headers.get('x-forwarded-for') ?? 'local';
  if (hitLimit(ip)) {
    return Response.json({ error: '尝试过于频繁，请稍后再试' }, { status: 429 });
  }
  const body = await req.json().catch(() => null);
  const { email, password } = body ?? {};
  if (typeof email !== 'string' || typeof password !== 'string') {
    return Response.json({ error: '参数错误' }, { status: 400 });
  }
  const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
  if (!user || !(await verifyPassword(password, user.passwordHash))) {
    recordFailure(ip);
    return Response.json({ error: '邮箱或密码错误' }, { status: 401 });
  }
  if (user.disabled) return Response.json({ error: '账号已禁用' }, { status: 403 });
  attempts.delete(ip);
  await createSession(user.id);
  return Response.json({ ok: true, role: user.role });
}
