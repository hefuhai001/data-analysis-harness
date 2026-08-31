// 会话接口：获取当前用户指定项目的会话列表、创建新会话（归属该项目）
import { desc, eq, and } from 'drizzle-orm';
import { db } from '@/lib/db';
import { conversations } from '@/lib/db/schema';
import { getUser, unauthorized } from '@/lib/auth';
import { getOwnedProject } from '@/lib/projects';

export async function GET(req: Request) {
  const user = await getUser();
  if (!user) return unauthorized();
  const projectId = Number(new URL(req.url).searchParams.get('projectId'));
  if (!Number.isInteger(projectId) || projectId <= 0) {
    return Response.json({ error: '缺少 projectId' }, { status: 400 });
  }
  if (!await getOwnedProject(user.id, projectId)) {
    return Response.json({ error: '项目不存在' }, { status: 404 });
  }
  const rows = await db.select().from(conversations)
    .where(and(eq(conversations.userId, user.id), eq(conversations.projectId, projectId)))
    .orderBy(desc(conversations.id));
  return Response.json(rows);
}

export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return unauthorized();
  const body = await req.json().catch(() => ({})) as { title?: string; projectId?: number };
  const projectId = Number(body.projectId);
  if (!Number.isInteger(projectId) || projectId <= 0) {
    return Response.json({ error: '缺少 projectId' }, { status: 400 });
  }
  if (!await getOwnedProject(user.id, projectId)) {
    return Response.json({ error: '项目不存在' }, { status: 404 });
  }
  const [conv] = await db.insert(conversations).values({
    userId: user.id, projectId, title: body.title ?? '新对话',
  }).$returningId();
  const [row] = await db.select().from(conversations).where(eq(conversations.id, conv.id));
  return Response.json(row);
}
