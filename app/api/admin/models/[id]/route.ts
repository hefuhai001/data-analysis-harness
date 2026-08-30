import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { models } from '@/lib/db/schema';
import { requireAdmin, forbidden } from '@/lib/admin';
import { setSetting } from '@/lib/settings';

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, ctx: Ctx) {
  if (!(await requireAdmin())) return forbidden();
  const { id } = await ctx.params;
  const b = await req.json();
  const patch: Record<string, unknown> = {};
  for (const k of ['name', 'displayName', 'baseUrl', 'apiKey', 'enabled'] as const) {
    if (b[k] !== undefined) patch[k] = b[k];
  }
  if (b.inputPrice !== undefined) patch.inputPrice = String(b.inputPrice);
  if (b.outputPrice !== undefined) patch.outputPrice = String(b.outputPrice);
  await db.update(models).set(patch).where(eq(models.id, Number(id)));
  if (b.isDefault) await setSetting('defaultModelId', id);
  return Response.json({ ok: true });
}

export async function DELETE(_req: Request, ctx: Ctx) {
  if (!(await requireAdmin())) return forbidden();
  const { id } = await ctx.params;
  await db.delete(models).where(eq(models.id, Number(id)));
  return Response.json({ ok: true });
}
