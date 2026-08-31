// 用户资源接口：按项目分组列出当前用户的全部沙箱文件，支持删除指定文件（路径含项目 ID 前缀）
import { getUser, unauthorized } from '@/lib/auth';
import { deleteUserFile, listUserFiles } from '@/lib/resources';
import { listProjects } from '@/lib/projects';

export async function GET() {
  const user = await getUser();
  if (!user) return unauthorized();
  const projects = await listProjects(user.id);
  const groups = await Promise.all(
    projects.map(async (p) => ({
      projectId: p.id,
      name: p.name,
      files: await listUserFiles(user.id, String(p.id)),
    })),
  );
  return Response.json({ groups });
}

export async function DELETE(req: Request) {
  const user = await getUser();
  if (!user) return unauthorized();
  const rel = new URL(req.url).searchParams.get('path');
  if (!rel) return Response.json({ error: '缺少 path 参数' }, { status: 400 });
  const ok = await deleteUserFile(user.id, rel);
  if (!ok) return Response.json({ error: '文件不存在或路径非法' }, { status: 404 });
  return Response.json({ ok: true });
}
