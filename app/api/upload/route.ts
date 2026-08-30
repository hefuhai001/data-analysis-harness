import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { getUser, unauthorized } from '@/lib/auth';
import { getSetting } from '@/lib/settings';

export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return unauthorized();
  const form = await req.formData();
  const file = form.get('file') as File | null;
  if (!file) return Response.json({ error: '缺少文件' }, { status: 400 });
  const limitMb = Number(await getSetting('uploadLimitMb'));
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
