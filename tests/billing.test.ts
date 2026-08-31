// 计费模块单元测试：验证 token 费用计算与余额不足错误信息
import { describe, it, expect } from 'vitest';
import { calcCost, InsufficientBalanceError } from '@/lib/billing';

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
  it('InsufficientBalanceError has the expected message', () => {
    const e = new InsufficientBalanceError();
    expect(e.message).toBe('余额不足，请充值');
  });
});
