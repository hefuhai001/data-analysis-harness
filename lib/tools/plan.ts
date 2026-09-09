/**
 * 作用：计划状态机工具组（ReAct 运行循环的骨架）：
 *       - create_plan：任务开始时创建计划（全部 pending），存入 ToolContext；
 *       - update_plan：更新单个步骤状态，返回全量快照与进度，供模型自检与 UI 渲染。
 *       模型按「建计划 → 逐步执行并更新 → 全部完成后收尾」循环工作，
 *       工具失败信息回填上下文即形成反思迭代（Observe → 调整 → 再 Act）。
 * 位置：lib/tools/registry.ts（主代理工具集）。
 * 输入：create_plan { steps: string[] }；update_plan { step, status, note? }。
 * 输出：两者均返回 { result, plan（全量快照）, completed, total, allDone }。
 */
import { tool } from 'ai';
import { z } from 'zod';
import type { ToolContext } from './types';

export interface PlanItem {
  id: string;
  title: string;
  status: 'pending' | 'in_progress' | 'completed' | 'failed';
  note?: string;
}

const statusEnum = z.enum(['pending', 'in_progress', 'completed', 'failed']);

function snapshot(items: PlanItem[]) {
  const completed = items.filter((i) => i.status === 'completed').length;
  const failed = items.filter((i) => i.status === 'failed').length;
  const inProgress = items.filter((i) => i.status === 'in_progress').length;
  return {
    plan: items,
    completed,
    failed,
    inProgress,
    total: items.length,
    allDone: items.length > 0 && completed + failed === items.length,
  };
}

export const createPlanTool = (ctx: ToolContext) =>
  tool({
    description:
      '创建任务计划。把任务拆解为 2-8 个可验证的步骤（每步有明确产出），' +
      '创建后立即开始执行第一步，并在每步状态变化时用 update_plan 同步。',
    inputSchema: z.object({
      steps: z.array(z.string().min(1)).min(2).max(8).describe('按执行顺序排列的步骤标题'),
    }),
    execute: async ({ steps }) => {
      // 已有计划时允许重建（覆盖），例如执行中发现方案需要调整
      ctx.plan = steps.map((title, i) => ({
        id: `step-${i + 1}`,
        title,
        status: i === 0 ? ('in_progress' as const) : ('pending' as const),
      }));
      return {
        result: `计划已创建，共 ${ctx.plan.length} 步，step-1 已开始。请逐步执行并用 update_plan 同步状态，全部完成前不要结束任务。`,
        ...snapshot(ctx.plan),
      };
    },
  });

export const updatePlanTool = (ctx: ToolContext) =>
  tool({
    description:
      '更新计划中某一步骤的状态。step 支持步骤 id（step-1）、序号（1）或标题模糊匹配。' +
      '每完成一步立即更新；失败时置为 failed 并在下一轮调整方案重试（反思迭代），全部步骤终态后输出总结。',
    inputSchema: z.object({
      step: z.string().min(1).describe('步骤 id / 序号 / 标题（支持模糊匹配）'),
      status: statusEnum.describe('目标状态'),
      note: z.string().optional().describe('该步结果或失败原因的简要说明'),
    }),
    execute: async ({ step, status, note }) => {
      if (!ctx.plan || ctx.plan.length === 0) {
        return { result: '尚未创建计划，请先调用 create_plan。', plan: [], completed: 0, total: 0, allDone: false };
      }
      const raw = step.trim();
      const target =
        ctx.plan.find((s) => s.id === raw || s.id === `step-${raw}`) ??
        (/^\d+$/.test(raw) ? ctx.plan[Number(raw) - 1] : undefined) ??
        ctx.plan.find((s) => s.title === raw) ??
        ctx.plan.find((s) => s.title.includes(raw) || raw.includes(s.title));
      if (!target) {
        return {
          result: `未找到步骤「${raw}」。当前计划：${ctx.plan.map((s) => `${s.id} ${s.title}`).join('；')}`,
          ...snapshot(ctx.plan),
        };
      }
      target.status = status;
      if (note) target.note = note;
      // 某步进入终态时，自动把第一个 pending 步骤置为 in_progress，保持循环不断档
      if (status === 'completed' || status === 'failed') {
        const next = ctx.plan.find((s) => s.status === 'pending');
        if (next) next.status = 'in_progress';
      }
      const snap = snapshot(ctx.plan);
      return {
        result: snap.allDone
          ? `计划执行完毕（${snap.completed}/${snap.total} 完成${snap.failed ? `，${snap.failed} 失败` : ''}）。请输出最终总结。`
          : `步骤 ${target.id} → ${status}（${snap.completed}/${snap.total} 完成）。请继续下一步。`,
        ...snap,
      };
    },
  });
