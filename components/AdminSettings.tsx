/**
 * 作用：管理后台全局设置表单，编辑并保存 Tavily、易支付、容器与限额等平台配置。
 * 位置：app/admin/settings/page.tsx。
 * 输入：无 props；读写 GET/PATCH /api/admin/settings。
 * 输出：设置项表单 JSX，保存后显示成功提示。
 */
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

const inputCls = 'w-full rounded-md border border-border bg-input-bg px-3 py-2 text-sm placeholder:text-muted transition-colors duration-150 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/40';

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
      <h1 className="text-2xl font-semibold tracking-tight">全局设置</h1>
      <p className="mt-1 text-sm text-muted">平台级配置：Tavily、易支付、容器与各类限额</p>

      <div className="mt-6 max-w-2xl rounded-lg border border-border bg-card">
        <div className="border-b border-border px-6 py-4 font-medium">系统参数</div>
        <div className="p-6">
          <div className="flex flex-col gap-4 text-sm">
            {FIELDS.map((f) => (
              <label key={f.key} className="flex flex-col gap-1.5">
                <span className="text-muted">{f.label}</span>
                <input className={inputCls} value={values[f.key] ?? ''}
                  onChange={(e) => setValues({ ...values, [f.key]: e.target.value })} />
              </label>
            ))}
          </div>
          <div className="mt-6 border-t border-border pt-4">
            <button onClick={save} className="rounded-md bg-foreground px-4 py-2 text-sm font-medium text-background transition-opacity duration-150 hover:opacity-90">
              {saved ? '已保存 ✓' : '保存'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
