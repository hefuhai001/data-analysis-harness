# 数据分析 Agent 平台 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在现有 Next.js 16.3.3 空项目上实现：聊天 Agent（主代理派发子代理）+ Docker 沙箱执行命令 + 后台模型管理 + token 计费 + 易支付充值。

**Architecture:** 单 Next.js App Router 应用（Node runtime）。AI SDK v5 跑 `streamText` 多步工具循环，`task` 工具内部再跑一轮 `generateText` 实现子代理。dockerode 管理每用户一个的 alpine 沙箱容器。Drizzle + MySQL 存储用户/对话/账单。计费在每步 `onStepFinish` 中原子扣减余额并写用量记录。易支付 MD5 签名对接充值回调。

**Tech Stack:** Next.js 16.3.3（注意 `cookies()` 等异步 API、无 middleware 用 `proxy`）、React 19、Tailwind 4、ai@5 + @ai-sdk/react + @ai-sdk/openai-compatible、zod、drizzle-orm + mysql2、jose、bcryptjs、dockerode、vitest、pnpm。

**参考 Spec:** `docs/superpowers/specs/2026-08-31-agent-platform-design.md`

**环境前提：** 本机 MySQL 可用（root 账号）、Docker Desktop 已启动、Node 20.9+。

---

## Next.js 16 注意事项（所有任务通用）

1. `cookies()`、`headers()`、动态 `params` 一律 `await`
2. 不创建 `middleware.ts`（已废弃，改叫 `proxy.ts`，本项目不需要）
3. `next.config.ts` 加 `serverExternalPackages: ['dockerode', 'mysql2']`
4. Route Handler 放 `app/**/route.ts`，默认不缓存，无需额外配置

## 文件结构总览

```
docker/Dockerfile                    # 沙箱镜像（alpine + python/pandas + 国内源）
.env.example / .env.local            # DATABASE_URL、AUTH_SECRET、ADMIN_EMAIL/PASSWORD
drizzle.config.ts
vitest.config.ts
instrumentation.ts                   # 启动时空闲容器回收 + admin seed
next.config.ts                       # 修改：serverExternalPackages
lib/db/schema.ts                     # 7 张表
lib/db/index.ts                      # drizzle 客户端单例
lib/settings.ts                      # settings 读写 + 默认值
lib/auth.ts                          # JWT session、getUser、注册登录
lib/billing.ts                       # 费用计算、原子扣减、用量记录
lib/epay.ts                          # 易支付签名/跳转/验签
lib/sandbox.ts                       # dockerode 容器管理、命令队列、空闲回收
lib/tools.ts                         # task / run_command / tavily_search 工具
lib/agent.ts                         # 模型 provider 构建、主/子代理运行
app/api/auth/{register,login,logout,me}/route.ts
app/api/chat/route.ts                # SSE 聊天
app/api/conversations/route.ts + [id]/route.ts
app/api/upload/route.ts
app/api/billing/{usage,orders}/route.ts
app/api/pay/{notify,status}/route.ts
app/api/admin/{models,settings,users,orders}/route.ts
app/page.tsx                         # 聊天页（重写）
app/login/page.tsx app/register/page.tsx
app/billing/page.tsx
app/admin/{page,models,settings,users,orders}/...
components/{AuthForm,ChatClient,Sidebar,MessageParts,BillingClient,RechargeButton,AdminModels,AdminSettings,AdminUsers}.tsx
tests/*.test.ts                      # vitest 单测
```

---

### Task 1: 依赖安装与基础配置

**Files:**
- Modify: `package.json`
- Create: `.env.example`, `.env.local`, `drizzle.config.ts`, `vitest.config.ts`
- Modify: `next.config.ts`

- [ ] **Step 1: 安装依赖**

```bash
pnpm add ai @ai-sdk/react @ai-sdk/openai-compatible zod drizzle-orm mysql2 bcryptjs jose dockerode
pnpm add -D vitest drizzle-kit @types/dockerode @types/bcryptjs tsx
```

- [ ] **Step 2: 创建 `.env.example` 并复制为 `.env.local`**

```bash
# .env.local — 按本机实际修改
DATABASE_URL=mysql://root:root@XH2001!@localhost:3306/simple_agent
AUTH_SECRET=please-generate-a-long-random-string
ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD=admin123
DATA_DIR=./data
```

先在 MySQL 里建库：`CREATE DATABASE simple_agent DEFAULT CHARACTER SET utf8mb4;`
（密码含 `!`，URL 中如解析异常用 `%21` 转义）

- [ ] **Step 3: `drizzle.config.ts`**

```ts
import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  schema: './lib/db/schema.ts',
  out: './drizzle',
  dialect: 'mysql',
  dbCredentials: { url: process.env.DATABASE_URL! },
});
```

- [ ] **Step 4: `vitest.config.ts`**

```ts
import { defineConfig } from 'vitest/config';
import path from 'node:path';

export default defineConfig({
  test: { environment: 'node' },
  resolve: { alias: { '@': path.resolve(__dirname) } },
});
```

并在 `package.json` scripts 加 `"test": "vitest run"`。

- [ ] **Step 5: 修改 `next.config.ts`**

```ts
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["dockerode", "mysql2"],
};

export default nextConfig;
```

- [ ] **Step 6: 验证 `pnpm vitest run` 能空跑通过，提交**

```bash
git add -A && git commit -m "chore: install deps and add base configs"
```

---

### Task 2: 沙箱镜像 Dockerfile

**Files:**
- Create: `docker/Dockerfile`, `docker/build.sh`

- [ ] **Step 1: `docker/Dockerfile`**

```dockerfile
FROM alpine:3.20
RUN sed -i 's/dl-cdn.alpinelinux.org/mirrors.aliyun.com/g' /etc/apk/repositories \
  && apk add --no-cache python3 py3-pip bash curl coreutils \
  && pip3 install --break-system-packages -i https://pypi.tuna.tsinghua.edu.cn/simple \
     pandas numpy pyarrow openpyxl \
  && rm -rf /var/cache/apk/*
WORKDIR /data
CMD ["sh"]
```

- [ ] **Step 2: `docker/build.sh`（可执行）**

```bash
#!/usr/bin/env bash
set -e
cd "$(dirname "$0")"
docker build -t agent-sandbox:latest .
```

- [ ] **Step 3: 构建镜像**

```bash
bash docker/build.sh
docker run --rm agent-sandbox:latest python3 -c "import pandas; print(pandas.__version__)"
```

Expected: 打印 pandas 版本号。

- [ ] **Step 4: 提交**

```bash
git add docker && git commit -m "feat: sandbox image with python/pandas and CN mirrors"
```

---

### Task 3: DB Schema 与客户端

**Files:**
- Create: `lib/db/schema.ts`, `lib/db/index.ts`

- [ ] **Step 1: `lib/db/schema.ts`**

```ts
import {
  mysqlTable, bigint, varchar, text, decimal, boolean, int, timestamp, json, index,
} from 'drizzle-orm/mysql-core';

export const users = mysqlTable('users', {
  id: bigint('id', { mode: 'number' }).primaryKey().autoincrement(),
  email: varchar('email', { length: 255 }).notNull().unique(),
  passwordHash: varchar('password_hash', { length: 255 }).notNull(),
  balance: decimal('balance', { precision: 12, scale: 4 }).notNull().default('0'),
  role: varchar('role', { length: 16 }).notNull().default('user'),
  disabled: boolean('disabled').notNull().default(false),
  createdAt: timestamp('created_at').notNull().defaultNow(),
});

export const models = mysqlTable('models', {
  id: bigint('id', { mode: 'number' }).primaryKey().autoincrement(),
  name: varchar('name', { length: 128 }).notNull(),
  displayName: varchar('display_name', { length: 128 }).notNull(),
  baseUrl: varchar('base_url', { length: 512 }).notNull(),
  apiKey: varchar('api_key', { length: 512 }).notNull(),
  inputPrice: decimal('input_price', { precision: 12, scale: 4 }).notNull().default('0'),
  outputPrice: decimal('output_price', { precision: 12, scale: 4 }).notNull().default('0'),
  enabled: boolean('enabled').notNull().default(true),
  createdAt: timestamp('created_at').notNull().defaultNow(),
});

export const settings = mysqlTable('settings', {
  key: varchar('key', { length: 64 }).primaryKey(),
  value: text('value').notNull(),
});

export const conversations = mysqlTable('conversations', {
  id: bigint('id', { mode: 'number' }).primaryKey().autoincrement(),
  userId: bigint('user_id', { mode: 'number' }).notNull(),
  title: varchar('title', { length: 255 }).notNull().default('新对话'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
}, (t) => [index('idx_conv_user').on(t.userId)]);

export const messages = mysqlTable('messages', {
  id: bigint('id', { mode: 'number' }).primaryKey().autoincrement(),
  conversationId: bigint('conversation_id', { mode: 'number' }).notNull(),
  role: varchar('role', { length: 16 }).notNull(),
  parts: json('parts').notNull(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
}, (t) => [index('idx_msg_conv').on(t.conversationId)]);

export const usageRecords = mysqlTable('usage_records', {
  id: bigint('id', { mode: 'number' }).primaryKey().autoincrement(),
  userId: bigint('user_id', { mode: 'number' }).notNull(),
  conversationId: bigint('conversation_id', { mode: 'number' }),
  modelId: bigint('model_id', { mode: 'number' }),
  inputTokens: int('input_tokens').notNull().default(0),
  outputTokens: int('output_tokens').notNull().default(0),
  cost: decimal('cost', { precision: 12, scale: 6 }).notNull().default('0'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
}, (t) => [index('idx_usage_user').on(t.userId)]);

export const orders = mysqlTable('orders', {
  id: bigint('id', { mode: 'number' }).primaryKey().autoincrement(),
  userId: bigint('user_id', { mode: 'number' }).notNull(),
  outTradeNo: varchar('out_trade_no', { length: 64 }).notNull().unique(),
  amount: decimal('amount', { precision: 10, scale: 2 }).notNull(),
  status: varchar('status', { length: 16 }).notNull().default('pending'),
  channel: varchar('channel', { length: 16 }).notNull().default('epay'),
  paidAt: timestamp('paid_at'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
}, (t) => [index('idx_order_user').on(t.userId)]);
```

- [ ] **Step 2: `lib/db/index.ts`**

```ts
import { drizzle } from 'drizzle-orm/mysql2';
import mysql from 'mysql2/promise';
import * as schema from './schema';

const globalForDb = globalThis as unknown as { __pool?: mysql.Pool };
export const pool =
  globalForDb.__pool ?? (globalForDb.__pool = mysql.createPool(process.env.DATABASE_URL!));
export const db = drizzle(pool, { schema, mode: 'default' });
```

