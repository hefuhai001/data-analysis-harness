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
  const body = await req.json();
  for (const k of EDITABLE) {
    if (body[k] !== undefined) await setSetting(k, String(body[k]));
  }
  return Response.json({ ok: true });
}
