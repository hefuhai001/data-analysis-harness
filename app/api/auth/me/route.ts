import { getUser, unauthorized } from '@/lib/auth';

export async function GET() {
  const user = await getUser();
  if (!user) return unauthorized();
  return Response.json({ id: user.id, email: user.email, role: user.role, balance: user.balance });
}
