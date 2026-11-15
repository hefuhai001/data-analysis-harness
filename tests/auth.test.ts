// 认证模块单元测试：密码哈希、会话 JWT 签发/校验/注销、鉴权响应与管理员校验
import { describe, it, expect, vi, beforeEach } from 'vitest';

const cookieStore = new Map<string, string>();
const headerStore = new Map<string, string>();
const dbRows: Array<Record<string, unknown>> = [];

vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (k: string) => (cookieStore.has(k) ? { name: k, value: cookieStore.get(k) } : undefined),
    set: (k: string, v: string, opts: unknown) => {
      cookieStore.set(k, v);
      (cookieStore as unknown as { lastOpts?: unknown }).lastOpts = opts;
    },
    delete: (k: string) => { cookieStore.delete(k); },
  }),
  headers: async () => ({ get: (k: string) => headerStore.get(k) ?? null }),
}));

vi.mock('@/lib/db', () => ({
  db: {
    select: () => ({
      from: () => ({
        where: () => ({ limit: async () => dbRows.slice(0, 1) }),
      }),
    }),
  },
}));

import {
  hashPassword, verifyPassword, createSession, destroySession,
  getUser, unauthorized, forbidden,
} from '@/lib/auth';
import { requireAdmin } from '@/lib/admin';

const user = {
  id: 1, email: 'a@b.c', passwordHash: 'x', balance: '0', role: 'user',
  disabled: false, preferredModelId: null, createdAt: new Date(),
};

describe('密码哈希', () => {
  it('hashPassword 生成可校验的哈希', async () => {
    const hash = await hashPassword('secret123');
    expect(hash).not.toBe('secret123');
    expect(await verifyPassword('secret123', hash)).toBe(true);
    expect(await verifyPassword('wrong', hash)).toBe(false);
  });
});

describe('会话管理', () => {
  beforeEach(() => {
    cookieStore.clear();
    headerStore.clear();
    dbRows.length = 0;
  });

  it('createSession 写入 httpOnly 会话 Cookie', async () => {
    await createSession(1);
    const opts = (cookieStore as unknown as { lastOpts?: Record<string, unknown> }).lastOpts;
    expect(cookieStore.has('session')).toBe(true);
    expect(opts).toMatchObject({ httpOnly: true, sameSite: 'lax', path: '/', secure: false });
  });

  it('X-Forwarded-Proto=https 时 Cookie 带 Secure', async () => {
    headerStore.set('x-forwarded-proto', 'https');
    await createSession(1);
    const opts = (cookieStore as unknown as { lastOpts?: Record<string, unknown> }).lastOpts;
    expect(opts?.secure).toBe(true);
  });

  it('AUTH_COOKIE_SECURE 覆盖协议判断', async () => {
    process.env.AUTH_COOKIE_SECURE = '1';
    await createSession(1);
    const opts = (cookieStore as unknown as { lastOpts?: Record<string, unknown> }).lastOpts;
    expect(opts?.secure).toBe(true);
    process.env.AUTH_COOKIE_SECURE = '0';
    await createSession(1);
    const opts2 = (cookieStore as unknown as { lastOpts?: Record<string, unknown> }).lastOpts;
    expect(opts2?.secure).toBe(false);
    delete process.env.AUTH_COOKIE_SECURE;
  });

  it('destroySession 删除会话 Cookie', async () => {
    await createSession(1);
    await destroySession();
    expect(cookieStore.has('session')).toBe(false);
  });

  it('getUser 无 Cookie 返回 null', async () => {
    expect(await getUser()).toBeNull();
  });

  it('getUser 无效 token 返回 null', async () => {
    cookieStore.set('session', 'not-a-jwt');
    expect(await getUser()).toBeNull();
  });

  it('getUser 合法 token 返回用户', async () => {
    await createSession(1);
    dbRows.push(user);
    expect(await getUser()).toMatchObject({ id: 1, email: 'a@b.c' });
  });

  it('getUser 已禁用用户返回 null', async () => {
    await createSession(1);
    dbRows.push({ ...user, disabled: true });
    expect(await getUser()).toBeNull();
  });

  it('getUser token 对应用户不存在返回 null', async () => {
    await createSession(1);
    expect(await getUser()).toBeNull();
  });
});

describe('鉴权响应', () => {
  it('unauthorized 返回 401', async () => {
    const res = unauthorized();
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: '未登录' });
  });

  it('forbidden 返回 403', async () => {
    const res = forbidden();
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: '需要管理员权限' });
  });
});

describe('requireAdmin', () => {
  beforeEach(() => {
    cookieStore.clear();
    dbRows.length = 0;
  });

  it('未登录返回 null', async () => {
    expect(await requireAdmin()).toBeNull();
  });

  it('普通用户返回 null', async () => {
    await createSession(1);
    dbRows.push(user);
    expect(await requireAdmin()).toBeNull();
  });

  it('管理员返回用户', async () => {
    await createSession(1);
    dbRows.push({ ...user, role: 'admin' });
    expect(await requireAdmin()).toMatchObject({ role: 'admin' });
  });
});
