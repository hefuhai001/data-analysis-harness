/**
 * 作用：项目文件下载/预览接口，路径为 /api/files/<projectId>/<相对路径>；
 *       图片类内联预览、其余以附件下载；本人或管理员可访问（防目录穿越）。
 * 位置：Markdown.tsx / MessageParts.tsx 渲染 AI 给出的文件链接（如 ![x](/api/files/1/a.png)）。
 * 输入：路径参数 path[0]=projectId，其余为容器内相对路径。
 * 输出：文件流 Response（带 Content-Type/Disposition）；非法路径 400，不存在 404，越权 403。
 */
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import { getUser, unauthorized } from '@/lib/auth';
import { getProjectById } from '@/lib/projects';
import { userDir } from '@/lib/resources';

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
  const base = path.join(userDir(project.userId), String(projectId));
  const target = path.resolve(base, ...parts.slice(1).map(decodeURIComponent));
  // 防目录穿越：必须仍在项目目录内
  if (!target.startsWith(base + path.sep)) {
    return Response.json({ error: '非法路径' }, { status: 400 });
  }
  const info = await stat(target).catch(() => null);
  if (!info?.isFile()) {
    return Response.json({ error: '文件不存在' }, { status: 404 });
  }
  const ext = path.extname(target).toLowerCase();
  const inline = ext in MIME;
  const stream = Readable.toWeb(createReadStream(target)) as ReadableStream;
  return new Response(stream, {
    headers: {
      'Content-Type': inline ? MIME[ext] : 'application/octet-stream',
      'Content-Length': String(info.size),
      'Content-Disposition': `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(path.basename(target))}`,
    },
  });
}
