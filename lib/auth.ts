/**
 * 作用：bcrypt 密码哈希 + JWT 会话签发/校验/注销，并提供 401/403 响应。
 * 位置：app/api/auth/*、lib/admin.ts、需登录校验的 app/api/** 路由。
 * 输入：明文密码/哈希、userId、Cookie 中的 session token。
 * 输出：hashPassword→哈希串；verifyPassword→boolean；getUser→SessionUser|null；unauthorized/forbidden→Response。
 */
import { SignJWT, jwtVerify } from 'jose';
import { cookies, headers } from 'next/headers';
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

/**
 * 是否给会话 Cookie 加 Secure 标志（Secure Cookie 仅能经 HTTPS 传输）。
 * 按实际请求协议判断：经 HTTPS（直连或反代 X-Forwarded-Proto=https）才加，
 * 避免生产 HTTP 部署时浏览器直接丢弃 Cookie 导致登录后刷新掉线。
 * 可用 AUTH_COOKIE_SECURE=1/0 强制覆盖。
 */
async function shouldUseSecureCookie(): Promise<boolean> {
  const override = process.env.AUTH_COOKIE_SECURE;
  if (override === '1') return true;
  if (override === '0') return false;
  const h = await headers();
  const proto = h.get('x-forwarded-proto') ?? '';
  return proto.split(',')[0].trim() === 'https';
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
    secure: await shouldUseSecureCookie(),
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
