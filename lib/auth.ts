// 用户认证模块：密码哈希（bcrypt）与 JWT 会话（Cookie 签发/校验/注销、获取当前用户）
import { SignJWT, jwtVerify } from 'jose';
import { cookies } from 'next/headers';
import bcrypt from 'bcryptjs';
import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { users } from '@/lib/db/schema';

const secret = new TextEncoder().encode(
  process.env.AUTH_SECRET ??
    (process.env.NODE_ENV === 'production'
      ? undefined
      : 'dev-secret-do-not-use-in-prod') ??
    (() => {
      throw new Error('AUTH_SECRET 未配置');
    })(),
);
const COOKIE = 'session';

export async function hashPassword(pw: string) {
  return bcrypt.hash(pw, 10);
}

export async function verifyPassword(pw: string, hash: string) {
  return bcrypt.compare(pw, hash);
}

export async function createSession(userId: number) {
  const token = await new SignJWT({ uid: userId })
    .setProtectedHeader({ alg: 'HS256' })
    .setExpirationTime('7d')
    .sign(secret);
  const store = await cookies();
  store.set(COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 24 * 7,
  });
}

export async function destroySession() {
  (await cookies()).delete(COOKIE);
}

export type SessionUser = typeof users.$inferSelect;

export async function getUser(): Promise<SessionUser | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret);
    const uid = payload.uid as number;
    const [user] = await db.select().from(users).where(eq(users.id, uid)).limit(1);
    return user && !user.disabled ? user : null;
  } catch {
    return null;
  }
}

export function unauthorized() {
  return Response.json({ error: '未登录' }, { status: 401 });
}

export function forbidden() {
  return Response.json({ error: '需要管理员权限' }, { status: 403 });
}
