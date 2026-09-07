/**
 * 作用：管理端单个 skill 接口，编辑内容 / 启停 / 删除。
 * 位置：components/AdminSkills.tsx。
 * 输入：路径参数 id；PATCH JSON { description?, content?, enabled?, scripts? }。
 * 输出：{ ok: true }；非管理员 403，参数错误 400。
 */
import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { skills } from '@/lib/db/schema';
import { requireAdmin, forbidden } from '@/lib/admin';

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, ctx: Ctx) {
  if (!(await requireAdmin())) return forbidden();
  const { id } = await ctx.params;
  const idNum = Number(id);
  if (!Number.isInteger(idNum) || idNum <= 0) return Response.json({ error: '参数错误' }, { status: 400 });
  const b = await req.json().catch(() => null);
  if (!b) return Response.json({ error: '参数错误' }, { status: 400 });
  const patch: Record<string, unknown> = { updatedAt: new Date() };
  if (typeof b.description === 'string') patch.description = b.description;
  if (typeof b.content === 'string') patch.content = b.content;
  if (typeof b.enabled === 'boolean') patch.enabled = b.enabled;
  if (b.scripts && typeof b.scripts === 'object' && !Array.isArray(b.scripts)) {
    const scripts: Record<string, string> = {};
    for (const [k, v] of Object.entries(b.scripts)) {
      if (typeof v === 'string') scripts[k] = v;
    }
    patch.scripts = scripts;
  }
  await db.update(skills).set(patch).where(eq(skills.id, idNum));
  return Response.json({ ok: true });
}

export async function DELETE(_req: Request, ctx: Ctx) {
  if (!(await requireAdmin())) return forbidden();
  const { id } = await ctx.params;
  const idNum = Number(id);
  if (!Number.isInteger(idNum) || idNum <= 0) return Response.json({ error: '参数错误' }, { status: 400 });
  await db.delete(skills).where(eq(skills.id, idNum));
  return Response.json({ ok: true });
}
