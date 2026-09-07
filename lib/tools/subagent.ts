/**
 * 作用：子代理可用工具集（沙箱命令 + 联网搜索）。
 * 位置：lib/tools/registry.ts、lib/tools/task.ts。
 * 输入：ToolContext 上下文对象。
 * 输出：{ run_command, tavily_search } 工具对象。
 */
import type { ToolContext } from './types';
import { runCommandTool } from './run-command';
import { tavilySearchTool } from './tavily-search';

export function subagentTools(ctx: ToolContext) {
  return {
    run_command: runCommandTool(ctx),
    tavily_search: tavilySearchTool(),
  };
}
