// AI 工具集定义：沙箱命令执行、Tavily 联网搜索，以及主代理派发子代理的 task 工具（含用量结算）
import { generateText, stepCountIs, tool } from 'ai';
import { z } from 'zod';
import { runCommand } from '@/lib/sandbox';
import { getSetting, getSettingRaw } from '@/lib/settings';
import { buildModel, SUB_SYSTEM, type ModelRow } from '@/lib/agent';
import { InsufficientBalanceError, settleUsage } from '@/lib/billing';

export interface ToolContext {
  userId: number;
  projectId: number;
  conversationId: number;
  model: ModelRow;
  insufficient: { value: boolean };
  subagentCount: { value: number };
}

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

export function subagentTools(ctx: ToolContext) {
  return {
    run_command: tool({
      description: '在用户沙箱容器内执行 sh 命令（Debian，含 python3/pandas 与 R/Rscript，工作目录 /data）',
      inputSchema: z.object({
        command: z.string().describe('要执行的 shell 命令'),
        timeoutSeconds: z.number().optional().describe('超时秒数，默认取后台配置'),
      }),
      execute: async ({ command, timeoutSeconds }) => {
        const startedAt = Date.now();
        const r = await runCommand({ userId: ctx.userId, projectId: ctx.projectId }, command, timeoutSeconds);
        return {
          result: `exit=${r.exitCode}${r.timedOut ? '（超时中断）' : ''}\n${r.output || '（无输出）'}`,
          durationMs: Date.now() - startedAt,
        };
      },
    }),
    tavily_search: tool({
      description: '联网搜索资料',
      inputSchema: z.object({ query: z.string().describe('搜索关键词') }),
      execute: ({ query }) => tavilySearch(query),
    }),
  };
}

export function mainTools(ctx: ToolContext) {
  return {
    ...subagentTools(ctx),
    task: tool({
      description: '派发一个子代理执行独立子任务，返回其结果摘要',
      inputSchema: z.object({
        description: z.string().describe('给用户看的任务简述'),
        prompt: z.string().describe('给子代理的完整任务指令'),
      }),
      execute: async ({ description, prompt }) => {
        const startedAt = Date.now();
        const max = Number(await getSetting('maxSubagentsPerMessage'));
        if (ctx.subagentCount.value >= max) {
          return { result: '子代理数量已达上限，请直接自己完成。', durationMs: Date.now() - startedAt };
        }
        ctx.subagentCount.value++;
        const res = await generateText({
          model: buildModel(ctx.model),
          system: SUB_SYSTEM,
          prompt,
          tools: subagentTools(ctx),
          stopWhen: stepCountIs(15),
          onStepFinish: async (step) => {
            const { usage } = step;
            if (!usage) return;
            try {
              await settleUsage({
                userId: ctx.userId, conversationId: ctx.conversationId, modelId: ctx.model.id,
                inputTokens: usage.inputTokens ?? 0, outputTokens: usage.outputTokens ?? 0,
                inputPrice: ctx.model.inputPrice, outputPrice: ctx.model.outputPrice,
              });
            } catch (e) {
              if (e instanceof InsufficientBalanceError) ctx.insufficient.value = true;
              else throw e;
            }
          },
        });
        if (ctx.insufficient.value) throw new Error('余额不足，子代理已停止，请充值后重试');
        return {
          result: `【子代理任务】${description}\n【结果】${res.text}`,
          durationMs: Date.now() - startedAt,
        };
      },
    }),
  };
}
