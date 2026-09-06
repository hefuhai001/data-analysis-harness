import type { ModelRow } from '@/lib/agent';

export interface ToolContext {
  userId: number;
  projectId: number;
  conversationId: number;
  model: ModelRow;
  insufficient: { value: boolean };
  subagentCount: { value: number };
}
