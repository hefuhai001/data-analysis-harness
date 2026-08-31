// 会话接口：获取当前用户的会话列表、创建新会话
import { desc, eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { conversations } from '@/lib/db/schema';
import { getUser, unauthorized } from '@/lib/auth';

export async function GET() {
  const user = await getUser();
  if (!user) return unauthorized();
  const rows = await db.select().from(conversations)
    .where(eq(conversations.userId, user.id)).orderBy(desc(conversations.id));
  return Response.json(rows);
}

export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return unauthorized();
  const { title } = await req.json().catch(() => ({ title: undefined }));
  const [conv] = await db.insert(conversations).values({
    userId: user.id, title: title ?? '新对话',
  }).$returningId();
  const [row] = await db.select().from(conversations).where(eq(conversations.id, conv.id));
  return Response.json(row);
}
