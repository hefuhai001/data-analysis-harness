/**
 * 作用：管理端 skill 接口，列表与新建（可直接粘贴 SKILL.md 自动解析 frontmatter）。
 * 位置：components/AdminSkills.tsx。
 * 输入：GET 无参；POST JSON { content（SKILL.md 原文）, name?, description?, scripts?: Record<string,string> }。
 * 输出：GET→skill 行数组；POST→{ ok, id }；解析失败或重名 400，非管理员 403。
 */
import { desc } from 'drizzle-orm';
import { db } from '@/lib/db';
import { skills } from '@/lib/db/schema';
import { requireAdmin, forbidden } from '@/lib/admin';
import { parseSkillMd } from '@/lib/skills';

export async function GET() {
  if (!(await requireAdmin())) return forbidden();
  const rows = await db.select().from(skills).orderBy(desc(skills.id));
  return Response.json(rows);
}

export async function POST(req: Request) {
  if (!(await requireAdmin())) return forbidden();
  const b = await req.json().catch(() => null);
  if (!b || typeof b.content !== 'string' || !b.content.trim()) {
    return Response.json({ error: '缺少 SKILL.md 内容' }, { status: 400 });
  }
  let parsed;
  try {
    parsed = parseSkillMd(b.content);
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : 'SKILL.md 解析失败' }, { status: 400 });
  }
  // 脚本：{ "文件名": "文件内容" }，可选
  const scripts: Record<string, string> = {};
  if (b.scripts && typeof b.scripts === 'object' && !Array.isArray(b.scripts)) {
    for (const [k, v] of Object.entries(b.scripts)) {
      if (typeof v === 'string') scripts[k] = v;
    }
  }
  try {
    const [row] = await db.insert(skills).values({
      name: b.name && typeof b.name === 'string' ? b.name : parsed.name,
      description: b.description && typeof b.description === 'string' ? b.description : parsed.description,
      content: parsed.body,
      scripts,
    }).$returningId();
    return Response.json({ ok: true, id: row.id });
  } catch {
    return Response.json({ error: '创建失败：name 可能已存在' }, { status: 400 });
  }
}
