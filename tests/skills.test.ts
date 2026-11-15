// parseSkillMd 单元测试：frontmatter 解析、字段校验、边界情况；skills 查询（mock 数据库）
import { describe, it, expect, vi } from 'vitest';

const dbState = {
  skills: [] as Array<Record<string, unknown>>,
};

vi.mock('@/lib/db', () => ({
  db: {
    select: () => ({
      from: () => ({
        where: () => {
          const enabled = dbState.skills.filter((s) => s.enabled === true);
          const p = Promise.resolve(enabled) as Promise<Array<Record<string, unknown>>> & Record<string, unknown>;
          p.then = Promise.resolve(enabled).then.bind(Promise.resolve(enabled));
          p.limit = async () => dbState.skills.slice(0, 1);
          return p;
        },
      }),
    }),
  },
}));

vi.mock('@/lib/db/schema', () => ({
  skills: { id: 'skills.id', name: 'skills.name', description: 'skills.description', enabled: 'skills.enabled' },
}));

import { parseSkillMd, listEnabledSkills, getSkill } from '@/lib/skills';

describe('parseSkillMd', () => {
  it('正常解析 frontmatter 与正文', () => {
    const raw = `---\nname: csv-profiler\ndescription: 分析 CSV 数据质量。\n---\n\n# CSV 分析\n步骤一`;
    const r = parseSkillMd(raw);
    expect(r.name).toBe('csv-profiler');
    expect(r.description).toBe('分析 CSV 数据质量。');
    expect(r.body).toContain('# CSV 分析');
  });

  it('兼容 CRLF 换行', () => {
    const raw = '---\r\nname: demo-skill\r\ndescription: test\r\n---\r\nbody here';
    expect(parseSkillMd(raw).name).toBe('demo-skill');
  });

  it('缺少 frontmatter 时报错', () => {
    expect(() => parseSkillMd('没有 frontmatter 的内容')).toThrow('frontmatter');
  });

  it('缺少 description 时报错', () => {
    expect(() => parseSkillMd('---\nname: demo\n---\nbody')).toThrow('description');
  });

  it('name 含非法字符时报错', () => {
    expect(() => parseSkillMd('---\nname: Bad Name!\ndescription: x\n---\nbody')).toThrow('name 非法');
  });

  it('description 过长时报错', () => {
    const desc = 'a'.repeat(513);
    expect(() => parseSkillMd(`---\nname: demo\ndescription: ${desc}\n---\nbody`)).toThrow('过长');
  });

  it('正文为空时报错', () => {
    expect(() => parseSkillMd('---\nname: demo\ndescription: x\n---\n')).toThrow('正文为空');
  });

  it('忽略无关的 frontmatter 字段', () => {
    const raw = '---\nname: demo\ndescription: d\nversion: 1.0\nauthor: bob\n---\nbody';
    expect(parseSkillMd(raw)).toMatchObject({ name: 'demo', description: 'd', body: 'body' });
  });

  it('去除 body 首尾空白', () => {
    const raw = '---\nname: demo\ndescription: d\n---\n\n\n  body  \n\n';
    expect(parseSkillMd(raw).body).toBe('body');
  });

  it('name 长度为 1 或 64 时合法', () => {
    expect(parseSkillMd('---\nname: ab\ndescription: d\n---\nb').name).toBe('ab');
    const n64 = 'a'.repeat(64);
    expect(parseSkillMd(`---\nname: ${n64}\ndescription: d\n---\nb`).name).toBe(n64);
  });

  it('name 以连字符开头或结尾时报错', () => {
    expect(() => parseSkillMd('---\nname: -bad\ndescription: d\n---\nb')).toThrow('name 非法');
    expect(() => parseSkillMd('---\nname: bad-\ndescription: d\n---\nb')).toThrow('name 非法');
  });
});

describe('skills 查询', () => {
  it('listEnabledSkills 只返回启用中的 skill', async () => {
    dbState.skills = [
      { id: 1, name: 'a', description: 'A', enabled: true },
      { id: 2, name: 'b', description: 'B', enabled: false },
    ];
    const list = await listEnabledSkills();
    expect(list).toEqual([{ id: 1, name: 'a', description: 'A', enabled: true }]);
  });

  it('getSkill 命中返回行，未命中返回 null', async () => {
    dbState.skills = [{ id: 1, name: 'a', description: 'A', content: 'c', scripts: {}, enabled: true }];
    expect(await getSkill('a')).toMatchObject({ id: 1, name: 'a' });
    dbState.skills = [];
    expect(await getSkill('missing')).toBeNull();
  });
});
