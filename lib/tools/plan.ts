/**
 * 作用：plan 工具，制定/更新任务计划并驱动按计划执行的运行循环：
 *       模型对复杂任务先创建计划（全部 pending），每完成一步就调用本工具更新状态，
 *       直到全部 completed 才结束回复，避免中途停摆。
 * 位置：lib/tools/registry.ts（主代理工具集）。
 * 输入：{ items: [{ title, status: pending|in_progress|completed|failed }], summary? }（全量快照）。
 * 输出：{ result: 进度反馈, completed, total }。
 */
import { tool } from 'ai';
import { z } from 'zod';
import type { ToolContext } from './types';

const planItemSchema = z.object({
  title: z.string().min(1).describe('该步骤要做什么，一句话'),
  status: z.enum(['pending', 'in_progress', 'completed', 'failed'])
    .describe('步骤状态：pending 待办 / in_progress 进行中 / completed 已完成 / failed 失败'),
});

export const planTool = (_ctx: ToolContext) =>
  tool({
    description:
      '创建或更新当前任务计划。首次规划时列出全部步骤（均设为 pending）；' +
      '开始某步前将其置为 in_progress，完成后置为 completed（失败置为 failed 并可补充新步骤），' +
      '每次更新都传入完整计划快照。全部步骤 completed 前不要结束任务。',
    inputSchema: z.object({
      items: z.array(planItemSchema).min(1).max(20).describe('完整计划快照（每次全量覆盖）'),
      summary: z.string().optional().describe('一句话说明本次计划变动（可选）'),
    }),
    execute: async ({ items, summary }) => {
      const completed = items.filter((i) => i.status === 'completed').length;
      const failed = items.filter((i) => i.status === 'failed').length;
      const inProgress = items.filter((i) => i.status === 'in_progress').length;
      const allDone = completed + failed === items.length && items.length > 0;
      return {
        result: summary
          ? `计划已更新（${completed}/${items.length} 已完成）：${summary}`
          : `计划已更新（${completed}/${items.length} 已完成，进行中 ${inProgress}，失败 ${failed}）`,
        completed,
        total: items.length,
        allDone,
      };
    },
  });