- [ ] **Step 3: 推送表结构并验证**

```bash
pnpm drizzle-kit push
```

Expected: 在 MySQL `simple_agent` 库中创建 7 张表，无报错。

- [ ] **Step 4: 提交**

```bash
git add lib/db drizzle.config.ts && git commit -m "feat: database schema and drizzle client"
```

---

### Task 4: Settings 读写

**Files:**
- Create: `lib/settings.ts`
- Test: `tests/settings.test.ts`

- [ ] **Step 1: 写失败测试 `tests/settings.test.ts`**

```ts
import { describe, it, expect, vi, beforeEach } from 'vitest';

const store = new Map<string, string>();
vi.mock('@/lib/db', () => ({
  db: {
    select: () => ({
      from: () => ({
        where: async () => ({ id: 'k', value: store.get('k') ?? null }),
      }),
    }),
  },
}));

import { getSetting, DEFAULTS } from '@/lib/settings';

describe('settings', () => {
  beforeEach(() => store.clear());
  it('returns default when missing', async () => {
    expect(await getSetting('containerIdleStopMinutes')).toBe(DEFAULTS.containerIdleStopMinutes);
  });
  it('returns stored value as number when numeric', async () => {
    store.set('containerIdleStopMinutes', '30');
    expect(await getSetting('containerIdleStopMinutes')).toBe(30);
  });
});
```

- [ ] **Step 2: 运行确认失败**

Run: `pnpm vitest run tests/settings.test.ts`
Expected: FAIL（模块不存在）

- [ ] **Step 3: 实现 `lib/settings.ts`**

```ts
import { db } from '@/lib/db';
import { settings } from '@/lib/db/schema';

export const DEFAULTS: Record<string, string> = {
  defaultModelId: '',
  tavilyApiKey: '',
  epayGateway: '',
  epayPid: '',
  epayKey: '',
  containerIdleStopMinutes: '10',
  commandTimeoutSeconds: '60',
  uploadLimitMb: '50',
  maxSubagentsPerMessage: '10',
};

export async function getSettingRaw(key: string): Promise<string | null> {
  const rows = await db.select().from(settings);
  return rows.find((r) => r.key === key)?.value ?? null;
}

export async function getSetting(key: string): Promise<string | number> {
  const raw = (await getSettingRaw(key)) ?? DEFAULTS[key] ?? '';
  const n = Number(raw);
  return raw !== '' && !Number.isNaN(n) ? n : raw;
}

export async function setSetting(key: string, value: string) {
  const existing = await getSettingRaw(key);
  if (existing === null && !rowsHasKey(key)) {
    await db.insert(settings).values({ key, value }).onDuplicateKeyUpdate({ set: { value } });
  } else {
    await db.insert(settings).values({ key, value }).onDuplicateKeyUpdate({ set: { value } });
  }
}

function rowsHasKey(_key: string) { return false; }

export async function getAllSettings(): Promise<Record<string, string>> {
  const rows = await db.select().from(settings);
  const out = { ...DEFAULTS };
  for (const r of rows) out[r.key] = r.value;
  return out;
}
```

注意：`setSetting` 简化为直接 upsert（删掉多余的 if 分支与 `rowsHasKey`，实现时只保留一行 upsert）。

- [ ] **Step 4: 运行测试通过**

Run: `pnpm vitest run tests/settings.test.ts`
Expected: PASS

- [ ] **Step 5: 提交**

```bash
git add lib/settings.ts tests/settings.test.ts && git commit -m "feat: settings store with defaults"
```

---

### Task 5: 认证（注册/登录/session）

**Files:**
- Create: `lib/auth.ts`
- Create: `app/api/auth/register/route.ts`, `app/api/auth/login/route.ts`, `app/api/auth/logout/route.ts`, `app/api/auth/me/route.ts`

- [ ] **Step 1: 实现 `lib/auth.ts`**

```ts
import { SignJWT, jwtVerify } from 'jose';
import { cookies } from 'next/headers';
import bcrypt from 'bcryptjs';
import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { users } from '@/lib/db/schema';

const secret = new TextEncoder().encode(
  process.env.AUTH_SECRET ?? 'dev-secret-do-not-use-in-prod',
);
const COOKIE = 'session';

export async function hashPassword(pw: string) { return bcrypt.hash(pw, 10); }
export async function verifyPassword(pw: string, hash: string) { return bcrypt.compare(pw, hash); }

export async function createSession(userId: number) {
  const token = await new SignJWT({ uid: userId })
    .setProtectedHeader({ alg: 'HS256' })
    .setExpirationTime('7d')
    .sign(secret);
  const store = await cookies();
  store.set(COOKIE, token, {
    httpOnly: true, sameSite: 'lax', path: '/', maxAge: 60 * 60 * 24 * 7,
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
```

- [ ] **Step 2: `app/api/auth/register/route.ts`**

```ts
import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { users } from '@/lib/db/schema';
import { createSession, hashPassword } from '@/lib/auth';

export async function POST(req: Request) {
  const { email, password } = await req.json();
  if (typeof email !== 'string' || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || typeof password !== 'string' || password.length < 6) {
    return Response.json({ error: '邮箱格式错误或密码少于6位' }, { status: 400 });
  }
  const [exists] = await db.select().from(users).where(eq(users.email, email)).limit(1);
  if (exists) return Response.json({ error: '邮箱已注册' }, { status: 409 });
  const [user] = await db.insert(users).values({
    email, passwordHash: await hashPassword(password), balance: '0', role: 'user',
  }).$returningId();
  await createSession(user.id);
  return Response.json({ ok: true });
}
```

- [ ] **Step 3: `app/api/auth/login/route.ts`**

```ts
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
  if (!user || !(await verifyPassword(password, user.passwordHash))) {
    attempts.set(ip, { n: (rec?.n ?? 0) + 1, ts: Date.now() });
    return Response.json({ error: '邮箱或密码错误' }, { status: 401 });
  }
  if (user.disabled) return Response.json({ error: '账号已禁用' }, { status: 403 });
  attempts.delete(ip);
  await createSession(user.id);
  return Response.json({ ok: true, role: user.role });
}
```

- [ ] **Step 4: logout 与 me**

`app/api/auth/logout/route.ts`:

```ts
import { destroySession } from '@/lib/auth';
export async function POST() { await destroySession(); return Response.json({ ok: true }); }
```

`app/api/auth/me/route.ts`:

```ts
import { getUser, unauthorized } from '@/lib/auth';
export async function GET() {
  const user = await getUser();
  if (!user) return unauthorized();
  return Response.json({ id: user.id, email: user.email, role: user.role, balance: user.balance });
}
```

- [ ] **Step 5: 手动验证**

启动 `pnpm dev`，用 curl 注册/登录/访问 me，确认 cookie 写入与 401 行为。

- [ ] **Step 6: 提交**

```bash
git add lib/auth.ts app/api/auth && git commit -m "feat: auth with bcrypt + JWT cookie session"
```

---

### Task 6: 计费核心

**Files:**
- Create: `lib/billing.ts`
- Test: `tests/billing.test.ts`

- [ ] **Step 1: 写失败测试 `tests/billing.test.ts`**

```ts
import { describe, it, expect } from 'vitest';
import { calcCost, InsufficientBalanceError } from '@/lib/billing';

describe('calcCost', () => {
  it('computes cost from tokens and per-million prices', () => {
    // 输入 1M token × 2元 + 输出 0.5M × 8元 = 6 元
    expect(calcCost(1_000_000, 500_000, '2', '8')).toBe('6.000000');
  });
  it('handles zero tokens', () => {
    expect(calcCost(0, 0, '2', '8')).toBe('0.000000');
  });
  it('throws InsufficientBalanceError sentinel exists', () => {
    expect(new InsufficientBalanceError()).toBeInstanceOf(Error);
  });
});
```

- [ ] **Step 2: 运行确认失败**

Run: `pnpm vitest run tests/billing.test.ts`
Expected: FAIL

- [ ] **Step 3: 实现 `lib/billing.ts`**

```ts
import { and, eq, gte, sql } from 'drizzle-orm';
import { db } from '@/lib/db';
import { usageRecords, users } from '@/lib/db/schema';

export class InsufficientBalanceError extends Error {
  constructor() { super('余额不足，请充值'); }
}

/** 返回固定 6 位小数字符串，避免浮点误差 */
export function calcCost(
  inputTokens: number, outputTokens: number,
  inputPrice: string, outputPrice: string,
): string {
  const cost = (inputTokens / 1e6) * Number(inputPrice) + (outputTokens / 1e6) * Number(outputPrice);
  return cost.toFixed(6);
}

/** 原子扣减；余额不足返回 false */
export async function deductBalance(userId: number, amount: string): Promise<boolean> {
  const res = await db.update(users)
    .set({ balance: sql`${users.balance} - ${amount}` })
    .where(and(eq(users.id, userId), gte(users.balance, amount)));
  return (res as unknown as [{ affectedRows: number }])[0].affectedRows > 0;
}

export async function addBalance(userId: number, amount: string) {
  await db.update(users)
    .set({ balance: sql`${users.balance} + ${amount}` })
    .where(eq(users.id, userId));
}

export async function settleUsage(input: {
  userId: number; conversationId: number | null; modelId: number | null;
  inputTokens: number; outputTokens: number; inputPrice: string; outputPrice: string;
}) {
  const cost = calcCost(input.inputTokens, input.outputTokens, input.inputPrice, input.outputPrice);
  const ok = await deductBalance(input.userId, cost);
  if (!ok) throw new InsufficientBalanceError();
  await db.insert(usageRecords).values({
    userId: input.userId, conversationId: input.conversationId, modelId: input.modelId,
    inputTokens: input.inputTokens, outputTokens: input.outputTokens, cost,
  });
}
```

- [ ] **Step 4: 运行测试通过**

Run: `pnpm vitest run tests/billing.test.ts`
Expected: PASS

- [ ] **Step 5: 提交**

```bash
git add lib/billing.ts tests/billing.test.ts && git commit -m "feat: billing core with atomic balance deduction"
```

---

### Task 7: 易支付库

**Files:**
- Create: `lib/epay.ts`
- Test: `tests/epay.test.ts`

- [ ] **Step 1: 写失败测试 `tests/epay.test.ts`**

