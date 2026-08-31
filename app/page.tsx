import { redirect } from 'next/navigation';
import { getUser } from '@/lib/auth';
import { getEnabledModel } from '@/lib/agent';
import ChatClient from '@/components/ChatClient';

export default async function Home() {
  const user = await getUser();
  if (!user) redirect('/login');
  const model = await getEnabledModel();
  return (
    <ChatClient
      email={user.email}
      role={user.role}
      balance={user.balance}
      modelName={model?.displayName ?? null}
    />
  );
}
