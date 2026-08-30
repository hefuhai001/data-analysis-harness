import { describe, it, expect } from 'vitest';
import { headTail } from '@/lib/sandbox';

describe('headTail', () => {
  it('returns short output untouched', () => {
    expect(headTail('abc')).toBe('abc');
  });
  it('truncates long output keeping head and tail', () => {
    const out = 'a'.repeat(5000) + 'MIDDLE' + 'b'.repeat(5000);
    const res = headTail(out, 4000);
    expect(res.startsWith('aaaa')).toBe(true);
    expect(res.endsWith('bbbb')).toBe(true);
    expect(res).toContain('省略');
    expect(res.length).toBeLessThan(9000);
  });
});