```ts
import { describe, it, expect } from 'vitest';
import { signParams, buildPayUrl, verifyNotify } from '@/lib/epay';

const cfg = { gateway: 'https://pay.example.com', pid: '1001', key: 'testkey' };

describe('epay', () => {
  it('signs sorted params and excludes sign/sign_type/empty', () => {
    const sign = signParams({ b: '2', a: '1', sign: 'x', sign_type: 'MD5', empty: '' }, 'testkey');
    // md5('a=1&b=2testkey')
    expect(sign).toBe(require('node:crypto').createHash('md5').update('a=1&b=2testkey').digest('hex'));
  });
  it('builds pay url containing submit.php and sign', () => {
    const url = buildPayUrl(cfg, {
      outTradeNo: 'NO1', name: '充值', money: '10.00',
      notifyUrl: 'https://app/api/pay/notify', returnUrl: 'https://app/billing',
    });
    expect(url).toContain('https://pay.example.com/submit.php?');
    expect(url).toContain('sign=');
    expect(url).toContain('out_trade_no=NO1');
  });
  it('verifies a valid notify and rejects tampered', () => {
    const params = { pid: '1001', out_trade_no: 'NO1', trade_no: 'T9', trade_status: 'TRADE_SUCCESS', money: '10.00' };
    const signed = { ...params, sign: signParams(params, 'testkey'), sign_type: 'MD5' };
    expect(verifyNotify(signed, 'testkey')).toBe(true);
    expect(verifyNotify({ ...signed, money: '999.00' }, 'testkey')).toBe(false);
  });
});
```

- [ ] **Step 2: 运行确认失败**

Run: `pnpm vitest run tests/epay.test.ts`
Expected: FAIL

- [ ] **Step 3: 实现 `lib/epay.ts`**

```ts
import { createHash } from 'node:crypto';

export interface EpayConfig { gateway: string; pid: string; key: string; }

export function signParams(params: Record<string, string>, key: string): string {
  const qs = Object.keys(params)
    .filter((k) => k !== 'sign' && k !== 'sign_type' && params[k] !== '' && params[k] !== undefined)
    .sort()
    .map((k) => `${k}=${params[k]}`)
    .join('&');
  return createHash('md5').update(qs + key).digest('hex');
}

export function buildPayUrl(
  cfg: EpayConfig,
  input: { outTradeNo: string; name: string; money: string; notifyUrl: string; returnUrl: string },
): string {
  const params: Record<string, string> = {
    pid: cfg.pid,
    type: 'alipay',
    out_trade_no: input.outTradeNo,
    notify_url: input.notifyUrl,
    return_url: input.returnUrl,
    name: input.name,
    money: input.money,
  };
  const sign = signParams(params, cfg.key);
  const query = new URLSearchParams({ ...params, sign, sign_type: 'MD5' });
  return `${cfg.gateway.replace(/\/$/, '')}/submit.php?${query.toString()}`;
}

/** notify 回调既可能是 GET query 也可能是 POST form，都转成 Record 再验签 */
export function verifyNotify(params: Record<string, string>, key: string): boolean {
  const sign = params.sign;
  if (!sign) return false;
  return signParams(params, key) === sign.toLowerCase();
}
```

- [ ] **Step 4: 运行测试通过**

Run: `pnpm vitest run tests/epay.test.ts`
Expected: PASS（若第 1 个用例用了 `require`，改成顶部 `import { createHash } from 'node:crypto'`）

- [ ] **Step 5: 提交**

```bash
git add lib/epay.ts tests/epay.test.ts && git commit -m "feat: epay MD5 sign / pay url / notify verify"
```

---

### Task 8: Docker 沙箱管理

**Files:**
- Create: `lib/sandbox.ts`, `instrumentation.ts`
- Test: `tests/sandbox.test.ts`

- [ ] **Step 1: 写失败测试 `tests/sandbox.test.ts`（headTail 纯函数部分）**

```ts
import { describe, it, expect } from 'vitest';
import { headTail } from '@/lib/sandbox';

describe('headTail', () => {
  it('returns short output untouched', () => {
    expect(headTail('abc')).toBe('abc');
  });
  it('truncates long output keeping head and tail', () => {
    const out = 'a'.repeat(5000) + 'MIDDLE' + 'b'.repeat(5000);
    const res = headTail(out, 4000);
    expect(res.startsWith('aaaa')).toBe(true);
    expect(res.endsWith('bbbb')).toBe(true);
    expect(res).toContain('省略');
    expect(res.length).toBeLessThan(9000);
  });
});
```

- [ ] **Step 2: 运行确认失败**

Run: `pnpm vitest run tests/sandbox.test.ts`
Expected: FAIL

- [ ] **Step 3: 实现 `lib/sandbox.ts`**

```ts
import Docker from 'dockerode';
import path from 'node:path';
import { getSetting } from '@/lib/settings';

const docker = new Docker();
const IMAGE = 'agent-sandbox:latest';
const containerName = (userId: number) => `agent-sandbox-${userId}`;

function dataDir(userId: number): string {
  return path.resolve(process.env.DATA_DIR ?? './data', String(userId));
}

export function headTail(output: string, keep = 4000): string {
  if (output.length <= keep * 2 + 100) return output;
  const omitted = output.length - keep * 2;
  return `${output.slice(0, keep)}\n...[中间省略 ${omitted} 字符]...\n${output.slice(-keep)}`;
}

const lastUsed = new Map<number, number>();
/** 每用户命令串行队列 */
const queues = new Map<number, Promise<unknown>>();
function enqueue<T>(userId: number, fn: () => Promise<T>): Promise<T> {
  const prev = queues.get(userId) ?? Promise.resolve();
  const next = prev.then(fn, fn);
  queues.set(userId, next.catch(() => {}));
  return next;
}

async function ensureContainer(userId: number) {
  const name = containerName(userId);
  const containers = await docker.listContainers({ all: true });
  let c = containers.find((x) => x.Names.includes(`/${name}`));
  if (!c) {
    await docker.createContainer({
      Image: IMAGE,
      name,
      Labels: { 'simple-agent': 'sandbox' },
      HostConfig: {
        Memory: 2 * 1024 * 1024 * 1024,
        NanoCpus: 1e9,
        Binds: [`${dataDir(userId)}:/data:rw`],
      },
      WorkingDir: '/data',
    });
    c = (await docker.listContainers({ all: true })).find((x) => x.Names.includes(`/${name}`))!;
  }
  const container = docker.getContainer(c.Id);
  const info = await container.inspect();
  if (!info.State.Running) await container.start();
  return container;
}

export interface CommandResult { output: string; exitCode: number; timedOut: boolean; }

export async function runCommand(userId: number, command: string, timeoutSeconds?: number): Promise<CommandResult> {
  return enqueue(userId, async () => {
    const timeout = (timeoutSeconds ?? Number(await getSetting('commandTimeoutSeconds'))) * 1000;
    const container = await ensureContainer(userId);
    lastUsed.set(userId, Date.now());
    const exec = await container.exec({
      Cmd: ['sh', '-c', command],
      AttachStdout: true, AttachStderr: true, WorkingDir: '/data',
    });
    const stream = await exec.start({ hijack: true, stdin: false });
    let output = '';
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; stream.destroy(); }, timeout);
    try {
      await new Promise<void>((resolve, reject) => {
        docker.modem.demuxStream(stream, {
          write(chunk: Buffer) { output += chunk.toString('utf8'); },
        }, {
          write(chunk: Buffer) { output += chunk.toString('utf8'); },
        });
        stream.on('end', resolve);
        stream.on('error', reject);
      });
    } finally {
      clearTimeout(timer);
    }
    const inspect = await exec.inspect();
    return { output: headTail(output.trimEnd()), exitCode: inspect.ExitCode ?? 0, timedOut };
  });
}

let reaperStarted = false;
export function startIdleReaper() {
  if (reaperStarted) return;
  reaperStarted = true;
  setInterval(async () => {
    const minutes = Number(await getSetting('containerIdleStopMinutes'));
    const cutoff = Date.now() - minutes * 60_000;
    for (const [userId, ts] of lastUsed) {
      if (ts < cutoff) {
        lastUsed.delete(userId);
        try { await docker.getContainer(containerName(userId)).stop(); } catch { /* 已停止 */ }
      }
    }
  }, 60_000).unref();
}
```

- [ ] **Step 4: `instrumentation.ts`（项目根目录）**

```ts
export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { startIdleReaper } = await import('./lib/sandbox');
    const { seedAdmin } = await import('./lib/db/seed');
    startIdleReaper();
    await seedAdmin();
  }
}
```

同时创建 `lib/db/seed.ts`：

```ts
import { db } from '@/lib/db';
import { users } from '@/lib/db/schema';
import { hashPassword } from '@/lib/auth';

export async function seedAdmin() {
  const { ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
  if (!ADMIN_EMAIL || !ADMIN_PASSWORD) return;
  const existing = await db.select().from(users).limit(1);
  if (existing.length > 0) return;
  await db.insert(users).values({
    email: ADMIN_EMAIL,
    passwordHash: await hashPassword(ADMIN_PASSWORD),
    role: 'admin',
    balance: '100.0000',
  });
}
```

- [ ] **Step 5: 运行测试 + Docker 集成验证**

```bash
pnpm vitest run tests/sandbox.test.ts
```
Expected: PASS

集成验证（可选但建议）：启动 `pnpm dev` 后用临时脚本或后续 Task 的 API 实测 `runCommand(1, 'echo hello && python3 -V')` 输出 `hello` 与 Python 版本。

- [ ] **Step 6: 提交**

```bash
git add lib/sandbox.ts instrumentation.ts lib/db/seed.ts tests/sandbox.test.ts && git commit -m "feat: per-user docker sandbox with serial queue and idle reaper"
```

---

### Task 9: Agent 工具与子代理

**Files:**
- Create: `lib/agent.ts`, `lib/tools.ts`

- [ ] **Step 1: 实现 `lib/agent.ts`**

