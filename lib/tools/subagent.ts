// 子代理可用的工具集
import type { ToolContext } from './types';
import { runCommandTool } from './run-command';
import { tavilySearchTool } from './tavily-search';

export function subagentTools(ctx: ToolContext) {
  return {
    run_command: runCommandTool(ctx),
    tavily_search: tavilySearchTool(),
  };
}
