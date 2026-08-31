// 资源中心单元测试：safeResolve 目录穿越防护与 deleteUserFile 删除逻辑
import { describe, it, expect, beforeAll } from 'vitest';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, sep } from 'node:path';
import { safeResolve, deleteUserFile } from '@/lib/resources';

describe('safeResolve', () => {
  it('允许用户目录内的相对路径', () => {
    const target = safeResolve(1, 'figures/a.png');
    expect(target).toBeTruthy();
    expect(target!.endsWith(sep + join('1', 'figures', 'a.png'))).toBe(true);
  });

  it('拒绝 .. 逃逸用户目录', () => {
    expect(safeResolve(1, '../2/secret.txt')).toBeNull();
    expect(safeResolve(1, '..')).toBeNull();
  });
});

describe('deleteUserFile', () => {
  beforeAll(() => {
    process.env.DATA_DIR = '';
  });

  it('删除存在的文件返回 true，不存在或路径非法返回 false', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'res-test-'));
    process.env.DATA_DIR = dir;
    const { mkdir, writeFile } = await import('node:fs/promises');
    await mkdir(join(dir, '1'), { recursive: true });
    await writeFile(join(dir, '1', 'a.txt'), 'hello');
    expect(await deleteUserFile(1, 'a.txt')).toBe(true);
    expect(await deleteUserFile(1, 'a.txt')).toBe(false);
    expect(await deleteUserFile(1, '../outside.txt')).toBe(false);
  });
});
