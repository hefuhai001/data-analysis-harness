/**
 * 作用：默认项目保障与项目 CRUD；删除时联动清理沙箱、会话与磁盘文件。
 * 位置：app/api/projects/route.ts、app/api/chat/route.ts、app/api/files/[...path]/route.ts。
 * 输入：userId，配合 projectId、name。
 * 输出：ProjectRow / ProjectRow[] / null；写操作返回新行或 boolean（false = 不存在或不属于该用户）。
 */
import { and, asc, eq, isNull } from 'drizzle-orm';
import { rm } from 'node:fs/promises';
import { db } from '@/lib/db';
import { conversations, messages, projects } from '@/lib/db/schema';
import { userDir } from '@/lib/resources';
import { removeSandbox } from '@/lib/sandbox';

export type ProjectRow = typeof projects.$inferSelect;

/** 确保用户至少有一个「默认项目」，并把历史无项目会话迁入其中 */
export async function ensureDefaultProject(userId: number): Promise<ProjectRow> {
  const existing = await db.select().from(projects).where(eq(projects.userId, userId)).orderBy(asc(projects.id));
  if (existing.length > 0) {
    // 兼容迁移：把仍无项目的旧会话归入最早的项目（即默认项目）
    await db.update(conversations)
      .set({ projectId: existing[0].id })
      .where(and(eq(conversations.userId, userId), isNull(conversations.projectId)));
    return existing[0];
  }
  const [proj] = await db.insert(projects).values({ userId, name: '默认项目' }).$returningId();
  const [row] = await db.select().from(projects).where(eq(projects.id, proj.id));
  await db.update(conversations)
    .set({ projectId: row.id })
    .where(and(eq(conversations.userId, userId), isNull(conversations.projectId)));
  return row;
}

export async function listProjects(userId: number): Promise<ProjectRow[]> {
  await ensureDefaultProject(userId);
  return db.select().from(projects).where(eq(projects.userId, userId)).orderBy(asc(projects.id));
}

export async function createProject(userId: number, name: string): Promise<ProjectRow> {
  const [proj] = await db.insert(projects).values({ userId, name: name.slice(0, 128) }).$returningId();
  const [row] = await db.select().from(projects).where(eq(projects.id, proj.id));
  return row;
}

export async function getOwnedProject(userId: number, projectId: number): Promise<ProjectRow | null> {
  const [row] = await db.select().from(projects)
    .where(and(eq(projects.id, projectId), eq(projects.userId, userId)));
  return row ?? null;
}

/** 按 ID 查项目（不限属主），用于文件接口的属主/管理员校验 */
export async function getProjectById(projectId: number): Promise<ProjectRow | null> {
  const [row] = await db.select().from(projects).where(eq(projects.id, projectId));
  return row ?? null;
}

export async function renameProject(userId: number, projectId: number, name: string): Promise<boolean> {
  if (!await getOwnedProject(userId, projectId)) return false;
  await db.update(projects).set({ name: name.slice(0, 128) }).where(eq(projects.id, projectId));
  return true;
}

/** 删除项目：清理沙箱容器、会话与消息、磁盘文件 */
export async function deleteProject(userId: number, projectId: number): Promise<boolean> {
  const proj = await getOwnedProject(userId, projectId);
  if (!proj) return false;
  const convs = await db.select({ id: conversations.id }).from(conversations)
    .where(and(eq(conversations.userId, userId), eq(conversations.projectId, projectId)));
  for (const c of convs) {
    await db.delete(messages).where(eq(messages.conversationId, c.id));
  }
  await db.delete(conversations).where(and(eq(conversations.userId, userId), eq(conversations.projectId, projectId)));
  await db.delete(projects).where(eq(projects.id, projectId));
  await removeSandbox({ userId, projectId });
  await rm(userDir(userId) + '/' + projectId, { recursive: true, force: true });
  return true;
}
