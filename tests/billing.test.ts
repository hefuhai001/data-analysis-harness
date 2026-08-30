import { describe, it, expect } from 'vitest';
import { calcCost, InsufficientBalanceError } from '@/lib/billing';

describe('calcCost', () => {
  it('computes cost from tokens and per-million prices', () => {
    expect(calcCost(1_000_000, 500_000, '2', '8')).toBe('6.000000');
  });
  it('handles zero tokens', () => {
    expect(calcCost(0, 0, '2', '8')).toBe('0.000000');
  });
  it('throws InsufficientBalanceError sentinel exists', () => {
    expect(new InsufficientBalanceError()).toBeInstanceOf(Error);
  });
});
