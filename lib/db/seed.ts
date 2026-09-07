/**
 * 作用：首次启动且 users 表为空时，按环境变量创建初始管理员账号。
 * 位置：instrumentation.ts 的 register()。
 * 输入：ADMIN_EMAIL、ADMIN_PASSWORD 环境变量。
 * 输出：Promise<void>；未配置或已有用户时跳过。
 */
import { db } from '@/lib/db';
import { users } from '@/lib/db/schema';
import { hashPassword } from '@/lib/auth';

export async function seedAdmin() {
  const { ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
  if (!ADMIN_EMAIL || !ADMIN_PASSWORD) return;
  const existing = await db.select().from(users).limit(1);
  if (existing.length > 0) return;
  try {
    await db.insert(users).values({
      email: ADMIN_EMAIL,
      passwordHash: await hashPassword(ADMIN_PASSWORD),
      role: 'admin',
      balance: '100.000000',
    });
  } catch (e) {
    // 空表检查与插入之间存在并发窗口（如多实例同时启动），重复插入等错误仅记录不中断启动
    console.error('[seed-admin] 插入失败（可能已存在）', e);
  }
}
