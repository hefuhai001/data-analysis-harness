/**
 * 作用：管理端调整单个用户：加/减余额、启用/禁用账号（不能禁用自己）。
 * 位置：components/AdminUsers.tsx。
 * 输入：路径参数 id；PATCH JSON { addBalance?, subtractBalance?, disabled? }。
 * 输出：{ ok: true }；金额无效或扣减超额/禁用自己 400，非管理员 403。
 */
import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { users } from '@/lib/db/schema';
import { requireAdmin, forbidden } from '@/lib/admin';
import { addBalance, deductBalance } from '@/lib/billing';

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, ctx: Ctx) {
  const admin = await requireAdmin();
  if (!admin) return forbidden();
  const { id } = await ctx.params;
  const idNum = Number(id);
  if (!Number.isInteger(idNum) || idNum <= 0) return Response.json({ error: '参数错误' }, { status: 400 });
  const b = await req.json().catch(() => null);
  if (!b) return Response.json({ error: '参数错误' }, { status: 400 });
  const add = Number(b.addBalance);
  if (b.addBalance !== undefined && (!Number.isFinite(add) || add <= 0)) {
    return Response.json({ error: '金额无效' }, { status: 400 });
  }
  const sub = Number(b.subtractBalance);
  if (b.subtractBalance !== undefined && (!Number.isFinite(sub) || sub <= 0)) {
    return Response.json({ error: '金额无效' }, { status: 400 });
  }
  if (b.disabled !== undefined) {
    if (idNum === admin.id) return Response.json({ error: '不能禁用自己' }, { status: 400 });
    await db.update(users).set({ disabled: !!b.disabled }).where(eq(users.id, idNum));
  }
  if (b.addBalance !== undefined) await addBalance(idNum, String(add));
  if (b.subtractBalance !== undefined) {
    const ok = await deductBalance(idNum, String(sub));
    if (!ok) return Response.json({ error: '余额不足无法扣减' }, { status: 400 });
  }
  return Response.json({ ok: true });
}
