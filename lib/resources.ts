/**
 * 作用：用户数据目录的文件列举与安全删除（防目录穿越）。
 * 位置：app/api/resources、upload、files/[...path] 路由；lib/projects.ts。
 * 输入：userId 与相对路径/子目录；根目录由 DATA_DIR 决定。
 * 输出：userDir→绝对路径；listUserFiles→ResourceFile[]；safeResolve→路径|null；deleteUserFile→boolean。
 */
import { readdir, rm, stat } from 'node:fs/promises';
import path from 'node:path';

export function userDir(userId: number | string): string {
  return path.resolve(process.env.DATA_DIR ?? './data', String(userId));
}

export interface ResourceFile {
  path: string; // 相对用户目录的路径（/ 分隔）
  size: number;
  mtime: string; // ISO 时间
}

/** 递归列出用户数据目录（可指定子目录，如项目目录）下所有文件 */
export async function listUserFiles(userId: number | string, subdir?: string): Promise<ResourceFile[]> {
  const base = path.join(userDir(userId), subdir ?? '');
  const out: ResourceFile[] = [];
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
        if (info) {
          out.push({ path: childRel, size: info.size, mtime: info.mtime.toISOString() });
        }
      }
    }
  }
  await walk('');
  return out.sort((a, b) => b.mtime.localeCompare(a.mtime));
}

/** 解析相对路径并校验不逃逸出用户目录；非法返回 null */
export function safeResolve(userId: number | string, relPath: string): string | null {
  const base = userDir(userId);
  const target = path.resolve(base, relPath);
  return target.startsWith(base + path.sep) ? target : null;
}

/** 删除用户数据目录下的单个文件；成功返回 true，文件不存在或非法路径返回 false */
export async function deleteUserFile(userId: number | string, relPath: string): Promise<boolean> {
  const target = safeResolve(userId, relPath);
  if (!target) return false;
  const info = await stat(target).catch(() => null);
  if (!info?.isFile()) return false;
  await rm(target);
  return true;
}
