// 工具注册表：在这里组装各层代理可用的工具。
// 新增工具时：在 lib/tools/ 下新建一个文件，导出 `xxxTool(ctx)`，
// 然后按需加入 subagent.ts（子代理）或这里（主代理）。
import type { ToolContext } from './types';
import { subagentTools } from './subagent';
import { taskTool } from './task';
import { loadSkillTool } from './use-skill';

export { subagentTools };

// 主代理 = 子代理工具 + task 派发 + use_skill 加载
export function mainTools(ctx: ToolContext) {
  return {
    ...subagentTools(ctx),
    task: taskTool(ctx),
    use_skill: loadSkillTool(ctx),
  };
}

export type { ToolContext } from './types';
