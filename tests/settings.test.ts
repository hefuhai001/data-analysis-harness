// 系统设置模块单元测试（mock 数据库）：验证默认值回退与数值/字符串类型转换
import { describe, it, expect, vi, beforeEach } from 'vitest';

const store = new Map<string, string>();
const upsert = vi.fn(async (row: { key: string; value: string }) => {
  store.set(row.key, row.value);
});
vi.mock('@/lib/db', () => ({
  db: {
    select: () => ({
      from: async () => [...store.entries()].map(([key, value]) => ({ key, value })),
    }),
    insert: () => ({
      values: (row: { key: string; value: string }) => ({
        onDuplicateKeyUpdate: () => upsert(row),
      }),
    }),
  },
}));

import {
  getSetting, getSettingRaw, setSetting, getAllSettings, DEFAULTS,
} from '@/lib/settings';

describe('settings', () => {
  beforeEach(() => {
    store.clear();
    upsert.mockClear();
  });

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

  it('未知 key 且无默认值时返回空串', async () => {
    expect(await getSetting('not-registered-key')).toBe('');
  });

  it('getSettingRaw 未配置返回 null，已配置返回值', async () => {
    expect(await getSettingRaw('epayPid')).toBeNull();
    store.set('epayPid', '1001');
    expect(await getSettingRaw('epayPid')).toBe('1001');
  });

  it('数值字符串 "0" 转成数字 0 而非回退', async () => {
    store.set('maxSubagentsPerMessage', '0');
    expect(await getSetting('maxSubagentsPerMessage')).toBe(0);
  });

  it('setSetting 写入后能被读取', async () => {
    await setSetting('uploadLimitMb', '80');
    expect(upsert).toHaveBeenCalledWith({ key: 'uploadLimitMb', value: '80' });
    expect(await getSetting('uploadLimitMb')).toBe(80);
  });

  it('getAllSettings 合并默认值与被覆盖值', async () => {
    store.set('epayGateway', 'https://pay.example.com');
    const all = await getAllSettings();
    expect(all.epayGateway).toBe('https://pay.example.com');
    expect(all.containerIdleStopMinutes).toBe('10');
    expect(Object.keys(all)).toEqual(expect.arrayContaining(Object.keys(DEFAULTS)));
  });
});
