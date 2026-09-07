/**
 * 作用：资源中心接口。不带 projectId 返回项目分页列表；带 projectId 返回该项目完整文件列表；
 *       DELETE 删除指定文件（路径含项目 ID 前缀）。
 * 位置：components/ResourceCenter.tsx、components/ProjectFiles.tsx。
 * 输入：GET ?projectId=&page=&pageSize=；DELETE ?path=（相对用户目录，含项目前缀）。
 * 输出：统一分页结构 { items, total, page, pageSize, totalPages }；DELETE→{ ok: true }。
 */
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

  const { page, pageSize, offset } = Number.isInteger(want) && want > 0
    ? { page: 1, pageSize: Math.max(1, targets.length), offset: 0 }
    : getPagination(url, 10);
  const slice = targets.slice(offset, offset + pageSize);

  if (Number.isInteger(want) && want > 0) {
    // 指定项目：返回该项目分组（含全部文件）
    const groups = await Promise.all(
      slice.map(async (p) => ({
        projectId: p.id,
        name: p.name,
        files: await listUserFiles(user.id, String(p.id)),
      })),
    );
    return Response.json(pageResult(groups, targets.length, page, pageSize));
  }
  // 项目列表：只返回项目元信息，文件待展开时再按需请求
  const items = slice.map((p) => ({ projectId: p.id, name: p.name }));
  return Response.json(pageResult(items, targets.length, page, pageSize));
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
