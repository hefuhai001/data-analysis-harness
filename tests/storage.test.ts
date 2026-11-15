// 存储抽象层单测：local 驱动行为 + key 约定 + minio 配置校验
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import path from 'node:path';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { getStorage, objectKey, storageKind } from '@/lib/storage';

let dir: string;
const prevDriver = process.env.STORAGE_DRIVER;
const prevData = process.env.DATA_DIR;

beforeAll(async () => {
  dir = await mkdtemp(path.join(tmpdir(), 'storage-test-'));
  process.env.STORAGE_DRIVER = 'local';
  process.env.DATA_DIR = dir;
});
afterAll(async () => {
  await rm(dir, { recursive: true, force: true });
  process.env.STORAGE_DRIVER = prevDriver;
  process.env.DATA_DIR = prevData;
});

describe('storage: local driver', () => {
  it('storageKind 默认 local，显式 minio 返回 minio', () => {
    expect(storageKind()).toBe('local');
    process.env.STORAGE_DRIVER = 'minio';
    expect(storageKind()).toBe('minio');
    process.env.STORAGE_DRIVER = 'local';
  });

  it('objectKey 遵循 u{id}/p{id}/文件名 约定', () => {
    expect(objectKey(1, 2, 'a.png')).toBe('u1/p2/a.png');
    expect(objectKey('1', '2', 'figures', 'a.png')).toBe('u1/p2/figures/a.png');
  });

  it('putObject / getObjectStream / listPrefix 往返一致', async () => {
    const s = getStorage();
    await s.putObject('u1/p1/data.csv', Buffer.from('a,b\n1,2'));
    await s.putObject('u1/p1/figures/a.png', Buffer.from('png'));
    await s.putObject('u2/p3/other.txt', Buffer.from('x'));

    const stream = await s.getObjectStream('u1/p1/data.csv');
    expect(stream).not.toBeNull();
    expect(await readFile(path.join(dir, 'u1/p1/data.csv'), 'utf8')).toBe('a,b\n1,2');
    expect(await s.getObjectStream('u1/p1/nope.txt')).toBeNull();

    const listed = await s.listPrefix('u1/');
    expect(listed.map((f) => f.path).sort()).toEqual(['u1/p1/data.csv', 'u1/p1/figures/a.png']);
    expect(listed[0].size).toBeGreaterThan(0);
  });

  it('deleteObject 删除存在的文件返回 true，不存在返回 false', async () => {
    const s = getStorage();
    expect(await s.deleteObject('u2/p3/other.txt')).toBe(true);
    expect(await s.deleteObject('u2/p3/other.txt')).toBe(false);
  });

  it('deletePrefix 递归清空前缀', async () => {
    const s = getStorage();
    await s.deletePrefix('u1/p1/');
    expect(await s.listPrefix('u1/')).toEqual([]);
  });

  it('listPrefix 对不存在的目录返回空数组', async () => {
    expect(await getStorage().listPrefix('u404/')).toEqual([]);
  });

  it('listPrefix 按 mtime 倒序排列', async () => {
    const s = getStorage();
    await s.putObject('u9/p1/old.txt', Buffer.from('1'));
    await new Promise((r) => setTimeout(r, 20));
    await s.putObject('u9/p1/new.txt', Buffer.from('2'));
    const list = await s.listPrefix('u9/');
    expect(list.map((f) => f.path)).toEqual(['u9/p1/new.txt', 'u9/p1/old.txt']);
  });
});

describe('storage: minio 配置校验', () => {
  it('缺少 MINIO_* 配置时 getStorage 首次写入抛错', async () => {
    process.env.STORAGE_DRIVER = 'minio';
    const saved = {
      endpoint: process.env.MINIO_ENDPOINT,
      user: process.env.MINIO_ROOT_USER,
      pass: process.env.MINIO_ROOT_PASSWORD,
    };
    delete process.env.MINIO_ENDPOINT;
    delete process.env.MINIO_ROOT_USER;
    delete process.env.MINIO_ROOT_PASSWORD;
    (globalThis as { __storageDriver?: unknown }).__storageDriver = undefined;

    try {
      await expect(getStorage().putObject('a/b.txt', Buffer.from('x')))
        .rejects.toThrow('MINIO_ENDPOINT');
    } finally {
      process.env.STORAGE_DRIVER = 'local';
      if (saved.endpoint !== undefined) process.env.MINIO_ENDPOINT = saved.endpoint;
      if (saved.user !== undefined) process.env.MINIO_ROOT_USER = saved.user;
      if (saved.pass !== undefined) process.env.MINIO_ROOT_PASSWORD = saved.pass;
      (globalThis as { __storageDriver?: unknown }).__storageDriver = undefined;
    }
  });
});
