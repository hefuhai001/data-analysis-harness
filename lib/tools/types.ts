/**
 * 作用：定义工具运行期上下文 ToolContext 的类型契约。
 * 位置：lib/tools/** 各工具工厂；app/api/chat/route.ts 负责组装。
 * 输入：无（纯类型）。
 * 输出：ToolContext（userId、projectId、conversationId、model、plan、insufficient、subagentCount）。
 */
import type { ModelRow } from '@/lib/agent';
import type { PlanItem } from './plan';

export interface ToolContext {
  userId: number;
  projectId: number;
  conversationId: number;
  model: ModelRow;
  /** 当前任务计划（create_plan/update_plan 工具维护，同一请求内跨步骤持久） */
  plan?: PlanItem[];
  insufficient: { value: boolean };
  subagentCount: { value: number };
}
