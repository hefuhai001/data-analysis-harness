// 用户资源接口：列出当前用户的全部沙箱文件，支持删除指定文件
import { getUser, unauthorized } from '@/lib/auth';
import { deleteUserFile, listUserFiles } from '@/lib/resources';

export async function GET() {
  const user = await getUser();
  if (!user) return unauthorized();
  return Response.json({ files: await listUserFiles(user.id) });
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
