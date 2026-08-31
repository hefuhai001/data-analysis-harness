// 管理端资源接口：按用户 → 项目两级分组列出全部沙箱文件，支持删除任意用户的文件
import { db } from '@/lib/db';
import { users } from '@/lib/db/schema';
import { requireAdmin, forbidden } from '@/lib/admin';
import { unauthorized } from '@/lib/auth';
import { deleteUserFile, listUserFiles } from '@/lib/resources';
import { listProjects } from '@/lib/projects';

export async function GET() {
  const admin = await requireAdmin();
  if (!admin) return admin ? forbidden() : unauthorized();
  const rows = await db.select({ id: users.id, email: users.email }).from(users);
  const groups = await Promise.all(
    rows.map(async (u) => {
      const projects = await listProjects(u.id);
      return {
        userId: u.id,
        email: u.email,
        projects: await Promise.all(
          projects.map(async (p) => ({
            projectId: p.id,
            name: p.name,
            files: await listUserFiles(u.id, String(p.id)),
          })),
        ),
      };
    }),
  );
  return Response.json({ groups: groups.filter((g) => g.projects.some((p) => p.files.length > 0)) });
}

export async function DELETE(req: Request) {
  const admin = await requireAdmin();
  if (!admin) return admin ? forbidden() : unauthorized();
  const url = new URL(req.url);
  const userId = Number(url.searchParams.get('userId'));
  const rel = url.searchParams.get('path');
  if (!Number.isInteger(userId) || userId <= 0 || !rel) {
    return Response.json({ error: '参数错误' }, { status: 400 });
  }
  const ok = await deleteUserFile(userId, rel);
  if (!ok) return Response.json({ error: '文件不存在或路径非法' }, { status: 404 });
  return Response.json({ ok: true });
}
