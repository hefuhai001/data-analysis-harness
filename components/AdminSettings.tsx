// 管理后台-全局设置组件：编辑并保存 Tavily、易支付、容器与各类限额等平台级配置
'use client';

import { useEffect, useState } from 'react';

const FIELDS: { key: string; label: string }[] = [
  { key: 'tavilyApiKey', label: 'Tavily API Key' },
  { key: 'epayGateway', label: '易支付网关（https://…）' },
  { key: 'epayPid', label: '易支付 PID' },
  { key: 'epayKey', label: '易支付密钥' },
  { key: 'containerIdleStopMinutes', label: '容器空闲停止（分钟）' },
  { key: 'commandTimeoutSeconds', label: '命令超时（秒）' },
  { key: 'uploadLimitMb', label: '上传大小限制（MB）' },
  { key: 'maxSubagentsPerMessage', label: '每条消息子代理上限' },
];

export default function AdminSettings() {
  const [values, setValues] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);

  useEffect(() => { fetch('/api/admin/settings').then((r) => r.json()).then(setValues); }, []);

  async function save() {
    await fetch('/api/admin/settings', {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(values),
    });
    setSaved(true); setTimeout(() => setSaved(false), 1500);
  }

  return (
    <div>
      <h1 className="text-xl font-semibold">全局设置</h1>
      <div className="mt-4 flex max-w-md flex-col gap-3 text-sm">
        {FIELDS.map((f) => (
          <label key={f.key} className="flex flex-col gap-1">
            <span className="text-zinc-500">{f.label}</span>
            <input className="rounded border px-2 py-1.5" value={values[f.key] ?? ''}
              onChange={(e) => setValues({ ...values, [f.key]: e.target.value })} />
          </label>
        ))}
        <button onClick={save} className="rounded bg-black px-4 py-2 text-white dark:bg-white dark:text-black">
          {saved ? '已保存 ✓' : '保存'}
        </button>
      </div>
    </div>
  );
}
