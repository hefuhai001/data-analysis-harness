/**
 * 作用：管理端系统设置接口，读取或更新 Tavily、易支付、沙箱等系统参数。
 * 位置：components/AdminSettings.tsx。
 * 输入：GET 无参；PATCH JSON 含 EDITABLE 白名单中的键。
 * 输出：GET→全部设置 Record<string,string>；PATCH→{ ok: true }；非管理员 403。
 */
import { requireAdmin, forbidden } from '@/lib/admin';
import { getAllSettings, setSetting } from '@/lib/settings';

const EDITABLE = ['tavilyApiKey', 'epayGateway', 'epayPid', 'epayKey',
  'containerIdleStopMinutes', 'commandTimeoutSeconds', 'uploadLimitMb', 'maxSubagentsPerMessage'];

export async function GET() {
  if (!(await requireAdmin())) return forbidden();
  return Response.json(await getAllSettings());
}

export async function PATCH(req: Request) {
  if (!(await requireAdmin())) return forbidden();
  const body = await req.json().catch(() => null);
  if (!body) return Response.json({ error: '参数错误' }, { status: 400 });
  for (const k of EDITABLE) {
    if (body[k] !== undefined) await setSetting(k, String(body[k]));
  }
  return Response.json({ ok: true });
}
