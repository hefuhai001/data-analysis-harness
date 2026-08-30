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
  const b = await req.json();
  const [row] = await db.insert(models).values({
    name: b.name, displayName: b.displayName ?? b.name,
    baseUrl: b.baseUrl, apiKey: b.apiKey,
    inputPrice: String(b.inputPrice ?? 0), outputPrice: String(b.outputPrice ?? 0),
    enabled: b.enabled ?? true,
  }).$returningId();
  if (b.isDefault) await setSetting('defaultModelId', String(row.id));
  return Response.json({ ok: true, id: row.id });
}
