// 用户资源接口：按项目分组列出沙箱文件（支持 ?projectId=N 只看指定项目，否则按项目分页 ?page=&pageSize=），支持删除文件
import { getUser, unauthorized } from '@/lib/auth';
import { deleteUserFile, listUserFiles } from '@/lib/resources';
import { listProjects } from '@/lib/projects';
import { getPagination, pageResult } from '@/lib/pagination';

export async function GET(req: Request) {
  const user = await getUser();
  if (!user) return unauthorized();
  const url = new URL(req.url);
  const want = Number(url.searchParams.get('projectId'));
  const all = await listProjects(user.id);
  // 指定 projectId 时仅处理该项目（非本人项目自然为空，不越权）
  const targets = Number.isInteger(want) && want > 0 ? all.filter((p) => p.id === want) : all;

  // 指定项目时返回该项目完整文件（不分页）；未指定时按项目分组分页
  const { page, pageSize, offset } = Number.isInteger(want) && want > 0
    ? { page: 1, pageSize: Math.max(1, targets.length), offset: 0 }
    : getPagination(url, 6);

  const slice = targets.slice(offset, offset + pageSize);
  const groups = await Promise.all(
    slice.map(async (p) => ({
      projectId: p.id,
      name: p.name,
      files: await listUserFiles(user.id, String(p.id)),
    })),
  );
  return Response.json(pageResult(groups, targets.length, page, pageSize));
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
