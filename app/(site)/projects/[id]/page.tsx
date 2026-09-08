/**
 * 作用：项目对话页，校验项目归属后渲染该项目聊天界面。
 * 位置：路由 /projects/[id]。
 * 输入：路径参数 id（项目 ID）；读取当前用户与默认模型。
 * 输出：<ChatClient /> JSX；未登录/项目不存在或不属于本人时 redirect。
 */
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
  const model = await getEnabledModel(user.id);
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