```ts
import { createOpenAICompatible } from '@ai-sdk/openai-compatible';
import type { LanguageModel } from 'ai';
import type { models } from '@/lib/db/schema';

export type ModelRow = typeof models.$inferSelect;

export function buildModel(model: ModelRow): LanguageModel {
  const provider = createOpenAICompatible({
    name: model.name,
    baseURL: model.baseUrl,
    apiKey: model.apiKey,
  });
  return provider.chatModel(model.name);
}

export const MAIN_SYSTEM = `你是数据分析助手。你可以：
1. 使用 run_command 在用户的 Linux 沙箱容器（alpine，含 python3/pip/pandas/numpy/pyarrow，工作目录 /data）中执行 shell 命令完成数据分析。用户上传的数据文件在 /data 下。
2. 使用 task 工具把独立子任务派发给子代理（搜索资料、跑分析脚本等），子代理完成后会返回结果摘要。
环境若缺依赖可用 apk add / pip install 安装（已配置国内镜像源）。
分析任务请优先编写 python 脚本执行并解读结果，用中文回复。`;

export const SUB_SYSTEM = `你是被主代理派发的子代理，专注完成单一任务后汇报结果。可用工具：
- run_command：在用户沙箱容器执行命令（alpine + python/pandas，工作目录 /data）
- tavily_search：联网搜索
不要展开无关工作，完成后用简洁中文汇报结论与关键数据。`;

export async function getEnabledModel() {
  const { db } = await import('@/lib/db');
  const { models } = await import('@/lib/db/schema');
  const { getSetting } = await import('@/lib/settings');
  const rows = await db.select().from(models).where(eq(models.enabled, true));
  const defaultId = Number(await getSetting('defaultModelId'));
  return rows.find((m) => m.id === defaultId) ?? rows[0] ?? null;
}

import { eq } from 'drizzle-orm';
```

（实现时把 `import { eq } from 'drizzle-orm'` 提到文件顶部。）

- [ ] **Step 2: 实现 `lib/tools.ts`**

```ts
import { tool } from 'ai';
import { z } from 'zod';
import { generateText, stepCountIs } from 'ai';
import { runCommand } from '@/lib/sandbox';
import { getSetting, getSettingRaw } from '@/lib/settings';
import { buildModel, SUB_SYSTEM, type ModelRow } from '@/lib/agent';
import { settleUsage } from '@/lib/billing';

export interface ToolContext {
  userId: number;
  conversationId: number;
  model: ModelRow;
  insufficient: { value: boolean };
  subagentCount: { value: number };
}

async function tavilySearch(query: string): Promise<string> {
  const key = String(await getSettingRaw('tavilyApiKey') ?? '');
  if (!key) return '管理员未配置搜索 key，无法联网搜索。请尝试其他途径。';
  const res = await fetch('https://api.tavily.com/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ api_key: key, query, max_results: 5 }),
  });
  if (!res.ok) return `搜索失败（HTTP ${res.status}）`;
  const data = (await res.json()) as { results?: { title: string; url: string; content: string }[] };
  return (data.results ?? [])
    .map((r, i) => `${i + 1}. ${r.title}\n${r.url}\n${r.content.slice(0, 300)}`)
    .join('\n\n') || '无搜索结果';
}

export function subagentTools(ctx: ToolContext) {
  return {
    run_command: tool({
      description: '在用户沙箱容器内执行 sh 命令（alpine，含 python3/pandas，工作目录 /data）',
      inputSchema: z.object({
        command: z.string().describe('要执行的 shell 命令'),
        timeoutSeconds: z.number().optional().describe('超时秒数，默认取后台配置'),
      }),
      execute: async ({ command, timeoutSeconds }) => {
        const r = await runCommand(ctx.userId, command, timeoutSeconds);
        return `exit=${r.exitCode}${r.timedOut ? '（超时中断）' : ''}\n${r.output || '（无输出）'}`;
      },
    }),
    tavily_search: tool({
      description: '联网搜索资料',
      inputSchema: z.object({ query: z.string().describe('搜索关键词') }),
      execute: ({ query }) => tavilySearch(query),
    }),
  };
}

export function mainTools(ctx: ToolContext) {
  return {
    ...subagentTools(ctx),
    task: tool({
      description: '派发一个子代理执行独立子任务，返回其结果摘要',
      inputSchema: z.object({
        description: z.string().describe('给用户看的任务简述'),
        prompt: z.string().describe('给子代理的完整任务指令'),
      }),
      execute: async ({ description, prompt }) => {
        const max = Number(await getSetting('maxSubagentsPerMessage'));
        if (ctx.subagentCount.value >= max) return '子代理数量已达上限，请直接自己完成。';
        ctx.subagentCount.value++;
        const result = generateText({
          model: buildModel(ctx.model),
          system: SUB_SYSTEM,
          prompt,
          tools: subagentTools(ctx),
          stopWhen: stepCountIs(15),
          onStepFinish: async (step) => {
            if (!step.usage) return;
            await settleUsage({
              userId: ctx.userId, conversationId: ctx.conversationId, modelId: ctx.model.id,
              inputTokens: step.usage.inputTokens ?? 0, outputTokens: step.usage.outputTokens ?? 0,
              inputPrice: ctx.model.inputPrice, outputPrice: ctx.model.outputPrice,
            }).catch((e) => { if (String(e.message).includes('余额不足')) ctx.insufficient.value = true; });
          },
        });
        const res = await result;
        if (ctx.insufficient.value) throw new Error('余额不足，子代理已停止，请充值后重试');
        return `【子代理任务】${description}\n【结果】${res.text}`;
      },
    }),
  };
}
```

- [ ] **Step 3: 编译检查**

Run: `pnpm exec tsc --noEmit`
Expected: 无错误（若 `provider.chatModel` 类型不符，查看 `node_modules/@ai-sdk/openai-compatible/dist/index.d.ts` 中的实际导出并适配；新版直接 `provider(model.name)` 也可）

- [ ] **Step 4: 提交**

```bash
git add lib/agent.ts lib/tools.ts && git commit -m "feat: agent system prompts, tools, subagent dispatch"
```

---

### Task 10: 聊天 API（SSE + 计费 + 消息持久化）

**Files:**
- Create: `app/api/chat/route.ts`
- Create: `app/api/conversations/route.ts`, `app/api/conversations/[id]/route.ts`

- [ ] **Step 1: `app/api/conversations/route.ts`**

```ts
import { desc, eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { conversations } from '@/lib/db/schema';
import { getUser, unauthorized } from '@/lib/auth';

export async function GET() {
  const user = await getUser();
  if (!user) return unauthorized();
  const rows = await db.select().from(conversations)
    .where(eq(conversations.userId, user.id)).orderBy(desc(conversations.id));
  return Response.json(rows);
}

export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return unauthorized();
  const { title } = await req.json().catch(() => ({ title: undefined }));
  const [conv] = await db.insert(conversations).values({
    userId: user.id, title: title ?? '新对话',
  }).$returningId();
  const [row] = await db.select().from(conversations).where(eq(conversations.id, conv.id));
  return Response.json(row);
}
```

`app/api/conversations/[id]/route.ts`：

```ts
import { and, asc, eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { conversations, messages } from '@/lib/db/schema';
import { getUser, unauthorized } from '@/lib/auth';

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, ctx: Ctx) {
  const user = await getUser();
  if (!user) return unauthorized();
  const { id } = await ctx.params;
  const [conv] = await db.select().from(conversations)
    .where(and(eq(conversations.id, Number(id)), eq(conversations.userId, user.id)));
  if (!conv) return Response.json({ error: '不存在' }, { status: 404 });
  const msgs = await db.select().from(messages)
    .where(eq(messages.conversationId, conv.id)).orderBy(asc(messages.id));
  return Response.json({ conversation: conv, messages: msgs });
}

export async function DELETE(_req: Request, ctx: Ctx) {
  const user = await getUser();
  if (!user) return unauthorized();
  const { id } = await ctx.params;
  await db.delete(messages).where(eq(messages.conversationId, Number(id)));
  await db.delete(conversations)
    .where(and(eq(conversations.id, Number(id)), eq(conversations.userId, user.id)));
  return Response.json({ ok: true });
}
```

- [ ] **Step 2: `app/api/chat/route.ts`**

```ts
import { streamText, convertToModelMessages, stepCountIs, type UIMessage } from 'ai';
import { eq, sql } from 'drizzle-orm';
import { db } from '@/lib/db';
import { conversations, messages as messagesTable } from '@/lib/db/schema';
import { getUser, unauthorized } from '@/lib/auth';
import { getEnabledModel, MAIN_SYSTEM } from '@/lib/agent';
import { mainTools, type ToolContext } from '@/lib/tools';
import { settleUsage, addBalance } from '@/lib/billing'; // addBalance 不用可去掉
import { InsufficientBalanceError } from '@/lib/billing';

export const maxDuration = 300;

export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return unauthorized();
  const { messages, conversationId } = (await req.json()) as { messages: UIMessage[]; conversationId: number };
  if (Number(user.balance) <= 0) {
    return Response.json({ error: '余额不足，请先充值' }, { status: 402 });
  }
  const model = await getEnabledModel();
  if (!model) return Response.json({ error: '管理员尚未配置可用模型' }, { status: 503 });

  const [conv] = await db.select().from(conversations).where(eq(conversations.id, conversationId));
  if (!conv || conv.userId !== user.id) return Response.json({ error: '会话不存在' }, { status: 404 });

  const lastUser = messages[messages.length - 1];
  await db.insert(messagesTable).values({
    conversationId, role: 'user',
    parts: lastUser?.parts ?? [],
  });
  if (conv.title === '新对话' && lastUser) {
    const text = lastUser.parts.find((p) => p.type === 'text');
    if (text) await db.update(conversations)
      .set({ title: (text as { text: string }).text.slice(0, 50) })
      .where(eq(conversations.id, conversationId));
  }

  const ctx: ToolContext = {
    userId: user.id, conversationId, model,
    insufficient: { value: false }, subagentCount: { value: 0 },
  };
  const controller = new AbortController();

  try {
    const result = streamText({
      model: await import('@/lib/agent').then((m) => m.buildModel(model)),
      system: MAIN_SYSTEM,
      messages: convertToModelMessages(messages),
      tools: mainTools(ctx),
      stopWhen: stepCountIs(25),
      abortSignal: controller.signal,
      onStepFinish: async (step) => {
        if (!step.usage) return;
        try {
          await settleUsage({
            userId: user.id, conversationId, modelId: model.id,
            inputTokens: step.usage.inputTokens ?? 0,
            outputTokens: step.usage.outputTokens ?? 0,
            inputPrice: model.inputPrice, outputPrice: model.outputPrice,
          });
        } catch (e) {
          if (e instanceof InsufficientBalanceError) controller.abort();
          else throw e;
        }
      },
      onFinish: async () => {
        /* assistant 消息在 toUIMessageStreamResponse 的 onFinish 中保存 */
      },
    });

    return result.toUIMessageStreamResponse({
      onFinish: async ({ responseMessage }) => {
        if (ctx.insufficient.value && responseMessage) {
          responseMessage.parts.push({ type: 'text', text: '\n\n⚠️ 余额不足，已中断，请充值后继续。' });
        }
        await db.insert(messagesTable).values({
          conversationId, role: 'assistant', parts: responseMessage?.parts ?? [],
        });
      },
    });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : '服务错误' }, { status: 500 });
  }
}
```

