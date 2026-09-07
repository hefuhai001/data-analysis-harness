/**
 * 作用：获取指定会话及其全部消息，或删除该会话（连带删除其消息）。
 * 位置：components/ChatClient.tsx（加载历史）、ProjectsClient.tsx（删除会话）。
 * 输入：路径参数 id（会话 ID）。
 * 输出：GET→{ conversation, messages }；DELETE→{ ok: true }；不存在 404，未登录 401。
 */
import { and, asc, eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { conversations, messages } from '@/lib/db/schema';
import { getUser, unauthorized } from '@/lib/auth';

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, ctx: Ctx) {
  const user = await getUser();
  if (!user) return unauthorized();
  const { id } = await ctx.params;
  const [conv] = await db.select().from(conversations)
    .where(and(eq(conversations.id, Number(id)), eq(conversations.userId, user.id)));
  if (!conv) return Response.json({ error: '不存在' }, { status: 404 });
  const msgs = await db.select().from(messages)
    .where(eq(messages.conversationId, conv.id)).orderBy(asc(messages.id));
  return Response.json({ conversation: conv, messages: msgs });
}

export async function DELETE(_req: Request, ctx: Ctx) {
  const user = await getUser();
  if (!user) return unauthorized();
  const { id } = await ctx.params;
  const [conv] = await db.select().from(conversations)
    .where(and(eq(conversations.id, Number(id)), eq(conversations.userId, user.id)));
  if (!conv) return Response.json({ error: '不存在' }, { status: 404 });
  await db.delete(messages).where(eq(messages.conversationId, conv.id));
  await db.delete(conversations).where(eq(conversations.id, conv.id));
  return Response.json({ ok: true });
}
