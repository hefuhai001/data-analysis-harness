/**
 * 作用：run_command 工具，在用户沙箱容器内执行 shell 命令。
 * 位置：lib/tools/subagent.ts（子代理与主代理共用）。
 * 输入：{ command, timeoutSeconds? }。
 * 输出：{ result: 'exit=退出码 [超时中断]\n输出', durationMs }。
 */
import { tool } from 'ai';
import { z } from 'zod';
import { runCommand } from '@/lib/sandbox';
import type { ToolContext } from './types';

export const runCommandTool = (ctx: ToolContext) =>
  tool({
    description: '在用户沙箱容器内执行 sh 命令（Debian，含 python3/pandas 与 R/Rscript，默认工作目录即项目数据目录）',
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
  });
