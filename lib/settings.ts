/**
 * 作用：全局键值配置的默认值定义与读写（数字串自动转 number）。
 * 位置：admin/settings 接口；agent、sandbox、tools、pay、upload 等读取配置的模块。
 * 输入：配置 key，setSetting 另需 value 字符串。
 * 输出：getSetting→string|number；getSettingRaw→string|null；getAllSettings→Record<string,string>。
 */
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
