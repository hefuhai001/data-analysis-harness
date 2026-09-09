// 统一存储抽象层：local（本地磁盘，现状行为）与 minio（对象存储，多机部署）双驱动。
// 由 STORAGE_DRIVER 环境变量切换，默认 local，出问题可一键回退。
import path from 'node:path';
import { createReadStream } from 'node:fs';
import { mkdir, readdir, rm, stat, unlink, writeFile } from 'node:fs/promises';
import { Readable } from 'node:stream';
import type { Client } from 'minio';

export interface StorageFile {
  path: string; // 相对存储根的 key（/ 分隔），如 u1/p1/a.png
  size: number;
  mtime: string; // ISO 时间
}

export interface StorageDriver {
  putObject(key: string, data: Buffer): Promise<void>;
  /** 不存在返回 null */
  getObjectStream(key: string): Promise<ReadableStream | null>;
  /** 列出前缀下所有文件（递归），按 mtime 倒序 */
  listPrefix(prefix: string): Promise<StorageFile[]>;
  deleteObject(key: string): Promise<boolean>;
  deletePrefix(prefix: string): Promise<void>;
}

// ---------- local 驱动：key 即 DATA_DIR 下相对路径 ----------

function localRoot(): string {
  return path.resolve(process.env.DATA_DIR ?? './data');
}

const localDriver: StorageDriver = {
  async putObject(key, data) {
    const dest = path.join(localRoot(), key);
    await mkdir(path.dirname(dest), { recursive: true });
    await writeFile(dest, data);
  },
  async getObjectStream(key) {
    const p = path.join(localRoot(), key);
    const info = await stat(p).catch(() => null);
    if (!info?.isFile()) return null;
    return Readable.toWeb(createReadStream(p)) as ReadableStream;
  },
  async listPrefix(prefix) {
    const base = path.join(localRoot(), prefix);
    const out: StorageFile[] = [];
    async function walk(rel: string) {
      const abs = path.join(base, rel);
      const entries = await readdir(abs, { withFileTypes: true }).catch(() => null);
      if (!entries) return;
      for (const e of entries) {
        const childRel = rel ? `${rel}/${e.name}` : e.name;
        if (e.isDirectory()) {
          await walk(childRel);
        } else if (e.isFile()) {
          const info = await stat(path.join(base, childRel)).catch(() => null);
          if (info) out.push({ path: `${prefix}${childRel}`, size: info.size, mtime: info.mtime.toISOString() });
        }
      }
    }
    await walk('');
    return out.sort((a, b) => b.mtime.localeCompare(a.mtime));
  },
  async deleteObject(key) {
    const p = path.join(localRoot(), key);
    const info = await stat(p).catch(() => null);
    if (!info?.isFile()) return false;
    await unlink(p);
    return true;
  },
  async deletePrefix(prefix) {
    await rm(path.join(localRoot(), prefix), { recursive: true, force: true });
  },
};

// ---------- minio 驱动 ----------

function minioConf() {
  const endPoint = process.env.MINIO_ENDPOINT;
  const accessKey = process.env.MINIO_ROOT_USER;
  const secretKey = process.env.MINIO_ROOT_PASSWORD;
  if (!endPoint || !accessKey || !secretKey) {
    throw new Error('STORAGE_DRIVER=minio 但 MINIO_ENDPOINT / MINIO_ROOT_USER / MINIO_ROOT_PASSWORD 未配置完整');
  }
  return {
    endPoint,
    port: Number(process.env.MINIO_PORT || 9000),
    accessKey,
    secretKey,
    bucket: process.env.MINIO_BUCKET || 'simple-agent',
    useSSL: process.env.MINIO_USE_SSL === '1',
  };
}

// 惰性创建全局单例。注意：minio v8 是带顶层 await 的纯 ESM 包，不能 require()，
// Next.js 服务端（serverExternalPackages）运行在 CJS 上下文，必须用动态 import() 加载
const globalForStorage = globalThis as unknown as { __minioClient?: Promise<Client> };
async function minioClient(): Promise<Client> {
  globalForStorage.__minioClient ??= (async () => {
    const conf = minioConf();
    const { Client } = await import('minio');
    return new Client({
      endPoint: conf.endPoint, port: conf.port,
      accessKey: conf.accessKey, secretKey: conf.secretKey,
      useSSL: conf.useSSL,
    });
  })();
  return globalForStorage.__minioClient;
}

let bucketReady = false;
async function ensureBucket(bucket: string) {
  if (bucketReady) return;
  const client = await minioClient();
  if (!(await client.bucketExists(bucket).catch(() => false))) {
    await client.makeBucket(bucket, '');
  }
  bucketReady = true;
}

const minioDriver: StorageDriver = {
  async putObject(key, data) {
    const { bucket } = minioConf();
    await ensureBucket(bucket);
    await (await minioClient()).putObject(bucket, key, data);
  },
  async getObjectStream(key) {
    const { bucket } = minioConf();
    try {
      return (await (await minioClient()).getObject(bucket, key)) as unknown as ReadableStream;
    } catch (e) {
      if ((e as { code?: string }).code === 'NoSuchKey') return null;
      throw e;
    }
  },
  async listPrefix(prefix) {
    const { bucket } = minioConf();
    await ensureBucket(bucket);
    const out: StorageFile[] = [];
    const client = await minioClient();
    const stream = client.listObjectsV2(bucket, prefix, true);
    for await (const item of stream) {
      if (item.name) {
        out.push({
          path: item.name,
          size: item.size ?? 0,
          mtime: (item.lastModified ?? new Date(0)).toISOString(),
        });
      }
    }
    return out.sort((a, b) => b.mtime.localeCompare(a.mtime));
  },
  async deleteObject(key) {
    const { bucket } = minioConf();
    const client = await minioClient();
    try {
      await client.statObject(bucket, key);
    } catch {
      return false;
    }
    await client.removeObject(bucket, key);
    return true;
  },
  async deletePrefix(prefix) {
    const { bucket } = minioConf();
    const client = await minioClient();
    const keys: string[] = [];
    const stream = client.listObjectsV2(bucket, prefix, true);
    for await (const item of stream) {
      if (item.name) keys.push(item.name);
    }
    if (keys.length > 0) await client.removeObjects(bucket, keys);
  },
};

// ---------- 出口 ----------

export type StorageKind = 'local' | 'minio';

export function storageKind(): StorageKind {
  return process.env.STORAGE_DRIVER === 'minio' ? 'minio' : 'local';
}

const drivers: Record<StorageKind, StorageDriver> = { local: localDriver, minio: minioDriver };
const globalForDriver = globalThis as unknown as { __storageDriver?: StorageDriver };

/** 当前存储驱动单例（STORAGE_DRIVER=local 默认 | minio） */
export function getStorage(): StorageDriver {
  globalForDriver.__storageDriver ??= drivers[storageKind()];
  return globalForDriver.__storageDriver;
}

/** 存储 key 约定：u{userId}/p{projectId}/文件名 —— 与原 DATA_DIR 目录结构一致 */
export function objectKey(userId: number | string, projectId: number | string, ...rest: string[]): string {
  return `u${userId}/p${projectId}/${rest.join('/')}`;
}
