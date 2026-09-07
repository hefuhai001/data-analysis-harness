/**
 * 作用：use_skill 元工具，按需加载指定 skill 的完整说明并把其脚本写入沙箱。
 * 位置：lib/tools/registry.ts（主代理工具集）。
 * 输入：{ name（skill 名称） }。
 * 输出：{ result: '【skill：名称】脚本写入情况 + skill 正文' }；skill 不存在时返回提示文本。
 */
import { tool } from 'ai';
import { z } from 'zod';
import { getSkill } from '@/lib/skills';
import { writeSkillFiles } from '@/lib/sandbox';
import type { ToolContext } from './types';

export const loadSkillTool = (ctx: ToolContext) =>
  tool({
    description: '加载指定 skill 的详细说明与脚本。可用 skill 及适用场景见系统提示词的「可用 Skills」清单。',
    inputSchema: z.object({ name: z.string().describe('skill 名称，见系统提示词清单') }),
    execute: async ({ name }) => {
      const skill = await getSkill(name);
      if (!skill || !skill.enabled) return { result: `skill "${name}" 不存在或未启用。` };
      const scripts = (skill.scripts ?? {}) as Record<string, string>;
      let dirNote = '';
      try {
        const dir = await writeSkillFiles(
          { userId: ctx.userId, projectId: ctx.projectId }, skill.name, scripts,
        );
        dirNote = Object.keys(scripts).length
          ? `脚本已写入沙箱 ${dir}，可用 run_command 直接执行。\n脚本清单：${Object.keys(scripts).join('、')}\n`
          : '本 skill 无脚本。\n';
      } catch (e) {
        dirNote = `脚本写入沙箱失败：${e instanceof Error ? e.message : e}\n`;
      }
      return {
        result: `【skill：${skill.name}】\n${dirNote}\n${skill.content}`,
      };
    },
  });
