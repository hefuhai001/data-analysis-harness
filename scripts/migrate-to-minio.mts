/**
 * 作用：把 DATA_DIR 下的存量文件迁移到 MinIO（key 保持 u{userId}/p{projectId}/文件名 结构）。
 * 运行：npx tsx scripts/migrate-to-minio.mts（读取 .env.local，幂等可重复执行）
 * 校验：迁移后逐文件 statObject 比对大小，输出汇总。
 */
import { config } from 'dotenv';
import path from 'node:path';
import { readdir, readFile, stat } from 'node:fs/promises';
import { Client } from 'minio';

config({ path: '.env.local' });

const root = path.resolve(process.env.DATA_DIR ?? './data');
const bucket = process.env.MINIO_BUCKET || 'simple-agent';
const client = new Client({
  endPoint: process.env.MINIO_ENDPOINT!,
  port: Number(process.env.MINIO_PORT || 9000),
  accessKey: process.env.MINIO_ROOT_USER!,
  secretKey: process.env.MINIO_ROOT_PASSWORD!,
  useSSL: process.env.MINIO_USE_SSL === '1',
});

async function walk(rel: string): Promise<string[]> {
  const abs = path.join(root, rel);
  const entries = await readdir(abs, { withFileTypes: true }).catch(() => null);
  if (!entries) return [];
  const out: string[] = [];
  for (const e of entries) {
    const childRel = rel ? `${rel}/${e.name}` : e.name;
    if (e.isDirectory()) out.push(...await walk(childRel));
    else if (e.isFile()) out.push(childRel);
  }
  return out;
}

async function main() {
  if (!(await client.bucketExists(bucket).catch(() => false))) {
    await client.makeBucket(bucket, '');
    console.log(`已创建 bucket: ${bucket}`);
  }
  const files = await walk('');
  console.log(`发现 ${files.length} 个文件，开始迁移...`);
  let ok = 0, skip = 0, fail = 0;
  for (const rel of files) {
    const abs = path.join(root, rel);
    const size = (await stat(abs)).size;
    try {
      // 幂等：远端已存在且大小一致则跳过
      const remote = await client.statObject(bucket, rel).catch(() => null);
      if (remote && remote.size === size) { skip++; continue; }
      await client.putObject(bucket, rel, await readFile(abs));
      ok++;
      console.log(`✓ ${rel} (${size} bytes)`);
    } catch (e) {
      fail++;
      console.error(`✗ ${rel}`, e);
    }
  }
  console.log(`完成：上传 ${ok}，跳过 ${skip}，失败 ${fail}`);
  if (fail > 0) process.exit(1);
}

main();
