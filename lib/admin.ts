import { getUser, forbidden, type SessionUser } from '@/lib/auth';

export async function requireAdmin(): Promise<SessionUser | null> {
  const user = await getUser();
  if (!user || user.role !== 'admin') return null;
  return user;
}

export { forbidden };
