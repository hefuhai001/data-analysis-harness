// 项目管理接口：列出、创建、重命名、删除当前用户的项目
import { getUser, unauthorized } from '@/lib/auth';
import { createProject, deleteProject, listProjects, renameProject } from '@/lib/projects';

export async function GET() {
  const user = await getUser();
  if (!user) return unauthorized();
  return Response.json(await listProjects(user.id));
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
