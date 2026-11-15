// 工具层单元测试：use_skill 加载与脚本写入、tavily_search 联网搜索分支
import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { ToolContext } from '@/lib/tools/types';

const getSkill = vi.fn();
const writeSkillFiles = vi.fn();
const getSettingRaw = vi.fn();

vi.mock('@/lib/skills', () => ({ getSkill: (name: string) => getSkill(name) }));
vi.mock('@/lib/sandbox', () => ({
  writeSkillFiles: (...args: unknown[]) => writeSkillFiles(...args),
}));
vi.mock('@/lib/settings', () => ({
  getSettingRaw: (key: string) => getSettingRaw(key),
}));

import { loadSkillTool } from '@/lib/tools/use-skill';
import { tavilySearchTool } from '@/lib/tools/tavily-search';

type ExecTool<Input> = { execute: (input: Input, opts?: unknown) => Promise<Record<string, unknown>> };

function makeCtx(): ToolContext {
  return {
    userId: 1,
    projectId: 2,
    conversationId: 3,
    model: { id: 1, name: 'm', displayName: 'M', baseUrl: '', apiKey: '', inputPrice: '0', outputPrice: '0', enabled: true, createdAt: new Date() },
    insufficient: { value: false },
    subagentCount: { value: 0 },
  };
}

const loadSkill = (ctx = makeCtx()) =>
  loadSkillTool(ctx) as unknown as ExecTool<{ name: string }>;

describe('use_skill 工具', () => {
  beforeEach(() => {
    getSkill.mockReset();
    writeSkillFiles.mockReset();
  });

  it('skill 不存在时返回提示', async () => {
    getSkill.mockResolvedValue(null);
    const res = await loadSkill().execute({ name: 'nope' });
    expect(res.result).toContain('不存在或未启用');
    expect(writeSkillFiles).not.toHaveBeenCalled();
  });

  it('skill 未启用时返回提示', async () => {
    getSkill.mockResolvedValue({ name: 'x', enabled: false, content: '', scripts: {} });
    const res = await loadSkill().execute({ name: 'x' });
    expect(res.result).toContain('不存在或未启用');
  });

  it('有脚本时写入沙箱并列出脚本清单', async () => {
    getSkill.mockResolvedValue({
      name: 'csv-profiler', enabled: true, content: '# 说明',
      scripts: { 'a.py': 'print(1)', 'b.sh': 'echo 1' },
    });
    writeSkillFiles.mockResolvedValue('/data/.skills/csv-profiler');
    const res = await loadSkill().execute({ name: 'csv-profiler' });
    expect(writeSkillFiles).toHaveBeenCalledWith(
      { userId: 1, projectId: 2 }, 'csv-profiler', { 'a.py': 'print(1)', 'b.sh': 'echo 1' },
    );
    expect(res.result).toContain('脚本已写入沙箱 /data/.skills/csv-profiler');
    expect(res.result).toContain('a.py、b.sh');
    expect(res.result).toContain('# 说明');
  });

  it('无脚本时提示本 skill 无脚本', async () => {
    getSkill.mockResolvedValue({ name: 'plain', enabled: true, content: '# 说明', scripts: {} });
    writeSkillFiles.mockResolvedValue('/data/.skills/plain');
    const res = await loadSkill().execute({ name: 'plain' });
    expect(res.result).toContain('本 skill 无脚本');
  });

  it('scripts 为 null 时按空对象处理', async () => {
    getSkill.mockResolvedValue({ name: 'nullish', enabled: true, content: 'c', scripts: null });
    writeSkillFiles.mockResolvedValue('/data/.skills/nullish');
    const res = await loadSkill().execute({ name: 'nullish' });
    expect(writeSkillFiles).toHaveBeenCalledWith(expect.anything(), 'nullish', {});
    expect(res.result).toContain('本 skill 无脚本');
  });

  it('写入沙箱失败时返回错误说明但仍返回正文', async () => {
    getSkill.mockResolvedValue({ name: 'bad', enabled: true, content: '# 正文', scripts: { 'a.py': 'x' } });
    writeSkillFiles.mockRejectedValue(new Error('docker down'));
    const res = await loadSkill().execute({ name: 'bad' });
    expect(res.result).toContain('脚本写入沙箱失败：docker down');
    expect(res.result).toContain('# 正文');
  });
});

describe('tavily_search 工具', () => {
  const tool = () => tavilySearchTool() as unknown as ExecTool<{ query: string }>;
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    getSettingRaw.mockReset();
    globalThis.fetch = originalFetch;
  });

  it('未配置 key 时返回提示且不发起请求', async () => {
    getSettingRaw.mockResolvedValue(null);
    const spy = vi.fn();
    globalThis.fetch = spy as unknown as typeof fetch;
    const res = await tool().execute({ query: 'x' });
    expect(res).toContain('未配置搜索 key');
    expect(spy).not.toHaveBeenCalled();
  });

  it('格式化搜索结果为编号列表并截断内容', async () => {
    getSettingRaw.mockResolvedValue('tvly-1');
    globalThis.fetch = vi.fn(async () => ({
      ok: true,
      json: async () => ({
        results: [
          { title: 'T1', url: 'https://a', content: 'c'.repeat(400) },
          { title: 'T2', url: 'https://b', content: 'short' },
        ],
      }),
    })) as unknown as typeof fetch;
    const res = (await tool().execute({ query: 'q' })) as unknown as string;
    expect(res).toContain('1. T1');
    expect(res).toContain('2. T2');
    expect(res).toContain('https://b');
    expect(res).toContain('c'.repeat(300));
    expect(res).not.toContain('c'.repeat(301));
  });

  it('HTTP 非 2xx 时返回状态码提示', async () => {
    getSettingRaw.mockResolvedValue('tvly-1');
    globalThis.fetch = vi.fn(async () => ({ ok: false, status: 429 })) as unknown as typeof fetch;
    const res = await tool().execute({ query: 'q' });
    expect(res).toContain('搜索失败（HTTP 429）');
  });

  it('结果为空时返回无搜索结果', async () => {
    getSettingRaw.mockResolvedValue('tvly-1');
    globalThis.fetch = vi.fn(async () => ({ ok: true, json: async () => ({}) })) as unknown as typeof fetch;
    const res = await tool().execute({ query: 'q' });
    expect(res).toBe('无搜索结果');
  });
});
