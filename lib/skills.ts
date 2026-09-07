/**
 * 作用：解析 SKILL.md frontmatter，查询启用中的 skill 清单或单个 skill 详情。
 * 位置：app/api/admin/skills*、lib/agent.ts、lib/tools/use-skill.ts。
 * 输入：SKILL.md 文本，或 skill 名称。
 * 输出：parseSkillMd→ParsedSkillMd（非法则抛 Error）；listEnabledSkills→SkillSummary[]；getSkill→SkillRow|null。
 */
import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { skills } from '@/lib/db/schema';

export interface ParsedSkillMd {
  name: string;
  description: string;
  body: string;
}

const NAME_RE = /^[a-z0-9][a-z0-9-]{0,62}[a-z0-9]$/;

/**
 * 解析 SKILL.md：frontmatter（--- 包裹的 name/description）+ 正文。
 * 解析失败（缺字段、格式非法）抛 Error，供管理端创建接口和单测使用。
 */
export function parseSkillMd(raw: string): ParsedSkillMd {
  const text = raw.replace(/\r\n/g, '\n').trim();
  const m = text.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!m) throw new Error('SKILL.md 缺少 frontmatter（需以 --- 包裹 name/description）');
  const meta: Record<string, string> = {};
  for (const line of m[1].split('\n')) {
    const kv = line.match(/^([A-Za-z_][\w-]*):\s*(.*)$/);
    if (kv) meta[kv[1]] = kv[2].trim();
  }
  const name = meta.name ?? '';
  const description = meta.description ?? '';
  if (!NAME_RE.test(name)) throw new Error('name 非法：仅允许小写字母/数字/连字符（2-64 位，首尾不能是连字符）');
  if (!description) throw new Error('缺少 description');
  if (description.length > 512) throw new Error('description 过长（上限 512 字符）');
  const body = m[2].trim();
  if (!body) throw new Error('SKILL.md 正文为空');
  return { name, description, body };
}

export interface SkillSummary {
  id: number;
  name: string;
  description: string;
  enabled: boolean;
}

/** 所有启用中 skill 的精简清单（用于注入系统提示词） */
export async function listEnabledSkills(): Promise<SkillSummary[]> {
  return db
    .select({ id: skills.id, name: skills.name, description: skills.description, enabled: skills.enabled })
    .from(skills)
    .where(eq(skills.enabled, true));
}

export type SkillRow = typeof skills.$inferSelect;

/** 按名称取单个 skill（含正文与脚本），不存在返回 null */
export async function getSkill(name: string): Promise<SkillRow | null> {
  const [row] = await db.select().from(skills).where(eq(skills.name, name)).limit(1);
  return row ?? null;
}
