/**
 * 作用：文件上传接口，按后台 uploadLimitMb 限制大小后保存到所属项目的数据目录。
 * 位置：components/ProjectFiles.tsx、components/ChatClient.tsx（上传数据文件）。
 * 输入：multipart/form-data，字段 file（文件）与 projectId。
 * 输出：{ ok: true, filename }；超限 413，缺文件/非法项目 400，未登录 401。
 */
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { getUser, unauthorized } from '@/lib/auth';
import { getSetting } from '@/lib/settings';
import { getOwnedProject } from '@/lib/projects';
import { userDir } from '@/lib/resources';

export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return unauthorized();
  const form = await req.formData().catch(() => null);
  if (!form) return Response.json({ error: '请求格式错误' }, { status: 400 });
  const file = form.get('file');
  if (!(file instanceof File)) return Response.json({ error: '缺少文件' }, { status: 400 });
  const projectId = Number(form.get('projectId'));
  if (!Number.isInteger(projectId) || projectId <= 0 || !await getOwnedProject(user.id, projectId)) {
    return Response.json({ error: '缺少或非法 projectId' }, { status: 400 });
  }
  const parsed = Number(await getSetting('uploadLimitMb'));
  const limitMb = Number.isFinite(parsed) && parsed > 0 ? parsed : 50;
  if (file.size > limitMb * 1024 * 1024) {
    return Response.json({ error: `文件超过 ${limitMb}MB 限制` }, { status: 413 });
  }
  const dir = path.join(userDir(user.id), String(projectId));
  await mkdir(dir, { recursive: true });
  const safe = file.name.replace(/[^\w.\-\u4e00-\u9fa5]/g, '_');
  const dest = path.join(dir, `${Date.now()}-${safe}`);
  await writeFile(dest, Buffer.from(await file.arrayBuffer()));
  return Response.json({ ok: true, filename: path.basename(dest) });
}
