// 资源中心单元测试：safeRelPath 目录穿越防护与 deleteUserFile 删除逻辑（存储驱动：local）
import { describe, it, expect, beforeAll } from 'vitest';
import { mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { safeRelPath, deleteUserFile, listUserFiles } from '@/lib/resources';

describe('safeRelPath', () => {
  it('允许项目内的相对路径', () => {
    expect(safeRelPath('p1/figures/a.png')).toBe(true);
    expect(safeRelPath('p1/data.csv')).toBe(true);
  });

  it('拒绝 .. 逃逸与非法片段', () => {
    expect(safeRelPath('../2/secret.txt')).toBe(false);
    expect(safeRelPath('..')).toBe(false);
    expect(safeRelPath('p1/../../outside.txt')).toBe(false);
    expect(safeRelPath('p1/a\\b.png')).toBe(false);
    expect(safeRelPath('')).toBe(false);
  });
});

describe('deleteUserFile', () => {
  beforeAll(() => {
    process.env.STORAGE_DRIVER = 'local';
  });

  it('删除存在的文件返回 true，不存在或路径非法返回 false', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'res-test-'));
    process.env.DATA_DIR = dir;
    // local 驱动 key = u{userId}/p{projectId}/... → 目录 DATA_DIR/u1/p4/...
    await mkdir(join(dir, 'u1', 'p4'), { recursive: true });
    await writeFile(join(dir, 'u1', 'p4', 'a.txt'), 'hello');
    // 前端约定：<projectId>/<相对路径>
    expect(await deleteUserFile(1, '4/a.txt')).toBe(true);
    expect(await deleteUserFile(1, '4/a.txt')).toBe(false);
    expect(await deleteUserFile(1, '4/../outside.txt')).toBe(false);
    expect(await deleteUserFile(1, 'no-project-prefix.txt')).toBe(false);
  });
});

describe('listUserFiles', () => {
  beforeAll(() => {
    process.env.STORAGE_DRIVER = 'local';
  });

  it('路径相对项目目录（不含 p{id} 前缀），与 /api/files 链接约定对齐', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'list-test-'));
    process.env.DATA_DIR = dir;
    await mkdir(join(dir, 'u1', 'p1', 'figures'), { recursive: true });
    await writeFile(join(dir, 'u1', 'p1', 'data.csv'), 'a,b');
    await writeFile(join(dir, 'u1', 'p1', 'figures', 'a.png'), 'png');

    const files = await listUserFiles(1, '1');
    expect(files.map((f) => f.path).sort()).toEqual(['data.csv', 'figures/a.png']);
    // 不带 subdir：路径相对用户目录，含 p{id} 前缀
    const all = await listUserFiles(1);
    expect(all.map((f) => f.path).sort()).toEqual(['p1/data.csv', 'p1/figures/a.png']);
  });
});