- [ ] **Step 3: 编译 + 手动验证**

Run: `pnpm exec tsc --noEmit`

后台先插入一个测试模型（SQL 或 Task 13 完成后用界面）。手动验证：登录后 `curl -N -b cookie` POST /api/chat，确认 SSE 流式输出。

- [ ] **Step 4: 提交**

```bash
git add app/api/chat app/api/conversations && git commit -m "feat: chat SSE API with billing and message persistence"
```

---

### Task 11: 上传 API

**Files:**
- Create: `app/api/upload/route.ts`

- [ ] **Step 1: 实现**

```ts
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { getUser, unauthorized } from '@/lib/auth';
import { getSetting } from '@/lib/settings';

export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return unauthorized();
  const form = await req.formData();
  const file = form.get('file') as File | null;
  if (!file) return Response.json({ error: '缺少文件' }, { status: 400 });
  const limitMb = Number(await getSetting('uploadLimitMb'));
  if (file.size > limitMb * 1024 * 1024) {
    return Response.json({ error: `文件超过 ${limitMb}MB 限制` }, { status: 413 });
  }
  const dir = path.resolve(process.env.DATA_DIR ?? './data', String(user.id));
  await mkdir(dir, { recursive: true });
  const safe = file.name.replace(/[^\w.\-\u4e00-\u9fa5]/g, '_');
  const dest = path.join(dir, `${Date.now()}-${safe}`);
  await writeFile(dest, Buffer.from(await file.arrayBuffer()));
  return Response.json({ ok: true, filename: path.basename(dest) });
}
```

- [ ] **Step 2: 手动验证**

```bash
curl -b cookies.txt -F file=@test.csv http://localhost:3000/api/upload
```
Expected: `{"ok":true,"filename":"...test.csv"}`，且 `./data/<uid>/` 出现文件。

- [ ] **Step 3: 提交**

```bash
git add app/api/upload && git commit -m "feat: data file upload into sandbox volume"
```

---

### Task 12: 充值与支付回调 API

**Files:**
- Create: `app/api/billing/usage/route.ts`, `app/api/billing/orders/route.ts`
- Create: `app/api/pay/notify/route.ts`, `app/api/pay/status/route.ts`

- [ ] **Step 1: `app/api/billing/usage/route.ts`**

```ts
import { desc, eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { usageRecords } from '@/lib/db/schema';
import { getUser, unauthorized } from '@/lib/auth';

export async function GET() {
  const user = await getUser();
  if (!user) return unauthorized();
  const rows = await db.select().from(usageRecords)
    .where(eq(usageRecords.userId, user.id)).orderBy(desc(usageRecords.id)).limit(100);
  return Response.json({ balance: user.balance, records: rows });
}
```

- [ ] **Step 2: `app/api/billing/orders/route.ts`（创建充值订单，返回跳转 URL）**

```ts
import { randomUUID } from 'node:crypto';
import { desc, eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { orders } from '@/lib/db/schema';
import { getUser, unauthorized } from '@/lib/auth';
import { getAllSettings } from '@/lib/settings';
import { buildPayUrl } from '@/lib/epay';

export async function GET() {
  const user = await getUser();
  if (!user) return unauthorized();
  const rows = await db.select().from(orders)
    .where(eq(orders.userId, user.id)).orderBy(desc(orders.id)).limit(50);
  return Response.json(rows);
}

export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return unauthorized();
  const { amount } = await req.json();
  const money = Number(amount);
  if (!Number.isFinite(money) || money < 1 || money > 10000) {
    return Response.json({ error: '金额无效（1-10000）' }, { status: 400 });
  }
  const s = await getAllSettings();
  if (!s.epayGateway || !s.epayPid || !s.epayKey) {
    return Response.json({ error: '管理员未配置支付渠道' }, { status: 503 });
  }
  const outTradeNo = `SA${Date.now()}${randomUUID().slice(0, 8)}`;
  await db.insert(orders).values({
    userId: user.id, outTradeNo, amount: money.toFixed(2), status: 'pending',
  });
  const origin = new URL(req.url).origin;
  const url = buildPayUrl(
    { gateway: s.epayGateway, pid: s.epayPid, key: s.epayKey },
    {
      outTradeNo, name: '余额充值', money: money.toFixed(2),
      notifyUrl: `${origin}/api/pay/notify`, returnUrl: `${origin}/billing`,
    },
  );
  return Response.json({ outTradeNo, payUrl: url });
}
```

- [ ] **Step 3: `app/api/pay/notify/route.ts`**

```ts
import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { orders } from '@/lib/db/schema';
import { getAllSettings } from '@/lib/settings';
import { verifyNotify } from '@/lib/epay';
import { addBalance } from '@/lib/billing';

export async function POST(req: Request) {
  const contentType = req.headers.get('content-type') ?? '';
  let params: Record<string, string>;
  if (contentType.includes('application/json')) {
    params = await req.json();
  } else {
    params = Object.fromEntries(new URL(req.url).searchParams);
    const form = await req.formData().catch(() => null);
    if (form) for (const [k, v] of form.entries()) params[k] = String(v);
  }
  const s = await getAllSettings();
  if (!verifyNotify(params, s.epayKey)) return new Response('fail', { status: 400 });
  if (params.trade_status !== 'TRADE_SUCCESS') return new Response('success');

  const [order] = await db.select().from(orders).where(eq(orders.outTradeNo, params.out_trade_no));
  if (!order) return new Response('fail', { status: 404 });
  if (order.status === 'paid') return new Response('success'); // 幂等
  if (Number(params.money) !== Number(order.amount)) return new Response('fail', { status: 400 });

  await db.update(orders).set({ status: 'paid', paidAt: new Date() }).where(eq(orders.id, order.id));
  await addBalance(order.userId, order.amount);
  return new Response('success');
}
```

- [ ] **Step 4: `app/api/pay/status/route.ts`**

```ts
import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { orders } from '@/lib/db/schema';
import { getUser, unauthorized } from '@/lib/auth';

export async function GET(req: Request) {
  const user = await getUser();
  if (!user) return unauthorized();
  const outTradeNo = new URL(req.url).searchParams.get('outTradeNo') ?? '';
  const [order] = await db.select().from(orders).where(eq(orders.outTradeNo, outTradeNo));
  if (!order || order.userId !== user.id) return Response.json({ error: '不存在' }, { status: 404 });
  return Response.json({ status: order.status });
}
```

- [ ] **Step 5: 回调测试**

`pnpm vitest run tests/epay.test.ts` 已覆盖验签；手动用 curl 模拟一次带正确签名的 notify 请求验证订单流转与余额增加。

- [ ] **Step 6: 提交**

```bash
git add app/api/billing app/api/pay && git commit -m "feat: recharge orders, epay notify callback, pay status"
```

---

### Task 13: Admin API

**Files:**
- Create: `app/api/admin/models/route.ts`, `app/api/admin/models/[id]/route.ts`
- Create: `app/api/admin/settings/route.ts`, `app/api/admin/users/route.ts`, `app/api/admin/users/[id]/route.ts`
- Create: `app/api/admin/orders/route.ts`
- Create: `lib/admin.ts`（admin 校验辅助）

- [ ] **Step 1: `lib/admin.ts`**

```ts
import { getUser, forbidden, type SessionUser } from '@/lib/auth';

export async function requireAdmin(): Promise<SessionUser | null> {
  const user = await getUser();
  if (!user || user.role !== 'admin') return null;
  return user;
}

export { forbidden };
```

- [ ] **Step 2: `app/api/admin/models/route.ts`**

```ts
import { desc, eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { models } from '@/lib/db/schema';
import { requireAdmin, forbidden } from '@/lib/admin';
import { setSetting } from '@/lib/settings';

export async function GET() {
  if (!(await requireAdmin())) return forbidden();
  const rows = await db.select().from(models).orderBy(desc(models.id));
  return Response.json(rows);
}

export async function POST(req: Request) {
  if (!(await requireAdmin())) return forbidden();
  const b = await req.json();
  const [row] = await db.insert(models).values({
    name: b.name, displayName: b.displayName ?? b.name,
    baseUrl: b.baseUrl, apiKey: b.apiKey,
    inputPrice: String(b.inputPrice ?? 0), outputPrice: String(b.outputPrice ?? 0),
    enabled: b.enabled ?? true,
  }).$returningId();
  if (b.isDefault) await setSetting('defaultModelId', String(row.id));
  return Response.json({ ok: true, id: row.id });
}
```

`app/api/admin/models/[id]/route.ts`：

```ts
import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { models } from '@/lib/db/schema';
import { requireAdmin, forbidden } from '@/lib/admin';
import { setSetting } from '@/lib/settings';

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, ctx: Ctx) {
  if (!(await requireAdmin())) return forbidden();
  const { id } = await ctx.params;
  const b = await req.json();
  const patch: Record<string, unknown> = {};
  for (const k of ['name', 'displayName', 'baseUrl', 'apiKey', 'enabled'] as const) {
    if (b[k] !== undefined) patch[k] = b[k];
  }
  if (b.inputPrice !== undefined) patch.inputPrice = String(b.inputPrice);
  if (b.outputPrice !== undefined) patch.outputPrice = String(b.outputPrice);
  await db.update(models).set(patch).where(eq(models.id, Number(id)));
  if (b.isDefault) await setSetting('defaultModelId', id);
  return Response.json({ ok: true });
}

export async function DELETE(_req: Request, ctx: Ctx) {
  if (!(await requireAdmin())) return forbidden();
  const { id } = await ctx.params;
  await db.delete(models).where(eq(models.id, Number(id)));
  return Response.json({ ok: true });
}
```

- [ ] **Step 3: settings / users / orders**

`app/api/admin/settings/route.ts`：

```ts
import { requireAdmin, forbidden } from '@/lib/admin';
import { getAllSettings, setSetting } from '@/lib/settings';

const EDITABLE = ['tavilyApiKey', 'epayGateway', 'epayPid', 'epayKey',
  'containerIdleStopMinutes', 'commandTimeoutSeconds', 'uploadLimitMb', 'maxSubagentsPerMessage'];

export async function GET() {
  if (!(await requireAdmin())) return forbidden();
  return Response.json(await getAllSettings());
}

export async function PATCH(req: Request) {
  if (!(await requireAdmin())) return forbidden();
  const body = await req.json();
  for (const k of EDITABLE) {
    if (body[k] !== undefined) await setSetting(k, String(body[k]));
  }
  return Response.json({ ok: true });
}
```

`app/api/admin/users/route.ts`：

