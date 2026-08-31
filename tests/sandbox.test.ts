// 沙箱输出截断单元测试：验证长输出保留头尾、中间省略且内存有界的截断逻辑
import { describe, it, expect } from 'vitest';
import { headTail, createOutputCapture } from '@/lib/sandbox';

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

describe('createOutputCapture', () => {
  it('returns short output untouched', () => {
    const capture = createOutputCapture();
    capture.write(Buffer.from('abc'));
    expect(capture.text()).toBe('abc');
  });

  it('matches headTail for long output fed via write()', () => {
    const out = 'a'.repeat(5000) + 'MIDDLE' + 'b'.repeat(5000);
    const capture = createOutputCapture();
    capture.write(Buffer.from('a'.repeat(5000)));
    capture.write(Buffer.from('MIDDLE'));
    capture.write(Buffer.from('b'.repeat(5000)));
    const res = capture.text();
    expect(res).toBe(headTail(out, 4000));
    expect(res.startsWith('aaaa')).toBe(true);
    expect(res.endsWith('bbbb')).toBe(true);
    expect(res).toContain('省略');
  });

  it('keeps output bounded when a single chunk is huge', () => {
    const capture = createOutputCapture();
    capture.write(Buffer.from('x'.repeat(200_000)));
    const res = capture.text();
    expect(res.length).toBeLessThan(8400);
    expect(res.startsWith('xxxx')).toBe(true);
    expect(res.endsWith('xxxx')).toBe(true);
    expect(res).toContain('省略');
  });

  it('handles the chunk straddling the truncation boundary', () => {
    const out = 'a'.repeat(8100) + 'b'.repeat(50);
    const capture = createOutputCapture();
    capture.write(Buffer.from('a'.repeat(8100)));
    capture.write(Buffer.from('b'.repeat(50)));
    expect(capture.text()).toBe(headTail(out, 4000));
  });

  it('accepts string chunks', () => {
    const capture = createOutputCapture();
    capture.write('hello');
    expect(capture.text()).toBe('hello');
  });
});
