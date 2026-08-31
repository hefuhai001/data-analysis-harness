// 系统设置模块单元测试（mock 数据库）：验证默认值回退与数值/字符串类型转换
import { describe, it, expect, vi, beforeEach } from 'vitest';

const store = new Map<string, string>();
vi.mock('@/lib/db', () => ({
  db: {
    select: () => ({
      from: async () => [...store.entries()].map(([key, value]) => ({ key, value })),
    }),
  },
}));

import { getSetting, DEFAULTS } from '@/lib/settings';

describe('settings', () => {
  beforeEach(() => store.clear());

  it('returns default when missing', async () => {
    expect(await getSetting('tavilyApiKey')).toBe(DEFAULTS.tavilyApiKey);
    expect(await getSetting('containerIdleStopMinutes')).toBe(Number(DEFAULTS.containerIdleStopMinutes));
  });

  it('returns stored value as number when numeric', async () => {
    store.set('containerIdleStopMinutes', '30');
    expect(await getSetting('containerIdleStopMinutes')).toBe(30);
  });

  it('returns stored non-numeric string as-is', async () => {
    store.set('tavilyApiKey', 'tvly-abc123');
    expect(await getSetting('tavilyApiKey')).toBe('tvly-abc123');
  });
});
