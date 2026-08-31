// 文件上传接口：接收用户上传的文件，按系统设置限制大小后保存到用户数据目录
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { getUser, unauthorized } from '@/lib/auth';
import { getSetting } from '@/lib/settings';

export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return unauthorized();
  const form = await req.formData().catch(() => null);
  if (!form) return Response.json({ error: '请求格式错误' }, { status: 400 });
  const file = form.get('file');
  if (!(file instanceof File)) return Response.json({ error: '缺少文件' }, { status: 400 });
  const parsed = Number(await getSetting('uploadLimitMb'));
  const limitMb = Number.isFinite(parsed) && parsed > 0 ? parsed : 50;
  if (file.size > limitMb * 1024 * 1024) {
    return Response.json({ error: `文件超过 ${limitMb}MB 限制` }, { status: 413 });
  }
  const dir = path.resolve(process.env.DATA_DIR ?? './data', String(user.id));
  await mkdir(dir, { recursive: true });
  const safe = file.name.replace(/[^\w.\-\u4e00-\u9fa5]/g, '_');
  const dest = path.join(dir, `${Date.now()}-${safe}`);
  await writeFile(dest, Buffer.from(await file.arrayBuffer()));
  return Response.json({ ok: true, filename: path.basename(dest) });
}
