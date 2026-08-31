// 项目文件下载接口：路径为 /api/files/<projectId>/<相对路径>，图片内联预览、其余以附件下载
// 用户可访问自己项目的文件；管理员可访问任意用户的文件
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
