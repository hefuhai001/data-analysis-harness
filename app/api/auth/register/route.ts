// 注册接口：校验邮箱与密码格式，创建新用户并自动登录
import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { users } from '@/lib/db/schema';
import { createSession, hashPassword } from '@/lib/auth';

export async function POST(req: Request) {
  const { email, password } = await req.json();
  if (
    typeof email !== 'string' ||
    !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) ||
    typeof password !== 'string' ||
    password.length < 6
  ) {
    return Response.json({ error: '邮箱格式错误或密码少于6位' }, { status: 400 });
  }
  const [exists] = await db.select().from(users).where(eq(users.email, email)).limit(1);
  if (exists) return Response.json({ error: '邮箱已注册' }, { status: 409 });
  const [user] = await db
    .insert(users)
    .values({
      email,
      passwordHash: await hashPassword(password),
      balance: '0',
      role: 'user',
    })
    .$returningId();
  await createSession(user.id);
  return Response.json({ ok: true });
}
