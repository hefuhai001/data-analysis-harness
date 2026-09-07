/**
 * 作用：管理端资源接口。不带 projectId 返回「用户 → 项目」分组列表；
 *       带 projectId 返回该项目完整文件列表；DELETE 可删除任意用户的文件。
 * 位置：components/AdminResources.tsx。
 * 输入：GET ?projectId=&page=&pageSize=；DELETE ?userId=&path=（含项目 ID 前缀）。
 * 输出：统一分页结构；DELETE→{ ok: true }；未登录 401，非管理员 403。
 */
import { count, desc } from 'drizzle-orm';
import { db } from '@/lib/db';
import { users } from '@/lib/db/schema';
import { requireAdmin, forbidden } from '@/lib/admin';
import { unauthorized } from '@/lib/auth';
import { deleteUserFile, listUserFiles } from '@/lib/resources';
import { getProjectById, listProjects } from '@/lib/projects';
import { getPagination, pageResult } from '@/lib/pagination';

export async function GET(req: Request) {
  const admin = await requireAdmin();
  if (!admin) return admin ? forbidden() : unauthorized();
  const url = new URL(req.url);
  const want = Number(url.searchParams.get('projectId'));

  // 指定项目：返回该项目文件（管理员可访问任意用户的项目）
  if (Number.isInteger(want) && want > 0) {
    const proj = await getProjectById(want);
    const files = proj ? await listUserFiles(proj.userId, String(proj.id)) : [];
    return Response.json(pageResult(
      proj ? [{ projectId: proj.id, name: proj.name, files }] : [],
      proj ? 1 : 0, 1, 1,
    ));
  }

  // 未指定：轻量返回用户 → 项目 两级列表（分页用户，项目信息仅查库不扫文件）
  const { page, pageSize, offset } = getPagination(url, 5);
  const [{ value: total }] = await db.select({ value: count() }).from(users);
  const rows = await db.select({ id: users.id, email: users.email }).from(users)
    .orderBy(desc(users.id)).limit(pageSize).offset(offset);
  const items = await Promise.all(
    rows.map(async (u) => {
      const projects = await listProjects(u.id);
      return {
        userId: u.id,
        email: u.email,
        projects: projects.map((p) => ({ projectId: p.id, name: p.name })),
      };
    }),
  );
  return Response.json(pageResult(items, total, page, pageSize));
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
