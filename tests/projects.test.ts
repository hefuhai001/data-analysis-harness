// 项目模块单元测试（脚本化 mock 数据库）：默认项目保障、CRUD、归属校验与删除联动
import { describe, it, expect, vi, beforeEach } from 'vitest';

type Row = Record<string, unknown>;

const dbState = {
  selectQueue: [] as Row[][],
  insertedId: 1,
  insertedValues: [] as Row[],
  updateSetValues: [] as Row[],
  deleteCalls: 0,
};

function chain(result: Row[]) {
  const make = () => {
    const p = Promise.resolve(result) as Promise<Row[]> & Record<string, unknown>;
    p.orderBy = () => Promise.resolve(result);
    p.limit = () => Promise.resolve(result.slice(0, 1));
    p.then = Promise.resolve(result).then.bind(Promise.resolve(result));
    return p;
  };
  return {
    from: () => ({
      where: () => make(),
      orderBy: () => Promise.resolve(result),
    }),
  };
}

vi.mock('@/lib/db', () => ({
  db: {
    select: () => chain(dbState.selectQueue.shift() ?? []),
    insert: () => ({
      values: (row: Row) => {
        dbState.insertedValues.push(row);
        return { $returningId: async () => [{ id: dbState.insertedId }] };
      },
    }),
    update: () => ({
      set: (values: Row) => {
        dbState.updateSetValues.push(values);
        return { where: async () => [{ affectedRows: 1 }] };
      },
    }),
    delete: () => ({
      where: async () => { dbState.deleteCalls += 1; return [{ affectedRows: 1 }]; },
    }),
  },
}));

vi.mock('@/lib/resources', () => ({ deleteProjectFiles: vi.fn(async () => undefined) }));
vi.mock('@/lib/sandbox', () => ({ removeSandbox: vi.fn(async () => undefined) }));

import {
  ensureDefaultProject, listProjects, createProject, getOwnedProject,
  getProjectById, renameProject, deleteProject,
} from '@/lib/projects';
import { deleteProjectFiles } from '@/lib/resources';
import { removeSandbox } from '@/lib/sandbox';

const project = (id: number, userId = 1, name = `p${id}`) => ({ id, userId, name, createdAt: new Date() });

describe('项目模块', () => {
  beforeEach(() => {
    dbState.selectQueue.length = 0;
    dbState.insertedId = 1;
    dbState.insertedValues.length = 0;
    dbState.updateSetValues.length = 0;
    dbState.deleteCalls = 0;
    vi.mocked(deleteProjectFiles).mockClear();
    vi.mocked(removeSandbox).mockClear();
  });

  it('无项目时创建默认项目并迁移历史会话', async () => {
    dbState.selectQueue.push([]);
    dbState.insertedId = 7;
    dbState.selectQueue.push([project(7, 1, '默认项目')]);

    const p = await ensureDefaultProject(1);
    expect(dbState.insertedValues[0]).toMatchObject({ userId: 1, name: '默认项目' });
    expect(p).toMatchObject({ id: 7, name: '默认项目' });
    expect(dbState.updateSetValues[0]).toEqual({ projectId: 7 });
  });

  it('已有项目时返回最早的项目', async () => {
    dbState.selectQueue.push([project(5), project(6)]);
    const p = await ensureDefaultProject(1);
    expect(p.id).toBe(5);
    expect(dbState.insertedValues).toHaveLength(0);
    expect(dbState.updateSetValues[0]).toEqual({ projectId: 5 });
  });

  it('listProjects 返回用户项目列表', async () => {
    dbState.selectQueue.push([project(1)]);
    dbState.selectQueue.push([project(1), project(2)]);
    const list = await listProjects(1);
    expect(list.map((p) => p.id)).toEqual([1, 2]);
  });

  it('createProject 截断超长名称到 128 字符', async () => {
    dbState.insertedId = 3;
    dbState.selectQueue.push([project(3, 1, 'x'.repeat(128))]);
    const p = await createProject(1, 'x'.repeat(200));
    expect((dbState.insertedValues[0] as { name: string }).name).toHaveLength(128);
    expect(p.id).toBe(3);
  });

  it('getOwnedProject 命中返回项目，未命中返回 null', async () => {
    dbState.selectQueue.push([project(1)]);
    expect(await getOwnedProject(1, 1)).toMatchObject({ id: 1 });
    dbState.selectQueue.push([]);
    expect(await getOwnedProject(2, 1)).toBeNull();
  });

  it('getProjectById 未命中返回 null', async () => {
    dbState.selectQueue.push([]);
    expect(await getProjectById(99)).toBeNull();
  });

  it('renameProject 非属主返回 false 且不写入', async () => {
    dbState.selectQueue.push([]);
    expect(await renameProject(2, 1, 'new')).toBe(false);
    expect(dbState.updateSetValues).toHaveLength(0);
  });

  it('renameProject 属主写回截断后的名称', async () => {
    dbState.selectQueue.push([project(1)]);
    expect(await renameProject(1, 1, 'y'.repeat(200))).toBe(true);
    expect((dbState.updateSetValues[0] as { name: string }).name).toHaveLength(128);
  });

  it('deleteProject 清理会话、消息、沙箱与磁盘文件', async () => {
    dbState.selectQueue.push([project(3)]);
    dbState.selectQueue.push([{ id: 10 }, { id: 11 }]);

    expect(await deleteProject(1, 3)).toBe(true);
    expect(dbState.deleteCalls).toBe(4);
    expect(removeSandbox).toHaveBeenCalledWith({ userId: 1, projectId: 3 });
    expect(deleteProjectFiles).toHaveBeenCalledWith(1, 3);
  });

  it('deleteProject 非属主返回 false 且不触发清理', async () => {
    dbState.selectQueue.push([]);
    expect(await deleteProject(1, 4)).toBe(false);
    expect(dbState.deleteCalls).toBe(0);
    expect(removeSandbox).not.toHaveBeenCalled();
    expect(deleteProjectFiles).not.toHaveBeenCalled();
  });
});
