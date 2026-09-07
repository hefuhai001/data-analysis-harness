/**
 * 作用：项目管理接口，分页列出、创建、重命名、删除当前用户的项目。
 * 位置：components/ProjectsClient.tsx、app/(site)/projects/page.tsx。
 * 输入：GET ?page=&pageSize=；POST { name }；PATCH { id, name }；DELETE ?id=。
 * 输出：GET→分页结构；POST→新建项目行；PATCH/DELETE→{ ok: true }。
 */
import { asc, count, eq } from 'drizzle-orm';
import { getUser, unauthorized } from '@/lib/auth';
import { createProject, deleteProject, ensureDefaultProject, renameProject } from '@/lib/projects';
import { db } from '@/lib/db';
import { projects } from '@/lib/db/schema';
import { getPagination, pageResult } from '@/lib/pagination';

export async function GET(req: Request) {
  const user = await getUser();
  if (!user) return unauthorized();
  await ensureDefaultProject(user.id);
  const { page, pageSize, offset } = getPagination(new URL(req.url), 12);
  const where = eq(projects.userId, user.id);
  const [{ value: total }] = await db.select({ value: count() }).from(projects).where(where);
  const rows = await db.select().from(projects)
    .where(where).orderBy(asc(projects.id)).limit(pageSize).offset(offset);
  return Response.json(pageResult(rows, total, page, pageSize));
}

export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return unauthorized();
  const { name } = await req.json().catch(() => ({})) as { name?: string };
  const trimmed = name?.trim();
  if (!trimmed) return Response.json({ error: '项目名称不能为空' }, { status: 400 });
  return Response.json(await createProject(user.id, trimmed));
}

export async function PATCH(req: Request) {
  const user = await getUser();
  if (!user) return unauthorized();
  const { id, name } = await req.json().catch(() => ({})) as { id?: number; name?: string };
  const trimmed = name?.trim();
  if (!Number.isInteger(id) || !trimmed) return Response.json({ error: '参数错误' }, { status: 400 });
  const ok = await renameProject(user.id, id!, trimmed);
  if (!ok) return Response.json({ error: '项目不存在' }, { status: 404 });
  return Response.json({ ok: true });
}

export async function DELETE(req: Request) {
  const user = await getUser();
  if (!user) return unauthorized();
  const id = Number(new URL(req.url).searchParams.get('id'));
  if (!Number.isInteger(id) || id <= 0) return Response.json({ error: '参数错误' }, { status: 400 });
  const ok = await deleteProject(user.id, id);
  if (!ok) return Response.json({ error: '项目不存在' }, { status: 404 });
  return Response.json({ ok: true });
}
