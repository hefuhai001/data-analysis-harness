import { and, eq, gte, sql } from 'drizzle-orm';
import { db } from '@/lib/db';
import { usageRecords, users } from '@/lib/db/schema';

export class InsufficientBalanceError extends Error {
  constructor() { super('余额不足，请充值'); }
}

/** 返回固定 6 位小数字符串，避免浮点误差 */
export function calcCost(
  inputTokens: number, outputTokens: number,
  inputPrice: string, outputPrice: string,
): string {
  const cost = (inputTokens / 1e6) * Number(inputPrice) + (outputTokens / 1e6) * Number(outputPrice);
  return cost.toFixed(6);
}

/** 原子扣减；余额不足返回 false */
export async function deductBalance(userId: number, amount: string): Promise<boolean> {
  const [header] = await db.update(users)
    .set({ balance: sql`${users.balance} - ${amount}` })
    .where(and(eq(users.id, userId), gte(users.balance, amount)));
  return header.affectedRows > 0;
}

export async function addBalance(userId: number, amount: string) {
  await db.update(users)
    .set({ balance: sql`${users.balance} + ${amount}` })
    .where(eq(users.id, userId));
}

export async function settleUsage(input: {
  userId: number; conversationId: number | null; modelId: number | null;
  inputTokens: number; outputTokens: number; inputPrice: string; outputPrice: string;
}) {
  const cost = calcCost(input.inputTokens, input.outputTokens, input.inputPrice, input.outputPrice);
  const ok = await deductBalance(input.userId, cost);
  if (!ok) throw new InsufficientBalanceError();
  await db.insert(usageRecords).values({
    userId: input.userId, conversationId: input.conversationId, modelId: input.modelId,
    inputTokens: input.inputTokens, outputTokens: input.outputTokens, cost,
  });
}
