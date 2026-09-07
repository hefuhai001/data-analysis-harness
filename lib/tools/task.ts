/**
 * 作用：task 工具，主代理派发子代理执行独立子任务并按步骤结算用量。
 * 位置：lib/tools/registry.ts（主代理工具集）。
 * 输入：{ description（任务简述）, prompt（子代理指令） }。
 * 输出：{ result: '【子代理任务】说明\n【结果】文本', durationMs }；超额或余额不足时抛 Error。
 */
import { generateText, stepCountIs, tool } from 'ai';
import { z } from 'zod';
import { buildModel, SUB_SYSTEM } from '@/lib/agent';
import { InsufficientBalanceError, settleUsage } from '@/lib/billing';
import { getSetting } from '@/lib/settings';
import { subagentTools } from '@/lib/tools/subagent';
import type { ToolContext } from './types';

export const taskTool = (ctx: ToolContext) =>
  tool({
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
  });
