/**
 * 作用：管理端单个模型接口，修改配置或删除模型。
 * 位置：components/AdminModels.tsx（编辑/删除/设为默认）。
 * 输入：路径参数 id；PATCH JSON { name?, displayName?, baseUrl?, apiKey?, inputPrice?, outputPrice?, enabled?, isDefault? }。
 * 输出：{ ok: true }；非管理员 403，参数错误 400。
 */
import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { models } from '@/lib/db/schema';
import { requireAdmin, forbidden } from '@/lib/admin';
import { setSetting } from '@/lib/settings';

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, ctx: Ctx) {
  if (!(await requireAdmin())) return forbidden();
  const { id } = await ctx.params;
  const idNum = Number(id);
  if (!Number.isInteger(idNum) || idNum <= 0) return Response.json({ error: '参数错误' }, { status: 400 });
  const b = await req.json().catch(() => null);
  if (!b) return Response.json({ error: '参数错误' }, { status: 400 });
  const patch: Record<string, unknown> = {};
  for (const k of ['name', 'displayName', 'baseUrl', 'enabled'] as const) {
    if (b[k] !== undefined) patch[k] = b[k];
  }
  // apiKey 传空串表示保持不变，防止误清空
  if (b.apiKey) patch.apiKey = String(b.apiKey);
  if (b.inputPrice !== undefined) patch.inputPrice = String(b.inputPrice);
  if (b.outputPrice !== undefined) patch.outputPrice = String(b.outputPrice);
  if (Object.keys(patch).length > 0) {
    await db.update(models).set(patch).where(eq(models.id, idNum));
  }
  if (b.isDefault) await setSetting('defaultModelId', String(idNum));
  return Response.json({ ok: true });
}

export async function DELETE(_req: Request, ctx: Ctx) {
  if (!(await requireAdmin())) return forbidden();
  const { id } = await ctx.params;
  const idNum = Number(id);
  if (!Number.isInteger(idNum) || idNum <= 0) return Response.json({ error: '参数错误' }, { status: 400 });
  await db.delete(models).where(eq(models.id, idNum));
  return Response.json({ ok: true });
}
