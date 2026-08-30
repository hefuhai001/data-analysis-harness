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
  const b = await req.json();
  if (b.disabled !== undefined) {
    await db.update(users).set({ disabled: !!b.disabled }).where(eq(users.id, Number(id)));
  }
  if (b.addBalance !== undefined) await addBalance(Number(id), String(b.addBalance));
  if (b.subtractBalance !== undefined) {
    const ok = await deductBalance(Number(id), String(b.subtractBalance));
    if (!ok) return Response.json({ error: '余额不足无法扣减' }, { status: 400 });
  }
  return Response.json({ ok: true });
}