```ts
import { desc } from 'drizzle-orm';
import { db } from '@/lib/db';
import { users } from '@/lib/db/schema';
import { requireAdmin, forbidden } from '@/lib/admin';

export async function GET() {
  if (!(await requireAdmin())) return forbidden();
  const rows = await db.select({
    id: users.id, email: users.email, balance: users.balance,
    role: users.role, disabled: users.disabled, createdAt: users.createdAt,
  }).from(users).orderBy(desc(users.id));
  return Response.json(rows);
}
```

`app/api/admin/users/[id]/route.ts`：

```ts
import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { users } from '@/lib/db/schema';
import { requireAdmin, forbidden } from '@/lib/admin';
import { addBalance, deductBalance } from '@/lib/billing';

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, ctx: Ctx) {
  const admin = await requireAdmin();
  if (!admin) return forbidden();
  const { id } = await ctx.params;
  const b = await req.json();
  if (b.disabled !== undefined) {
    await db.update(users).set({ disabled: !!b.disabled }).where(eq(users.id, Number(id)));
  }
  if (b.addBalance !== undefined) await addBalance(Number(id), String(b.addBalance));
  if (b.subtractBalance !== undefined) {
    const ok = await deductBalance(Number(id), String(b.subtractBalance));
    if (!ok) return Response.json({ error: '余额不足无法扣减' }, { status: 400 });
  }
  return Response.json({ ok: true });
}
```

`app/api/admin/orders/route.ts`：

```ts
import { desc } from 'drizzle-orm';
import { db } from '@/lib/db';
import { orders } from '@/lib/db/schema';
import { requireAdmin, forbidden } from '@/lib/admin';

export async function GET() {
  if (!(await requireAdmin())) return forbidden();
  const rows = await db.select().from(orders).orderBy(desc(orders.id)).limit(200);
  return Response.json(rows);
}
```

- [ ] **Step 4: 编译检查 + 提交**

Run: `pnpm exec tsc --noEmit`

```bash
git add lib/admin.ts app/api/admin && git commit -m "feat: admin APIs for models, settings, users, orders"
```

---

### Task 14: 前端 — 登录/注册页

**Files:**
- Create: `components/AuthForm.tsx`, `app/login/page.tsx`, `app/register/page.tsx`
- Modify: `app/layout.tsx`（标题改为「Simple Agent」）
- Delete: 原 `app/page.tsx` 的模板内容（Task 15 重写，这里先不动）

- [ ] **Step 1: `components/AuthForm.tsx`**

```tsx
'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';

export default function AuthForm({ mode }: { mode: 'login' | 'register' }) {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true); setError('');
    const res = await fetch(`/api/auth/${mode}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const data = await res.json();
    setLoading(false);
    if (!res.ok) { setError(data.error ?? '失败'); return; }
    router.push('/');
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="mx-auto mt-32 flex w-80 flex-col gap-4">
      <h1 className="text-center text-xl font-semibold">
        {mode === 'login' ? '登录' : '注册'}
      </h1>
      <input className="rounded border px-3 py-2" placeholder="邮箱" type="email"
        value={email} onChange={(e) => setEmail(e.target.value)} required />
      <input className="rounded border px-3 py-2" placeholder="密码" type="password"
        value={password} onChange={(e) => setPassword(e.target.value)} required />
      {error && <p className="text-sm text-red-500">{error}</p>}
      <button disabled={loading}
        className="rounded bg-black py-2 text-white disabled:opacity-50 dark:bg-white dark:text-black">
        {loading ? '请稍候…' : mode === 'login' ? '登录' : '注册'}
      </button>
      <Link className="text-center text-sm text-zinc-500" href={mode === 'login' ? '/register' : '/login'}>
        {mode === 'login' ? '没有账号？注册' : '已有账号？登录'}
      </Link>
    </form>
  );
}
```

- [ ] **Step 2: 页面**

`app/login/page.tsx`：

```tsx
import AuthForm from '@/components/AuthForm';
export default function LoginPage() { return <AuthForm mode="login" />; }
```

`app/register/page.tsx`：

```tsx
import AuthForm from '@/components/AuthForm';
export default function RegisterPage() { return <AuthForm mode="register" />; }
```

- [ ] **Step 3: 手动验证**

`pnpm dev` → 注册新用户 → 自动登录跳 `/`（此时还是模板页，正常）。

- [ ] **Step 4: 提交**

```bash
git add components/AuthForm.tsx app/login app/register app/layout.tsx && git commit -m "feat: login/register pages"
```

---

### Task 15: 前端 — 聊天页（核心 UI）

**Files:**
- Modify: `app/page.tsx`（重写）
- Create: `components/ChatClient.tsx`, `components/MessageParts.tsx`

- [ ] **Step 1: `app/page.tsx`（服务端组件，鉴权 + 传初始数据）**

```tsx
import { redirect } from 'next/navigation';
import { getUser } from '@/lib/auth';
import { getEnabledModel } from '@/lib/agent';
import ChatClient from '@/components/ChatClient';

export default async function Home() {
  const user = await getUser();
  if (!user) redirect('/login');
  const model = await getEnabledModel();
  return (
    <ChatClient
      email={user.email}
      role={user.role}
      balance={user.balance}
      modelName={model?.displayName ?? null}
    />
  );
}
```

- [ ] **Step 2: `components/ChatClient.tsx`**

```tsx
'use client';

import { useChat } from '@ai-sdk/react';
import { DefaultChatTransport, type UIMessage } from 'ai';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import MessageParts from '@/components/MessageParts';

interface Conv { id: number; title: string; }

export default function ChatClient(props: {
  email: string; role: string; balance: string; modelName: string | null;
}) {
  const router = useRouter();
  const [convs, setConvs] = useState<Conv[]>([]);
  const [convId, setConvId] = useState<number | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const { messages, sendMessage, status, stop, error } = useChat({
    transport: new DefaultChatTransport({
      api: '/api/chat',
      body: () => ({ conversationId: convId }),
    }),
  });

  useEffect(() => { loadConvs(); }, []);
  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages]);

  async function loadConvs() {
    const res = await fetch('/api/conversations');
    if (res.ok) setConvs(await res.json());
  }

  async function newConversation() {
    const res = await fetch('/api/conversations', { method: 'POST' });
    const conv = await res.json();
    setConvs((c) => [conv, ...c]);
    setConvId(conv.id);
    router.refresh();
  }

  async function openConv(id: number) {
    setConvId(id);
    // 打开历史消息：直接刷新消息区（useChat v5 用 setMessages 注入）
    const res = await fetch(`/api/conversations/${id}`);
    if (res.ok) {
      const data = await res.json();
      setMessages(data.messages as UIMessage[]);
    }
  }

  async function deleteConv(id: number) {
    await fetch(`/api/conversations/${id}`, { method: 'DELETE' });
    setConvs((c) => c.filter((x) => x.id !== id));
    if (convId === id) setConvId(null), setMessages([]);
  }

  async function upload(file: File) {
    setUploading(true);
    const fd = new FormData();
    fd.append('file', file);
    const res = await fetch('/api/upload', { method: 'POST', body: fd });
    const data = await res.json();
    setUploading(false);
    if (res.ok) sendMessage({ text: `我上传了数据文件 /data/${data.filename}，请基于它开始分析。` });
  }

  const { setMessages } = useChatStore();
  function useChatStore() { return { setMessages: msgsSetter }; }
  // 注意：实现时直接从 useChat 解构 setMessages，删除本占位

  return (/* 布局见 Step 3 */ null);
}
```

> 实现说明（必须照做）：从 `useChat` 返回值中直接解构 `const { messages, sendMessage, status, stop, error, setMessages } = useChat(...)`，删除上面 `useChatStore` 占位；完整 JSX 布局如下。

- [ ] **Step 3: ChatClient 完整 JSX**

```tsx
  return (
    <div className="flex h-screen">
      <aside className="flex w-60 flex-col border-r p-3 gap-2 dark:border-zinc-800">
        <button onClick={newConversation}
          className="rounded bg-black py-2 text-sm text-white dark:bg-white dark:text-black">＋ 新对话</button>
        <div className="flex-1 overflow-y-auto">
          {convs.map((c) => (
            <div key={c.id}
              className={`group flex items-center justify-between rounded px-2 py-1.5 text-sm cursor-pointer hover:bg-zinc-100 dark:hover:bg-zinc-900 ${c.id === convId ? 'bg-zinc-100 dark:bg-zinc-900' : ''}`}
              onClick={() => openConv(c.id)}>
              <span className="truncate">{c.title}</span>
              <button className="hidden text-xs text-red-500 group-hover:block"
                onClick={(e) => { e.stopPropagation(); deleteConv(c.id); }}>删</button>
            </div>
          ))}
        </div>
        <div className="border-t pt-2 text-xs text-zinc-500 dark:border-zinc-800">
          <p className="truncate">{props.email}</p>
          <p>余额 ¥{props.balance}</p>
          <p>模型：{props.modelName ?? '未配置'}</p>
          <div className="mt-1 flex gap-2">
            <Link href="/billing" className="hover:underline">账单</Link>
            {props.role === 'admin' && <Link href="/admin" className="hover:underline">后台</Link>}
            <button onClick={async () => { await fetch('/api/auth/logout', { method: 'POST' }); router.push('/login'); }}
              className="hover:underline">退出</button>
          </div>
        </div>
      </aside>

      <main className="flex flex-1 flex-col">
        <div className="flex-1 overflow-y-auto p-6">
          {messages.length === 0 && (
            <p className="mt-24 text-center text-zinc-400">上传数据文件或直接输入分析需求</p>
          )}
          {messages.map((m) => (
            <div key={m.id} className={`mb-4 ${m.role === 'user' ? 'text-right' : ''}`}>
              <div className={`inline-block max-w-[85%] rounded-2xl px-4 py-2 text-left text-sm ${m.role === 'user' ? 'bg-black text-white dark:bg-white dark:text-black' : 'bg-zinc-100 dark:bg-zinc-900'}`}>
                <MessageParts parts={m.parts} />
              </div>
            </div>
          ))}
          {error && <p className="text-center text-sm text-red-500">{error.message}</p>}
          <div ref={bottomRef} />
        </div>
        <div className="border-t p-4 dark:border-zinc-800">
          <form className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              const input = (e.currentTarget.elements.namedItem('text') as HTMLInputElement);
              if (!input.value.trim() || !convId) { if (!convId) alert('请先新建对话'); return; }
              sendMessage({ text: input.value });
              input.value = '';
            }}>
            <input name="text" className="flex-1 rounded border px-3 py-2 dark:border-zinc-700"
              placeholder={convId ? '输入分析需求…' : '先点击「新对话」'} autoFocus />
            <input ref={fileRef} type="file" hidden
              onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
            <button type="button" disabled={uploading} onClick={() => fileRef.current?.click()}
              className="rounded border px-3 dark:border-zinc-700">{uploading ? '…' : '上传'}</button>
            {status === 'streaming'
              ? <button type="button" onClick={stop} className="rounded bg-red-500 px-4 text-white">停止</button>
              : <button className="rounded bg-black px-4 text-white dark:bg-white dark:text-black">发送</button>}
          </form>
        </div>
      </main>
    </div>
  );
