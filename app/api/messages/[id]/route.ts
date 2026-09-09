/**
 * 作用：删除单条消息接口。仅允许消息所属会话的拥有者删除（经 conversations 归属校验）。
 * 位置：components/WorkspaceClient.tsx 的消息删除按钮。
 * 输入：DELETE /api/messages/[id]。
 * 输出：{ ok: true }；未登录 401、非本人/不存在 404。
 */
import { and, eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { conversations, messages as messagesTable } from '@/lib/db/schema';
import { getUser, unauthorized } from '@/lib/auth';

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = await getUser();
  if (!user) return unauthorized();
  const { id } = await params;
  const messageId = Number(id);
  if (!Number.isInteger(messageId) || messageId <= 0) {
    return Response.json({ error: '非法的消息 ID' }, { status: 400 });
  }
  // 消息归属校验：消息所在会话必须属于当前用户
  const [row] = await db
    .select({ id: messagesTable.id })
    .from(messagesTable)
    .innerJoin(conversations, eq(messagesTable.conversationId, conversations.id))
    .where(and(eq(messagesTable.id, messageId), eq(conversations.userId, user.id)))
    .limit(1);
  if (!row) return Response.json({ error: '消息不存在' }, { status: 404 });
  await db.delete(messagesTable).where(eq(messagesTable.id, messageId));
  return Response.json({ ok: true });
}
