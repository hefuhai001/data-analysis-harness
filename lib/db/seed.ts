// 数据库初始化种子：首次启动时根据环境变量创建初始管理员账号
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
