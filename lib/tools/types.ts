/**
 * 作用：定义工具运行期上下文 ToolContext 的类型契约。
 * 位置：lib/tools/** 各工具工厂；app/api/chat/route.ts 负责组装。
 * 输入：无（纯类型）。
 * 输出：ToolContext（userId、projectId、conversationId、model、insufficient、subagentCount）。
 */
import type { ModelRow } from '@/lib/agent';

export interface ToolContext {
  userId: number;
  projectId: number;
  conversationId: number;
  model: ModelRow;
  insufficient: { value: boolean };
  subagentCount: { value: number };
}
