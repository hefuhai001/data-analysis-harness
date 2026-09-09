/**
 * 作用：项目文件下载/预览接口，路径为 /api/files/<projectId>/<相对路径>；
 *       图片类内联预览、其余以附件下载；本人或管理员可访问（防目录穿越）。
 *       数据源由存储驱动决定（本地盘或 MinIO），相对路径即项目目录内的 key。
 * 位置：Markdown.tsx / MessageParts.tsx 渲染 AI 给出的文件链接（如 ![x](/api/files/1/a.png)）。
 * 输入：路径参数 path[0]=projectId，其余为容器内相对路径。
 * 输出：文件流 Response（带 Content-Type/Disposition）；非法路径 400，不存在 404，越权 403。
 */
import path from 'node:path';
import { getUser, unauthorized } from '@/lib/auth';
import { getProjectById } from '@/lib/projects';
import { getStorage } from '@/lib/storage';

const MIME: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.pdf': 'application/pdf',
};

export async function GET(_req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const user = await getUser();
  if (!user) return unauthorized();
  const { path: parts } = await params;
  const projectId = Number(parts[0]);
  if (!Number.isInteger(projectId) || projectId <= 0 || parts.length < 2) {
    return Response.json({ error: '非法路径' }, { status: 400 });
  }
  const project = await getProjectById(projectId);
  if (!project) return Response.json({ error: '项目不存在' }, { status: 404 });
  const isOwner = project.userId === user.id;
  if (!isOwner && user.role !== 'admin') {
    return Response.json({ error: '无权访问' }, { status: 403 });
  }
  // 防目录穿越：相对路径每段不得为 .. 且不含路径分隔符异常
  const rel = parts.slice(1).map(decodeURIComponent);
  if (rel.some((seg) => seg === '..' || seg.includes('/') || seg.includes('\\') || seg === '')) {
    return Response.json({ error: '非法路径' }, { status: 400 });
  }
  const stream = await getStorage().getObjectStream(`u${project.userId}/p${projectId}/${rel.join('/')}`);
  if (!stream) {
    return Response.json({ error: '文件不存在' }, { status: 404 });
  }
  const ext = path.extname(rel[rel.length - 1]).toLowerCase();
  const inline = ext in MIME;
  const filename = rel[rel.length - 1];
  return new Response(stream, {
    headers: {
      'Content-Type': inline ? MIME[ext] : 'application/octet-stream',
      'Content-Disposition': `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(filename)}`,
    },
  });
}
