// 计划状态机单元测试：创建计划、按 id/序号/标题定位步骤、终态推进与进度快照
import { describe, it, expect, beforeEach } from 'vitest';
import { createPlanTool, updatePlanTool } from '@/lib/tools/plan';
import type { ToolContext } from '@/lib/tools/types';
import type { PlanItem } from '@/lib/tools/plan';

type ExecTool<T> = { execute: (input: T, opts?: unknown) => Promise<Record<string, unknown>> };

function makeCtx(): ToolContext {
  return {
    userId: 1,
    projectId: 1,
    conversationId: 1,
    model: { id: 1, name: 'm', displayName: 'M', baseUrl: '', apiKey: '', inputPrice: '0', outputPrice: '0', enabled: true, createdAt: new Date() },
    insufficient: { value: false },
    subagentCount: { value: 0 },
  };
}

const create = (ctx: ToolContext) => createPlanTool(ctx) as unknown as ExecTool<{ steps: string[] }>;
const update = (ctx: ToolContext) => updatePlanTool(ctx) as unknown as ExecTool<{ step: string; status: PlanItem['status']; note?: string }>;

describe('create_plan', () => {
  let ctx: ToolContext;
  beforeEach(() => { ctx = makeCtx(); });

  it('创建全部步骤，第一步为 in_progress', async () => {
    const res = await create(ctx).execute({ steps: ['读取数据', '清洗数据', '生成图表'] });
    expect(res.total).toBe(3);
    expect(res.completed).toBe(0);
    expect(res.allDone).toBe(false);
    expect(ctx.plan).toHaveLength(3);
    expect(ctx.plan![0]).toMatchObject({ id: 'step-1', status: 'in_progress' });
    expect(ctx.plan![1].status).toBe('pending');
  });

  it('重复创建时覆盖旧计划', async () => {
    await create(ctx).execute({ steps: ['a1', 'b1'] });
    const res = await create(ctx).execute({ steps: ['x2', 'y2'] });
    expect(res.total).toBe(2);
    expect(ctx.plan!.map((s) => s.title)).toEqual(['x2', 'y2']);
  });
});

describe('update_plan', () => {
  let ctx: ToolContext;
  beforeEach(async () => {
    ctx = makeCtx();
    await create(ctx).execute({ steps: ['读取数据', '清洗数据', '生成图表'] });
  });

  it('未创建计划时返回提示', async () => {
    const empty = makeCtx();
    const res = await update(empty).execute({ step: '1', status: 'completed' });
    expect(res.result).toContain('尚未创建计划');
    expect(res.total).toBe(0);
  });

  it('支持按 id 定位步骤', async () => {
    const res = await update(ctx).execute({ step: 'step-1', status: 'completed' });
    expect(ctx.plan![0].status).toBe('completed');
    expect(res.completed).toBe(1);
  });

  it('支持按序号定位步骤', async () => {
    await update(ctx).execute({ step: '2', status: 'in_progress' });
    expect(ctx.plan![1].status).toBe('in_progress');
  });

  it('支持按标题精确与模糊匹配', async () => {
    await update(ctx).execute({ step: '生成图表', status: 'completed' });
    expect(ctx.plan![2].status).toBe('completed');
    await update(ctx).execute({ step: '清洗', status: 'completed' });
    expect(ctx.plan![1].status).toBe('completed');
  });

  it('完成步骤时自动把首个 pending 置为 in_progress', async () => {
    await update(ctx).execute({ step: '1', status: 'completed' });
    expect(ctx.plan![1].status).toBe('in_progress');
  });

  it('记录 note 说明', async () => {
    await update(ctx).execute({ step: '1', status: 'failed', note: '数据缺失' });
    expect(ctx.plan![0].note).toBe('数据缺失');
  });

  it('未找到步骤时返回提示且不改变状态', async () => {
    const res = await update(ctx).execute({ step: '不存在', status: 'completed' });
    expect(res.result).toContain('未找到步骤');
    expect(ctx.plan![0].status).toBe('in_progress');
  });

  it('全部终态后 allDone 为 true', async () => {
    await update(ctx).execute({ step: '1', status: 'completed' });
    await update(ctx).execute({ step: '2', status: 'completed' });
    const res = await update(ctx).execute({ step: '3', status: 'completed' });
    expect(res.allDone).toBe(true);
    expect(res.result).toContain('计划执行完毕');
  });

  it('失败步骤计入 failed 且不影响 allDone 判定', async () => {
    await update(ctx).execute({ step: '1', status: 'completed' });
    await update(ctx).execute({ step: '2', status: 'failed' });
    const res = await update(ctx).execute({ step: '3', status: 'completed' });
    expect(res.failed).toBe(1);
    expect(res.allDone).toBe(true);
    expect(res.result).toContain('1 失败');
  });
});
