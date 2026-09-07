// Tavily 联网搜索工具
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
