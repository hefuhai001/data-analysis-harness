import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { users } from '@/lib/db/schema';
import { createSession, verifyPassword } from '@/lib/auth';

const attempts = new Map<string, { n: number; ts: number }>();

export async function POST(req: Request) {
  const ip = req.headers.get('x-forwarded-for') ?? 'local';
  const rec = attempts.get(ip);
  if (rec && Date.now() - rec.ts < 10 * 60_000 && rec.n >= 20) {
    return Response.json({ error: '尝试过于频繁，请稍后再试' }, { status: 429 });
  }
  const { email, password } = await req.json();
  const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
  if (
    !user ||
    typeof password !== 'string' ||
    !(await verifyPassword(password, user.passwordHash))
  ) {
    attempts.set(ip, { n: (rec?.n ?? 0) + 1, ts: Date.now() });
    return Response.json({ error: '邮箱或密码错误' }, { status: 401 });
  }
  if (user.disabled) return Response.json({ error: '账号已禁用' }, { status: 403 });
  attempts.delete(ip);
  await createSession(user.id);
  return Response.json({ ok: true, role: user.role });
}
