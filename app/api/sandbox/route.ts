/**
 * 作用：项目沙箱容器信息接口，返回容器基本状态（是否存在/运行中/镜像/资源上限/数据卷挂载）。
 *       仅查询，不创建容器。
 * 位置：components/ProjectFiles.tsx 的「容器详情」tab。
 * 输入：GET ?projectId=；会话用户需为项目所有者。
 * 输出：SandboxInfo JSON；容器由 lib/sandbox.getSandboxInfo 查询 Docker。
 */
import { getUser, unauthorized } from '@/lib/auth';
import { listProjects } from '@/lib/projects';
import { getSandboxInfo } from '@/lib/sandbox';

export async function GET(req: Request) {
  const user = await getUser();
  if (!user) return unauthorized();
  const projectId = Number(new URL(req.url).searchParams.get('projectId'));
  if (!Number.isInteger(projectId) || projectId <= 0) {
    return Response.json({ error: '缺少或非法的 projectId' }, { status: 400 });
  }
  // 非本人项目查不到（不越权）
  const own = (await listProjects(user.id)).some((p) => p.id === projectId);
  if (!own) return Response.json({ error: '项目不存在' }, { status: 404 });
  const info = await getSandboxInfo({ userId: user.id, projectId });
  return Response.json(info);
}
