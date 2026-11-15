// run_command 工具单测：结果字符串格式、超时标记与耗时统计（mock 沙箱）
import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { ToolContext } from '@/lib/tools/types';

const runCommand = vi.fn();

vi.mock('@/lib/sandbox', () => ({ runCommand: (...args: unknown[]) => runCommand(...args) }));

import { runCommandTool } from '@/lib/tools/run-command';

const ctx = {
  userId: 1, projectId: 2, conversationId: 3,
  model: { id: 1 }, insufficient: { value: false }, subagentCount: { value: 0 },
} as unknown as ToolContext;

const exec = () => runCommandTool(ctx) as unknown as {
  execute: (input: { command: string; timeoutSeconds?: number }) => Promise<Record<string, unknown>>;
};

describe('run_command 工具', () => {
  beforeEach(() => runCommand.mockReset());

  it('返回 exit 与输出，并透传 userId/projectId/超时', async () => {
    runCommand.mockResolvedValue({ output: 'hello', exitCode: 0, timedOut: false });
    const res = await exec().execute({ command: 'echo hello', timeoutSeconds: 5 });
    expect(runCommand).toHaveBeenCalledWith({ userId: 1, projectId: 2 }, 'echo hello', 5);
    expect(res.result).toBe('exit=0\nhello');
    expect(typeof res.durationMs).toBe('number');
  });

  it('超时中断时追加标记', async () => {
    runCommand.mockResolvedValue({ output: 'partial', exitCode: 124, timedOut: true });
    const res = await exec().execute({ command: 'sleep 100' });
    expect(res.result).toContain('（超时中断）');
    expect(res.result).toContain('exit=124');
  });

  it('无输出时显示占位文本', async () => {
    runCommand.mockResolvedValue({ output: '', exitCode: 0, timedOut: false });
    const res = await exec().execute({ command: 'true' });
    expect(res.result).toContain('（无输出）');
  });
});
