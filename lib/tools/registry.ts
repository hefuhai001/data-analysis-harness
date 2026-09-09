/**
 * 作用：组装主/子代理可用工具集；新增工具在此登记。
 * 位置：app/api/chat/route.ts、lib/tools/task.ts、lib/tools/index.ts。
 * 输入：ToolContext 上下文对象。
 * 输出：mainTools→{ run_command, tavily_search, task, use_skill }；另导出 subagentTools、ToolContext。
 */
import type { ToolContext } from './types';
import { subagentTools } from './subagent';
import { taskTool } from './task';
import { planTool } from './plan';
import { loadSkillTool } from './use-skill';

export { subagentTools };

// 主代理 = 子代理工具 + task 派发 + plan 计划 + use_skill 加载
export function mainTools(ctx: ToolContext) {
  return {
    ...subagentTools(ctx),
    task: taskTool(ctx),
    plan: planTool(ctx),
    use_skill: loadSkillTool(ctx),
  };
}

export type { ToolContext } from './types';
