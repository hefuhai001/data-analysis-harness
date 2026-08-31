// 系统设置模块：键值配置的默认值定义与读写（数值自动转换、插入或更新）
import { db } from '@/lib/db';
import { settings } from '@/lib/db/schema';

export const DEFAULTS: Record<string, string> = {
  defaultModelId: '',
  tavilyApiKey: '',
  epayGateway: '',
  epayPid: '',
  epayKey: '',
  containerIdleStopMinutes: '10',
  commandTimeoutSeconds: '60',
  uploadLimitMb: '50',
  maxSubagentsPerMessage: '10',
};

export async function getSettingRaw(key: string): Promise<string | null> {
  const rows = await db.select().from(settings);
  return rows.find((r) => r.key === key)?.value ?? null;
}

export async function getSetting(key: string): Promise<string | number> {
  const raw = (await getSettingRaw(key)) ?? DEFAULTS[key] ?? '';
  const n = Number(raw);
  return raw !== '' && !Number.isNaN(n) ? n : raw;
}

export async function setSetting(key: string, value: string) {
  await db.insert(settings).values({ key, value })
    .onDuplicateKeyUpdate({ set: { value } });
}

export async function getAllSettings(): Promise<Record<string, string>> {
  const rows = await db.select().from(settings);
  const out = { ...DEFAULTS };
  for (const r of rows) out[r.key] = r.value;
  return out;
}
