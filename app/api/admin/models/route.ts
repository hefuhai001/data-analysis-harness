// 管理端模型接口：获取全部模型列表、新增模型（可设为默认模型）
import { desc } from 'drizzle-orm';
import { db } from '@/lib/db';
import { models } from '@/lib/db/schema';
import { requireAdmin, forbidden } from '@/lib/admin';
import { setSetting } from '@/lib/settings';

export async function GET() {
  if (!(await requireAdmin())) return forbidden();
  const rows = await db.select().from(models).orderBy(desc(models.id));
  return Response.json(rows);
}

export async function POST(req: Request) {
  if (!(await requireAdmin())) return forbidden();
  const b = await req.json().catch(() => null);
  if (!b || b.name === undefined || b.baseUrl === undefined || b.apiKey === undefined) {
    return Response.json({ error: '参数错误' }, { status: 400 });
  }
  const [row] = await db.insert(models).values({
    name: b.name, displayName: b.displayName ?? b.name,
    baseUrl: b.baseUrl, apiKey: b.apiKey,
    inputPrice: String(b.inputPrice ?? 0), outputPrice: String(b.outputPrice ?? 0),
    enabled: b.enabled ?? true,
  }).$returningId();
  if (b.isDefault) await setSetting('defaultModelId', String(row.id));
  return Response.json({ ok: true, id: row.id });
}
