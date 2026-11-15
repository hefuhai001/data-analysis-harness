// 计费模块单元测试：费用计算、余额扣减/充值、用量结算（mock 数据库）
import { describe, it, expect, vi, beforeEach } from 'vitest';

const dbState = {
  updateAffected: 1,
  updateSets: [] as Array<Record<string, unknown>>,
  inserts: [] as Array<Record<string, unknown>>,
  transactionRan: 0,
  txAffected: 1,
  txInserts: [] as Array<Record<string, unknown>>,
};

vi.mock('@/lib/db', () => ({
  db: {
    update: () => ({
      set: (values: Record<string, unknown>) => {
        dbState.updateSets.push(values);
        return { where: async () => [{ affectedRows: dbState.updateAffected }] };
      },
    }),
    insert: () => ({
      values: async (row: Record<string, unknown>) => { dbState.inserts.push(row); },
    }),
    transaction: async (fn: (tx: unknown) => Promise<void>) => {
      dbState.transactionRan += 1;
      const tx = {
        update: () => ({
          set: (values: Record<string, unknown>) => {
            dbState.updateSets.push(values);
            const p = Promise.resolve([{ affectedRows: dbState.txAffected }]) as Promise<unknown[]> & Record<string, unknown>;
            p.then = Promise.resolve([{ affectedRows: dbState.txAffected }]).then.bind(Promise.resolve([{ affectedRows: dbState.txAffected }]));
            return { where: () => p };
          },
        }),
        insert: () => ({
          values: async (row: Record<string, unknown>) => { dbState.txInserts.push(row); },
        }),
      };
      await fn(tx);
    },
  },
}));

vi.mock('@/lib/db/schema', () => ({
  users: { id: 'users.id', balance: 'users.balance' },
  usageRecords: 'usage_records',
}));

import {
  calcCost, InsufficientBalanceError, deductBalance, addBalance, settleUsage, PENDING_EXPIRE_MS,
} from '@/lib/billing';

describe('calcCost', () => {
  it('computes cost from tokens and per-million prices', () => {
    expect(calcCost(1_000_000, 500_000, '2', '8')).toBe('6.000000');
  });
  it('handles zero tokens', () => {
    expect(calcCost(0, 0, '2', '8')).toBe('0.000000');
  });
  it('rounds sub-0.0000005 costs to zero', () => {
    expect(calcCost(333, 0, '0.001', '0')).toBe('0.000000');
  });
  it('formats to 6 decimals', () => {
    expect(calcCost(1, 1, '1', '1')).toBe('0.000002');
    expect(calcCost(123_456, 654_321, '3.5', '10.25')).toMatch(/^\d+\.\d{6}$/);
  });
  it('InsufficientBalanceError has the expected message', () => {
    const e = new InsufficientBalanceError();
    expect(e.message).toBe('余额不足，请充值');
    expect(e).toBeInstanceOf(Error);
  });
  it('PENDING_EXPIRE_MS 为 2 小时', () => {
    expect(PENDING_EXPIRE_MS).toBe(2 * 60 * 60 * 1000);
  });
});

describe('deductBalance', () => {
  beforeEach(() => {
    dbState.updateAffected = 1;
    dbState.updateSets.length = 0;
  });

  it('零额扣减恒返回 true 且不访问数据库', async () => {
    expect(await deductBalance(1, '0')).toBe(true);
    expect(dbState.updateSets).toHaveLength(0);
  });

  it('余额充足返回 true', async () => {
    expect(await deductBalance(1, '1.5')).toBe(true);
    expect(dbState.updateSets[0]).toHaveProperty('balance');
  });

  it('余额不足（affectedRows=0）返回 false', async () => {
    dbState.updateAffected = 0;
    expect(await deductBalance(1, '1.5')).toBe(false);
  });
});

describe('addBalance', () => {
  beforeEach(() => { dbState.updateSets.length = 0; });

  it('累加余额并写入 SQL 表达式', async () => {
    await addBalance(1, '10.00');
    expect(dbState.updateSets[0]).toHaveProperty('balance');
  });
});

describe('settleUsage', () => {
  beforeEach(() => {
    dbState.inserts.length = 0;
    dbState.txInserts.length = 0;
    dbState.transactionRan = 0;
    dbState.txAffected = 1;
    dbState.updateSets.length = 0;
  });

  const base = {
    userId: 1, conversationId: 2, modelId: 3,
    inputTokens: 0, outputTokens: 0, inputPrice: '1', outputPrice: '1',
  };

  it('零费用时直接记明细、不开事务', async () => {
    await settleUsage(base);
    expect(dbState.transactionRan).toBe(0);
    expect(dbState.inserts[0]).toMatchObject({ userId: 1, cost: '0.000000' });
  });

  it('有费用时事务内扣款并记明细', async () => {
    await settleUsage({ ...base, inputTokens: 1_000_000 });
    expect(dbState.transactionRan).toBe(1);
    expect(dbState.txInserts[0]).toMatchObject({ userId: 1, inputTokens: 1_000_000, cost: '1.000000' });
  });

  it('余额不足时抛 InsufficientBalanceError 且不记明细', async () => {
    dbState.txAffected = 0;
    await expect(settleUsage({ ...base, inputTokens: 1_000_000 }))
      .rejects.toBeInstanceOf(InsufficientBalanceError);
    expect(dbState.txInserts).toHaveLength(0);
  });
});