```

- [ ] **Step 4: `components/MessageParts.tsx`**

```tsx
'use client';

import type { UIMessage } from 'ai';

function isToolPart(part: { type: string }): part is { type: string } & Record<string, unknown> {
  return part.type.startsWith('tool-');
}

export default function MessageParts({ parts }: { parts: UIMessage['parts'] }) {
  return (
    <div className="flex flex-col gap-2">
      {parts.map((part, i) => {
        if (part.type === 'text') return <p key={i} className="whitespace-pre-wrap">{part.text}</p>;
        if (part.type === 'step-start') return null;
        if (isToolPart(part)) {
          const name = part.type.slice(5);
          const input = (part as { input?: unknown }).input as Record<string, unknown> | undefined;
          const output = (part as { output?: unknown }).output;
          const state = (part as { state?: string }).state;
          if (name === 'task') {
            return (
              <details key={i} className="rounded-lg border border-blue-300 bg-blue-50 p-2 text-xs dark:border-blue-800 dark:bg-blue-950">
                <summary className="cursor-pointer font-medium">🤖 子代理：{String(input?.description ?? '运行中…')}</summary>
                <pre className="mt-2 max-h-60 overflow-auto whitespace-pre-wrap">{String(output ?? '执行中…')}</pre>
              </details>
            );
          }
          return (
            <details key={i} className="rounded-lg border border-zinc-300 bg-zinc-50 p-2 text-xs dark:border-zinc-700 dark:bg-zinc-900">
              <summary className="cursor-pointer font-mono">
                ⚙️ {name}{state === 'output-available' ? '' : '（运行中）'}
              </summary>
              {input?.command != null && (
                <pre className="mt-1 whitespace-pre-wrap text-zinc-500">$ {String(input.command)}</pre>
              )}
              <pre className="mt-1 max-h-60 overflow-auto whitespace-pre-wrap">{String(output ?? '')}</pre>
            </details>
          );
        }
        return null;
      })}
    </div>
  );
}
```

- [ ] **Step 5: 手动端到端验证**

1. 后台 SQL 插入测试模型或先跳过用 admin UI（Task 16）
2. 新建对话，输入「用 python 计算 /data 下 csv 的行数」
3. 观察：流式输出、`run_command` 工具卡片、容器执行、余额扣减（billing 页确认）

- [ ] **Step 6: 编译 + 提交**

Run: `pnpm exec tsc --noEmit && pnpm lint`

```bash
git add app/page.tsx components/ChatClient.tsx components/MessageParts.tsx && git commit -m "feat: chat UI with streaming, tool cards, conversations, upload"
```

---

### Task 16: 前端 — 账单/充值页

**Files:**
- Create: `app/billing/page.tsx`, `components/BillingClient.tsx`

- [ ] **Step 1: `app/billing/page.tsx`**

```tsx
import { redirect } from 'next/navigation';
import { getUser } from '@/lib/auth';
import BillingClient from '@/components/BillingClient';

export default async function BillingPage() {
  const user = await getUser();
  if (!user) redirect('/login');
  return <BillingClient />;
}
```

- [ ] **Step 2: `components/BillingClient.tsx`**

```tsx
'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

interface Usage { id: number; inputTokens: number; outputTokens: number; cost: string; createdAt: string; }
interface Order { id: number; outTradeNo: string; amount: string; status: string; createdAt: string; }

const AMOUNTS = [5, 10, 30, 50, 100];

export default function BillingClient() {
  const [balance, setBalance] = useState('');
  const [usage, setUsage] = useState<Usage[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [msg, setMsg] = useState('');

  useEffect(() => { load(); }, []);

  async function load() {
    const [u, o] = await Promise.all([
      fetch('/api/billing/usage').then((r) => r.json()),
      fetch('/api/billing/orders').then((r) => r.json()),
    ]);
    setBalance(u.balance); setUsage(u.records); setOrders(o);
  }

  async function recharge(amount: number) {
    setMsg('');
    const res = await fetch('/api/billing/orders', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ amount }),
    });
    const data = await res.json();
    if (!res.ok) { setMsg(data.error); return; }
    window.location.href = data.payUrl;
  }

  return (
    <div className="mx-auto max-w-3xl p-6">
      <Link href="/" className="text-sm text-zinc-500">← 返回聊天</Link>
      <h1 className="mt-4 text-xl font-semibold">余额：¥{balance}</h1>
      {msg && <p className="text-sm text-red-500">{msg}</p>}
      <div className="mt-4 flex gap-2">
        {AMOUNTS.map((a) => (
          <button key={a} onClick={() => recharge(a)}
            className="rounded border px-4 py-2 hover:bg-zinc-100 dark:hover:bg-zinc-900">充 ¥{a}</button>
        ))}
      </div>

      <h2 className="mt-8 font-medium">订单</h2>
      <table className="mt-2 w-full text-sm">
        <thead className="text-left text-zinc-500"><tr><th>单号</th><th>金额</th><th>状态</th><th>时间</th></tr></thead>
        <tbody>{orders.map((o) => (
          <tr key={o.id} className="border-t dark:border-zinc-800">
            <td className="py-1 font-mono text-xs">{o.outTradeNo}</td>
            <td>¥{o.amount}</td>
            <td>{o.status === 'paid' ? '✅ 已支付' : '⏳ 待支付'}</td>
            <td>{new Date(o.createdAt).toLocaleString()}</td>
          </tr>
        ))}</tbody>
      </table>

      <h2 className="mt-8 font-medium">用量明细（最近 100 条）</h2>
      <table className="mt-2 w-full text-sm">
        <thead className="text-left text-zinc-500"><tr><th>时间</th><th>输入</th><th>输出</th><th>费用</th></tr></thead>
        <tbody>{usage.map((u) => (
          <tr key={u.id} className="border-t dark:border-zinc-800">
            <td className="py-1">{new Date(u.createdAt).toLocaleString()}</td>
            <td>{u.inputTokens}</td>
            <td>{u.outputTokens}</td>
            <td>¥{Number(u.cost).toFixed(4)}</td>
          </tr>
        ))}</tbody>
      </table>
    </div>
  );
}
```

- [ ] **Step 3: 提交**

```bash
git add app/billing components/BillingClient.tsx && git commit -m "feat: billing page with recharge and usage details"
```

---

### Task 17: 前端 — Admin 后台

**Files:**
- Create: `app/admin/layout.tsx`, `app/admin/page.tsx`（模型管理）
- Create: `app/admin/settings/page.tsx`, `app/admin/users/page.tsx`, `app/admin/orders/page.tsx`
- Create: `components/AdminModels.tsx`, `components/AdminSettings.tsx`, `components/AdminUsers.tsx`

- [ ] **Step 1: `app/admin/layout.tsx`（鉴权 + 导航）**

```tsx
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getUser } from '@/lib/auth';

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await getUser();
  if (!user) redirect('/login');
  if (user.role !== 'admin') redirect('/');
  return (
    <div className="mx-auto max-w-4xl p-6">
      <nav className="mb-6 flex gap-4 text-sm">
        <Link href="/admin">模型</Link>
        <Link href="/admin/settings">设置</Link>
        <Link href="/admin/users">用户</Link>
        <Link href="/admin/orders">订单</Link>
        <Link href="/" className="ml-auto text-zinc-500">← 返回聊天</Link>
      </nav>
      {children}
    </div>
  );
}
```

- [ ] **Step 2: `components/AdminModels.tsx`**

```tsx
'use client';

import { useEffect, useState } from 'react';

interface Model { id: number; name: string; displayName: string; baseUrl: string; apiKey: string; inputPrice: string; outputPrice: string; enabled: boolean; }

