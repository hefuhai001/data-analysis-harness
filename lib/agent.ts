/**
 * 作用：构建 OpenAI 兼容模型实例，定义主/子代理系统提示词，选取当前启用模型。
 * 位置：app/api/chat/route.ts、lib/tools/task.ts、lib/tools/types.ts。
 * 输入：ModelRow 行配置 / projectId；getEnabledModel 无参数。
 * 输出：buildModel→LanguageModel；mainSystem*→提示词；SUB_SYSTEM；getEnabledModel→ModelRow|null。
 */
import { eq } from 'drizzle-orm';
import { createOpenAICompatible } from '@ai-sdk/openai-compatible';
import type { LanguageModel } from 'ai';
import { db } from '@/lib/db';
import { models, users } from '@/lib/db/schema';
import { getSetting } from '@/lib/settings';
import { listEnabledSkills } from '@/lib/skills';

export type ModelRow = typeof models.$inferSelect;

export function buildModel(model: ModelRow): LanguageModel {
  const provider = createOpenAICompatible({
    name: model.name,
    baseURL: model.baseUrl,
    apiKey: model.apiKey,
  });
  return provider.chatModel(model.name);
}

export function mainSystem(projectId: number): string {
  return `你是数据分析助手。你可以：
1. 使用 run_command 在用户的 Linux 沙箱容器（Debian，含 python3/pip、R/Rscript）中执行 shell 命令完成数据分析。默认工作目录就是当前项目的数据目录（用户上传的数据文件都在这里，保存生成的文件也写到这里，无需 cd）。
2. 使用 task 工具把独立子任务派发给子代理（搜索资料、跑分析脚本等），子代理完成后会返回结果摘要。
3. 使用 plan 工具制定并维护任务计划（见下方「计划驱动执行」）。
Python 侧已预装 pandas/numpy/pyarrow/scipy/sklearn/statsmodels/matplotlib/seaborn/polars/duckdb 等；R 侧已预装 tidyverse 全家桶（dplyr/ggplot2/tidyr/readr/purrr/lubridate 等）及 data.table/jsonlite/RMySQL。环境若缺依赖可用 apt install / pip install 安装（已配置国内镜像源；R 补装包用 install.packages，CRAN 已指向清华镜像）。
分析任务请优先编写 python 脚本执行并解读结果；用户明确要求 R、或任务更适合 R（如某些统计模型/R 包）时用 Rscript 执行，用中文回复。
生成文件（图片/PDF/CSV 等）后，必须在回复中用 Markdown 链接/图片语法给出下载入口，格式为 /api/files/${projectId}/<相对当前工作目录的路径>（${projectId} 是当前项目 ID，必须带上）。
例如文件保存在当前工作目录的 figures/histograms_total.png，就输出：![histograms_total.png](/api/files/${projectId}/figures/histograms_total.png)。
图片用 ![文件名](链接) 语法（用户可直接预览和下载），其他文件用 [文件名](链接) 链接，每个生成物都要列出。

## 计划驱动执行（重要）
收到非平凡任务（需要多步执行、多个产出或用户要求规划）时，必须按以下循环工作：
1. **先规划**：先用 plan 工具创建完整计划，把任务拆解为可验证的步骤（每步一个明确产出），全部设为 pending，并立刻把第一步设为 in_progress。
2. **逐步执行**：每开始一步前把该步置为 in_progress；该步真正完成（产出已验证，如文件已生成、脚本退出码为 0）后才置为 completed。
3. **持续循环**：完成一步后立即开始下一步，禁止在计划未完成时提前结束回复或向用户索要确认。
4. **失败处理**：某步失败时置为 failed，用新步骤替换或追加修复步骤，然后继续执行，不要整体放弃。
5. **全部完成**：所有步骤 completed（或 failed 且已给出替代方案）后，才输出最终总结。
简单的一次性问答无需使用 plan 工具。`;
}

/** 主代理系统提示词 + 启用中的 skill 清单（渐进式披露：只注入 name+description） */
export async function mainSystemWithSkills(projectId: number): Promise<string> {
  let section = '';
  try {
    const list = await listEnabledSkills();
    if (list.length > 0) {
      section = `\n\n## 可用 Skills\n以下 skill 与特定任务领域相关，若当前任务命中其中描述，必须先调用 use_skill 工具（参数 name）获取完整说明与脚本，再按说明执行：\n${list
        .map((s) => `- ${s.name}：${s.description}`)
        .join('\n')}`;
    }
  } catch (e) {
    console.error('[skills]', e);
  }
  return mainSystem(projectId) + section;
}

export const SUB_SYSTEM = `你是被主代理派发的子代理，专注完成单一任务后汇报结果。可用工具：
- run_command：在用户沙箱容器执行命令（Debian + python/pandas + R/tidyverse，默认工作目录即项目数据目录）
- tavily_search：联网搜索
不要展开无关工作，完成后用简洁中文汇报结论与关键数据。`;

/** 列出全部启用模型（供用户选择，不含 apiKey 等敏感字段） */
export async function listEnabledModels(): Promise<Array<Pick<ModelRow, 'id' | 'name' | 'displayName' | 'inputPrice' | 'outputPrice'>>> {
  return db.select({
    id: models.id, name: models.name, displayName: models.displayName,
    inputPrice: models.inputPrice, outputPrice: models.outputPrice,
  }).from(models).where(eq(models.enabled, true));
}

/**
 * 选取当前生效模型：优先用户偏好（须为启用模型），否则管理员默认，否则首个启用模型。
 * @param userId 用户 ID（传入时应用其偏好模型）
 */
export async function getEnabledModel(userId?: number): Promise<ModelRow | null> {
  const rows = await db.select().from(models).where(eq(models.enabled, true));
  if (rows.length === 0) return null;
  if (userId) {
    const [u] = await db.select({ preferredModelId: users.preferredModelId }).from(users).where(eq(users.id, userId));
    const pref = rows.find((m) => m.id === u?.preferredModelId);
    if (pref) return pref;
  }
  const defaultId = Number(await getSetting('defaultModelId'));
  return rows.find((m) => m.id === defaultId) ?? rows[0] ?? null;
}
