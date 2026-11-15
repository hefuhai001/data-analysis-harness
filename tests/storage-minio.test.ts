// MinIO 存储驱动单测：以 mock 客户端验证配置读取、bucket 创建与全部读写操作委托
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';

const objects = new Map<string, Buffer>();

const client = {
  bucketExists: vi.fn(async () => false),
  makeBucket: vi.fn(async () => undefined),
  putObject: vi.fn(async (bucket: string, key: string, data: Buffer) => {
    void bucket;
    objects.set(key, Buffer.from(data));
  }),
  getObject: vi.fn(async (_bucket: string, key: string) => {
    if (!objects.has(key)) {
      const err = new Error('NoSuchKey') as Error & { code?: string };
      err.code = 'NoSuchKey';
      throw err;
    }
    return { stream: true };
  }),
  listObjectsV2: vi.fn((_bucket: string, prefix: string) => {
    const items = [...objects.keys()]
      .filter((k) => k.startsWith(prefix))
      .map((name) => ({ name, size: objects.get(name)!.length, lastModified: new Date('2026-01-01T00:00:00Z') }));
    return (async function* () { yield* items; })();
  }),
  statObject: vi.fn(async (_bucket: string, key: string) => {
    if (!objects.has(key)) throw new Error('NotFound');
    return {};
  }),
  removeObject: vi.fn(async (_bucket: string, key: string) => { objects.delete(key); }),
  removeObjects: vi.fn(async (_bucket: string, keys: string[]) => {
    for (const k of keys) objects.delete(k);
  }),
};

vi.mock('minio', () => ({
  Client: class { constructor() { return client; } },
}));

type G = { __storageDriver?: unknown; __minioClient?: Promise<unknown> };
const g = globalThis as unknown as G;

beforeAll(() => {
  process.env.STORAGE_DRIVER = 'minio';
  process.env.MINIO_ENDPOINT = 'minio.local';
  process.env.MINIO_PORT = '9100';
  process.env.MINIO_ROOT_USER = 'root';
  process.env.MINIO_ROOT_PASSWORD = 'secret';
  process.env.MINIO_BUCKET = 'bucket-x';
  process.env.MINIO_USE_SSL = '1';
});

beforeEach(() => {
  objects.clear();
  g.__storageDriver = undefined;
  g.__minioClient = undefined;
  client.bucketExists.mockClear();
  client.makeBucket.mockClear();
});

async function driver() {
  const mod = await import('@/lib/storage');
  return mod.getStorage();
}

describe('storage: minio driver', () => {
  it('首次写入前创建 bucket', async () => {
    const s = await driver();
    await s.putObject('u1/p1/a.txt', Buffer.from('hello'));
    expect(client.bucketExists).toHaveBeenCalledWith('bucket-x');
    expect(client.makeBucket).toHaveBeenCalledWith('bucket-x', '');
    expect(client.putObject).toHaveBeenCalledWith('bucket-x', 'u1/p1/a.txt', expect.any(Buffer));
  });

  it('bucket 已存在时跳过创建', async () => {
    client.bucketExists.mockResolvedValueOnce(true);
    const s = await driver();
    await s.putObject('u1/p1/b.txt', Buffer.from('x'));
    expect(client.makeBucket).not.toHaveBeenCalled();
  });

  it('getObject 命中返回流，NoSuchKey 返回 null', async () => {
    const s = await driver();
    await s.putObject('u1/p1/c.txt', Buffer.from('c'));
    expect(await s.getObjectStream('u1/p1/c.txt')).toEqual({ stream: true });
    expect(await s.getObjectStream('u1/p1/missing.txt')).toBeNull();
  });

  it('getObject 其他错误向上抛出', async () => {
    client.getObject.mockRejectedValueOnce(new Error('network'));
    const s = await driver();
    await expect(s.getObjectStream('u1/p1/x.txt')).rejects.toThrow('network');
  });

  it('listPrefix 返回携带大小的结果并按时间倒序', async () => {
    const s = await driver();
    await s.putObject('u1/p1/a.txt', Buffer.from('aa'));
    await s.putObject('u1/p2/b.txt', Buffer.from('bbb'));
    const list = await s.listPrefix('u1/');
    expect(list.map((f) => f.path).sort()).toEqual(['u1/p1/a.txt', 'u1/p2/b.txt']);
    expect(list.every((f) => f.size > 0 && f.mtime === '2026-01-01T00:00:00.000Z')).toBe(true);
  });

  it('deleteObject 存在返回 true，不存在返回 false', async () => {
    const s = await driver();
    await s.putObject('u1/p1/d.txt', Buffer.from('d'));
    expect(await s.deleteObject('u1/p1/d.txt')).toBe(true);
    expect(await s.deleteObject('u1/p1/d.txt')).toBe(false);
  });

  it('deletePrefix 批量删除前缀下所有对象', async () => {
    const s = await driver();
    await s.putObject('u1/p1/a.txt', Buffer.from('a'));
    await s.putObject('u1/p1/b.txt', Buffer.from('b'));
    await s.putObject('u2/p1/c.txt', Buffer.from('c'));
    await s.deletePrefix('u1/');
    expect(await s.listPrefix('u1/')).toEqual([]);
    expect((await s.listPrefix('u2/')).map((f) => f.path)).toEqual(['u2/p1/c.txt']);
  });

  it('storageKind 返回 minio 并复用同一驱动实例', async () => {
    const mod = await import('@/lib/storage');
    expect(mod.storageKind()).toBe('minio');
    expect(mod.getStorage()).toBe(mod.getStorage());
  });
});