export default function AdminModels() {
  const [list, setList] = useState<Model[]>([]);
  const [defaultId, setDefaultId] = useState<string>('');
  const [form, setForm] = useState({ name: '', displayName: '', baseUrl: '', apiKey: '', inputPrice: '0', outputPrice: '0' });

  async function load() {
    const [models, settings] = await Promise.all([
      fetch('/api/admin/models').then((r) => r.json()),
      fetch('/api/admin/settings').then((r) => r.json()),
    ]);
    setList(models); setDefaultId(String(settings.defaultModelId ?? ''));
  }
  useEffect(() => { load(); }, []);

  async function add() {
    await fetch('/api/admin/models', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
    });
    setForm({ name: '', displayName: '', baseUrl: '', apiKey: '', inputPrice: '0', outputPrice: '0' });
    load();
  }

  async function patch(id: number, body: object) {
    await fetch(`/api/admin/models/${id}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    load();
  }

  return (
    <div>
      <h1 className="text-xl font-semibold">模型管理</h1>
      <table className="mt-4 w-full text-sm">
        <thead className="text-left text-zinc-500">
          <tr><th>名称</th><th>BaseURL</th><th>输入价</th><th>输出价</th><th>状态</th><th>操作</th></tr>
        </thead>
        <tbody>{list.map((m) => (
          <tr key={m.id} className="border-t dark:border-zinc-800">
            <td className="py-2">{m.displayName || m.name}{String(m.id) === defaultId && ' ⭐'}</td>
            <td className="max-w-40 truncate font-mono text-xs">{m.baseUrl}</td>
            <td>¥{m.inputPrice}/M</td>
            <td>¥{m.outputPrice}/M</td>
            <td>{m.enabled ? '启用' : '停用'}</td>
            <td className="space-x-2">
              {!m.enabled && <button className="text-blue-500" onClick={() => patch(m.id, { enabled: true })}>启用</button>}
              {m.enabled && <button className="text-orange-500" onClick={() => patch(m.id, { enabled: false })}>停用</button>}
              <button className="text-green-600" onClick={() => patch(m.id, { isDefault: true })}>设为默认</button>
              <button className="text-red-500" onClick={async () => { await fetch(`/api/admin/models/${m.id}`, { method: 'DELETE' }); load(); }}>删除</button>
            </td>
          </tr>
        ))}</tbody>
      </table>

      <h2 className="mt-8 font-medium">新增模型</h2>
      <div className="mt-2 grid grid-cols-2 gap-2 text-sm">
        <input className="rounded border px-2 py-1.5" placeholder="模型名（如 deepseek-chat）" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        <input className="rounded border px-2 py-1.5" placeholder="显示名" value={form.displayName} onChange={(e) => setForm({ ...form, displayName: e.target.value })} />
        <input className="rounded border px-2 py-1.5 col-span-2" placeholder="BaseURL（如 https://api.deepseek.com/v1）" value={form.baseUrl} onChange={(e) => setForm({ ...form, baseUrl: e.target.value })} />
        <input className="rounded border px-2 py-1.5 col-span-2" placeholder="API Key" value={form.apiKey} onChange={(e) => setForm({ ...form, apiKey: e.target.value })} />
        <input className="rounded border px-2 py-1.5" placeholder="输入价 元/百万token" value={form.inputPrice} onChange={(e) => setForm({ ...form, inputPrice: e.target.value })} />
        <input className="rounded border px-2 py-1.5" placeholder="输出价 元/百万token" value={form.outputPrice} onChange={(e) => setForm({ ...form, outputPrice: e.target.value })} />
      </div>
      <button onClick={add} className="mt-3 rounded bg-black px-4 py-2 text-sm text-white dark:bg-white dark:text-black">添加</button>
    </div>
  );
}
```

- [ ] **Step 3: `components/AdminSettings.tsx`**

```tsx
'use client';

import { useEffect, useState } from 'react';

const FIELDS: { key: string; label: string }[] = [
  { key: 'tavilyApiKey', label: 'Tavily API Key' },
  { key: 'epayGateway', label: '易支付网关（https://…）' },
  { key: 'epayPid', label: '易支付 PID' },
  { key: 'epayKey', label: '易支付密钥' },
  { key: 'containerIdleStopMinutes', label: '容器空闲停止（分钟）' },
  { key: 'commandTimeoutSeconds', label: '命令超时（秒）' },
  { key: 'uploadLimitMb', label: '上传大小限制（MB）' },
  { key: 'maxSubagentsPerMessage', label: '每条消息子代理上限' },
];

export default function AdminSettings() {
  const [values, setValues] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);

  useEffect(() => { fetch('/api/admin/settings').then((r) => r.json()).then(setValues); }, []);

  async function save() {
    await fetch('/api/admin/settings', {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(values),
    });
    setSaved(true); setTimeout(() => setSaved(false), 1500);
  }

  return (
    <div>
      <h1 className="text-xl font-semibold">全局设置</h1>
      <div className="mt-4 flex max-w-md flex-col gap-3 text-sm">
        {FIELDS.map((f) => (
          <label key={f.key} className="flex flex-col gap-1">
            <span className="text-zinc-500">{f.label}</span>
            <input className="rounded border px-2 py-1.5" value={values[f.key] ?? ''}
              onChange={(e) => setValues({ ...values, [f.key]: e.target.value })} />
          </label>
        ))}
        <button onClick={save} className="rounded bg-black px-4 py-2 text-white dark:bg-white dark:text-black">
          {saved ? '已保存 ✓' : '保存'}
        </button>
      </div>
    </div>
  );
}
```

- [ ] **Step 4: `components/AdminUsers.tsx`**

```tsx
'use client';

import { useEffect, useState } from 'react';

interface U { id: number; email: string; balance: string; role: string; disabled: boolean; }

export default function AdminUsers() {
  const [list, setList] = useState<U[]>([]);

  async function load() { setList(await fetch('/api/admin/users').then((r) => r.json())); }
  useEffect(() => { load(); }, []);

  async function patch(id: number, body: object) {
    await fetch(`/api/admin/users/${id}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    load();
  }

  return (
    <div>
      <h1 className="text-xl font-semibold">用户管理</h1>
      <table className="mt-4 w-full text-sm">
        <thead className="text-left text-zinc-500"><tr><th>邮箱</th><th>余额</th><th>角色</th><th>状态</th><th>操作</th></tr></thead>
        <tbody>{list.map((u) => (
          <tr key={u.id} className="border-t dark:border-zinc-800">
            <td className="py-2">{u.email}</td>
            <td>¥{u.balance}</td>
            <td>{u.role}</td>
            <td>{u.disabled ? '已禁用' : '正常'}</td>
            <td className="space-x-2">
              <button className="text-green-600" onClick={() => patch(u.id, { addBalance: '10' })}>+10元</button>
              <button className="text-orange-500" onClick={() => patch(u.id, { subtractBalance: '10' })}>-10元</button>
              {u.disabled
                ? <button className="text-blue-500" onClick={() => patch(u.id, { disabled: false })}>启用</button>
                : <button className="text-red-500" onClick={() => patch(u.id, { disabled: true })}>禁用</button>}
            </td>
          </tr>
        ))}</tbody>
      </table>
    </div>
  );
}
```

- [ ] **Step 5: 页面文件**

`app/admin/page.tsx`:
```tsx
import AdminModels from '@/components/AdminModels';
export default function AdminPage() { return <AdminModels />; }
```

`app/admin/settings/page.tsx`:
```tsx
import AdminSettings from '@/components/AdminSettings';
export default function Page() { return <AdminSettings />; }
```

`app/admin/users/page.tsx`:
```tsx
import AdminUsers from '@/components/AdminUsers';
export default function Page() { return <AdminUsers />; }
```

`app/admin/orders/page.tsx`（服务端组件直接查询即可）:
```tsx
import { desc } from 'drizzle-orm';
import { db } from '@/lib/db';
import { orders, users } from '@/lib/db/schema';
import { eq } from 'drizzle-orm';

export default async function AdminOrders() {
  const rows = await db.select({
    id: orders.id, outTradeNo: orders.outTradeNo, amount: orders.amount,
    status: orders.status, email: users.email, createdAt: orders.createdAt,
  }).from(orders).leftJoin(users, eq(orders.userId, users.id)).orderBy(desc(orders.id)).limit(200);
  return (
    <div>
      <h1 className="text-xl font-semibold">订单</h1>
      <table className="mt-4 w-full text-sm">
        <thead className="text-left text-zinc-500"><tr><th>单号</th><th>用户</th><th>金额</th><th>状态</th><th>时间</th></tr></thead>
        <tbody>{rows.map((o) => (
          <tr key={o.id} className="border-t dark:border-zinc-800">
            <td className="py-1 font-mono text-xs">{o.outTradeNo}</td>
            <td>{o.email}</td>
            <td>¥{o.amount}</td>
            <td>{o.status}</td>
            <td>{o.createdAt && new Date(o.createdAt).toLocaleString()}</td>
          </tr>
        ))}</tbody>
      </table>
    </div>
  );
}
```

- [ ] **Step 6: 编译 + 全部测试 + 提交**

Run: `pnpm exec tsc --noEmit && pnpm vitest run`

```bash
git add app/admin components/Admin*.tsx && git commit -m "feat: admin UI for models, settings, users, orders"
```

---

### Task 18: 端到端验收与收尾

**Files:**
- Create: `README.md`（补充运行说明段落，不重写现有内容）
- Modify: `.gitignore`（追加 `data/`、`.env.local`）

- [ ] **Step 1: 追加 `.gitignore`**

```
data/
.env.local
```

- [ ] **Step 2: README 增加运行说明（追加到现有 README 末尾）**

```markdown
## Simple Agent 运行说明

1. 复制 `.env.example` 为 `.env.local`，填入 MySQL 密码与 AUTH_SECRET
2. `CREATE DATABASE simple_agent DEFAULT CHARACTER SET utf8mb4;`
3. `pnpm drizzle-kit push` 建表
4. `bash docker/build.sh` 构建沙箱镜像（需 Docker 运行中）
5. `pnpm dev` 启动；首次启动自动用 ADMIN_EMAIL/ADMIN_PASSWORD 创建管理员
6. 管理员登录 → 后台添加模型（OpenAI 兼容 baseURL + key + 单价）并设为默认
7. 用户注册 → 充值（需在设置中配置易支付）→ 聊天
```

- [ ] **Step 3: 全量验证**

```bash
pnpm exec tsc --noEmit
pnpm vitest run
pnpm lint
pnpm build
```

Expected: 全部通过。`pnpm build` 用 Turbopack（默认），如遇 webpack 配置报错检查 next.config.ts。

- [ ] **Step 4: 手工验收清单（按 spec 第 11 节）**

1. 注册普通用户 → 余额为 0 → 发消息被拒（402）
2. 管理员在后台给该用户 +10 元 → 发消息成功，容器自动创建，`run_command` 执行成功
3. 上传 CSV → 让 agent 用 pandas 分析 → 子代理卡片正常显示
4. 账单页可见用量明细，余额减少金额与单一致
5. 充值流程（若无易支付账号，用 mock：手动向 orders 表造 paid 单验证幂等逻辑已在测试覆盖）
6. 后台切换默认模型 → 新对话使用新模型

- [ ] **Step 5: 提交**

```bash
git add README.md .gitignore && git commit -m "docs: run instructions; chore: ignore data dir"
```

---

## Self-Review 结果

1. **Spec 覆盖**：模型管理/默认切换（Task 13/17）、计费原子扣减（Task 6/10）、子代理派发（Task 9/10）、Docker 沙箱+命令执行（Task 2/8）、上传（Task 11）、易支付（Task 7/12）、认证（Task 5）、admin 用户/订单（Task 13/17）、UI 各页（Task 14-17）、seed（Task 8 instrumentation）、错误处理（散布各 route）——无遗漏
2. **占位符**：Task 15 Step 2 中的 `useChatStore` 是显式标注的实现说明（要求直接从 useChat 解构 setMessages），执行者须按说明删除；其余无 TBD/TODO
3. **类型一致性**：`ToolContext`（Task 9 定义，Task 10 使用）、`ModelRow`（Task 9）、`calcCost/settleUsage/deductBalance/addBalance`（Task 6，Task 12/13 使用）、`buildPayUrl/verifyNotify`（Task 7，Task 12 使用）签名一致

## 风险提示（执行时注意）

- AI SDK v5 的 `provider.chatModel` / `toUIMessageStreamResponse({ onFinish })` 签名以 `node_modules/@ai-sdk/openai-compatible` 与 `node_modules/ai/dist/index.d.ts` 实际类型为准，如有出入按类型修正（能力等价即可，不要降级手写 SSE）
- `db.insert(...).$returningId()` 为 drizzle mysql 的 id 回取方式；若当前版本不可用，改用 `insert ... select lastInsertId`（pool 连接的 `rows.insertId`）
- 余额扣减依赖 MySQL DECIMAL 字符串比较，`gte(users.balance, amount)` 的 amount 必须是字符串
