import { desc, eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { usageRecords } from '@/lib/db/schema';
import { getUser, unauthorized } from '@/lib/auth';

export async function GET() {
  const user = await getUser();
  if (!user) return unauthorized();
  const rows = await db.select().from(usageRecords)
    .where(eq(usageRecords.userId, user.id)).orderBy(desc(usageRecords.id)).limit(100);
  return Response.json({ balance: user.balance, records: rows });
}
