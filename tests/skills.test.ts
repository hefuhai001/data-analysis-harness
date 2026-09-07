// parseSkillMd 单元测试：frontmatter 解析、字段校验、边界情况
import { describe, it, expect } from 'vitest';
import { parseSkillMd } from '@/lib/skills';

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
});
