/**
 * 作用：用户数据文件列举与安全删除，数据源由存储驱动决定（本地盘或 MinIO）。
 * 位置：app/api/resources、app/api/files/[...path]、lib/projects.ts。
 * 输入：userId 与相对路径；存储 key 约定为 u{userId}/p{projectId}/文件名。
 * 输出：listUserFiles→ResourceFile[]；safeDelete→boolean；deleteProjectFiles→void。
 */
import { getStorage } from '@/lib/storage';

export interface ResourceFile {
  path: string; // 相对用户目录的路径（/ 分隔），如 p1/a.png
  size: number;
  mtime: string; // ISO 时间
}

/** 校验相对路径不逃逸（无 ..、无绝对路径/反斜杠）；非法返回 false */
export function safeRelPath(relPath: string): boolean {
  const segs = relPath.split('/');
  return segs.every((s) => s !== '' && s !== '.' && s !== '..' && !s.includes('\\'));
}

/**
 * 递归列出用户数据（可指定项目 ID）下所有文件，按 mtime 倒序。
 * 返回的 path 相对「用户目录」（指定 projectId 时相对该项目目录），
 * 与 /api/files/<projectId>/<path> 的链接约定对齐（不含项目前缀）。
 * 注意：存储 key 中项目段带 p 前缀（u{uid}/p{pid}/文件名），此处统一补齐。
 */
export async function listUserFiles(userId: number | string, projectId?: number | string): Promise<ResourceFile[]> {
  const prefix = `u${userId}/${projectId !== undefined ? `p${projectId}/` : ''}`;
  const all = await getStorage().listPrefix(prefix);
  return all.map((f) => ({ ...f, path: f.path.slice(prefix.length) }));
}

/**
 * 删除用户数据下的单个文件；成功返回 true，文件不存在或非法路径返回 false。
 * relPath 格式为 "<projectId>/<文件相对路径>"（与前端 /api/files 链接约定一致），
 * 内部换算为存储 key u{uid}/p{pid}/<文件相对路径>。
 */
export async function deleteUserFile(userId: number | string, relPath: string): Promise<boolean> {
  const m = relPath.match(/^(\d+)\/(.+)$/);
  if (!m) return false;
  const [, projectId, rest] = m;
  if (!safeRelPath(rest)) return false;
  return getStorage().deleteObject(`u${userId}/p${projectId}/${rest}`);
}

/** 删除用户整个项目目录（删除项目时调用） */
export async function deleteProjectFiles(userId: number | string, projectId: number | string): Promise<void> {
  await getStorage().deletePrefix(`u${userId}/p${projectId}/`);
}
