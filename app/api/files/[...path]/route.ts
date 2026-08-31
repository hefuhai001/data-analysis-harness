// 用户沙箱文件下载接口：按相对路径读取用户数据目录中的文件，图片内联预览、其余以附件下载
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import { getUser, unauthorized } from '@/lib/auth';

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
  const base = path.resolve(process.env.DATA_DIR ?? './data', String(user.id));
  const target = path.resolve(base, ...parts.map(decodeURIComponent));
  // 防目录穿越：必须仍在用户数据目录内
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
