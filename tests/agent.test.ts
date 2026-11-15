// 代理模块单元测试（mock 数据库与模型 SDK）：提示词构建、启用模型选取优先级
import { describe, it, expect, vi, beforeEach } from 'vitest';

const dbState = {
  models: [] as Array<Record<string, unknown>>,
  preferredModelId: null as number | null,
  settings: new Map<string, string>(),
  skills: [] as Array<Record<string, unknown>>,
};

vi.mock('@/lib/db', () => ({
  db: {
    select: (cols?: Record<string, unknown>) => ({
      from: (table: unknown) => ({
        where: () => {
          if (table === 'models') {
            return cols ? Promise.resolve(dbState.models) : Promise.resolve(dbState.models);
          }
          if (table === 'users') {
            return {
              then: (res: (v: unknown) => unknown) =>
                Promise.resolve([{ preferredModelId: dbState.preferredModelId }]).then(res),
            };
          }
          if (table === 'skills') return Promise.resolve(dbState.skills);
          return Promise.resolve([]);
        },
      }),
    }),
  },
}));

vi.mock('@/lib/db/schema', () => ({
  models: 'models', users: 'users', skills: 'skills', settings: 'settings', conversations: 'conv', messages: 'msg',
}));

vi.mock('@/lib/settings', () => ({
  getSetting: async (k: string) => dbState.settings.get(k) ?? '',
}));

vi.mock('@ai-sdk/openai-compatible', () => ({
  createOpenAICompatible: () => ({ chatModel: (name: string) => ({ id: name }) }),
}));

vi.mock('ai', () => ({
  streamText: () => ({ stream: true }),
  stepCountIs: (n: number) => n,
}));

import {
  mainSystem, mainSystemWithSkills, SUB_SYSTEM, listEnabledModels, getEnabledModel, buildModel,
} from '@/lib/agent';

const model = (id: number, enabled = true) => ({
  id, name: `m${id}`, displayName: `M${id}`, baseUrl: 'https://x', apiKey: 'k',
  inputPrice: '1', outputPrice: '2', enabled, createdAt: new Date(),
});

describe('系统提示词', () => {
  it('mainSystem 包含项目文件链接约定与计划驱动说明', () => {
    const s = mainSystem(42);
    expect(s).toContain('/api/files/42/');
    expect(s).toContain('create_plan');
    expect(s).toContain('update_plan');
    expect(s).toContain('run_command');
  });

  it('SUB_SYSTEM 描述子代理职责与可用工具', () => {
    expect(SUB_SYSTEM).toContain('子代理');
    expect(SUB_SYSTEM).toContain('tavily_search');
  });

  it('mainSystemWithSkills 无启用 skill 时等于 mainSystem', async () => {
    dbState.skills = [];
    const s = await mainSystemWithSkills(1);
    expect(s).toBe(mainSystem(1));
  });

  it('mainSystemWithSkills 注入 skill 清单', async () => {
    dbState.skills = [{ id: 1, name: 'csv-profiler', description: '分析 CSV', enabled: true }];
    const s = await mainSystemWithSkills(1);
    expect(s).toContain('## 可用 Skills');
    expect(s).toContain('csv-profiler：分析 CSV');
  });
});

describe('模型选取', () => {
  beforeEach(() => {
    dbState.models = [];
    dbState.preferredModelId = null;
    dbState.settings.clear();
  });

  it('无启用模型返回 null', async () => {
    expect(await getEnabledModel()).toBeNull();
  });

  it('优先用户偏好模型', async () => {
    dbState.models = [model(1), model(2)];
    dbState.preferredModelId = 2;
    expect((await getEnabledModel(1))?.id).toBe(2);
  });

  it('偏好模型未启用时回退管理员默认', async () => {
    dbState.models = [model(1), model(2)];
    dbState.preferredModelId = 99;
    dbState.settings.set('defaultModelId', '2');
    expect((await getEnabledModel(1))?.id).toBe(2);
  });

  it('无默认配置时回退首个启用模型', async () => {
    dbState.models = [model(1), model(2)];
    expect((await getEnabledModel())?.id).toBe(1);
  });

  it('listEnabledModels 返回启用模型', async () => {
    dbState.models = [model(1), model(3)];
    const list = await listEnabledModels();
    expect(list.map((m) => m.id)).toEqual([1, 3]);
  });

  it('buildModel 使用模型配置创建实例', () => {
    expect(buildModel(model(5) as never)).toEqual({ id: 'm5' });
  });
});
