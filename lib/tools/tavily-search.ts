/**
 * 作用：tavily_search 工具，调用 Tavily API 联网搜索资料。
 * 位置：lib/tools/subagent.ts（子代理工具集）。
 * 输入：{ query（搜索关键词） }；API key 取自 settings。
 * 输出：编号的结果摘要字符串（标题 + 链接 + 内容片段），失败时返回错误提示文本。
 */
import { tool } from 'ai';
import { z } from 'zod';
import { getSettingRaw } from '@/lib/settings';

async function tavilySearch(query: string): Promise<string> {
  const key = String(await getSettingRaw('tavilyApiKey') ?? '');
  if (!key) return '管理员未配置搜索 key，无法联网搜索。请尝试其他途径。';
  const res = await fetch('https://api.tavily.com/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ api_key: key, query, max_results: 5 }),
  });
  if (!res.ok) return `搜索失败（HTTP ${res.status}）`;
  const data = (await res.json()) as { results?: { title: string; url: string; content: string }[] };
  return (data.results ?? [])
    .map((r, i) => `${i + 1}. ${r.title}\n${r.url}\n${r.content.slice(0, 300)}`)
    .join('\n\n') || '无搜索结果';
}

export const tavilySearchTool = () =>
  tool({
    description: '联网搜索资料',
    inputSchema: z.object({ query: z.string().describe('搜索关键词') }),
    execute: ({ query }) => tavilySearch(query),
  });
