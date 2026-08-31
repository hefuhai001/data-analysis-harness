// 项目对话页：校验项目归属后渲染该项目内的聊天界面
import { redirect } from 'next/navigation';
import { getUser } from '@/lib/auth';
import { getOwnedProject } from '@/lib/projects';
import { getEnabledModel } from '@/lib/agent';
import ChatClient from '@/components/ChatClient';

export default async function ProjectChatPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await getUser();
  if (!user) redirect('/login');
  const { id } = await params;
  const projectId = Number(id);
  if (!Number.isInteger(projectId) || projectId <= 0) redirect('/projects');
  const project = await getOwnedProject(user.id, projectId);
  if (!project) redirect('/projects');
  const model = await getEnabledModel();
  return (
    <ChatClient
      email={user.email}
      role={user.role}
      balance={user.balance}
      modelName={model?.displayName ?? null}
      projectId={project.id}
      projectName={project.name}
    />
  );
}
