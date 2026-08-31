// 聊天主页：未登录跳转到登录页，已登录则加载当前启用模型并渲染聊天客户端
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
