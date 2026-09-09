/**
 * 作用：项目对话旧路由，统一收敛到融合后的工作台界面。
 * 位置：路由 /projects/[id] → redirect /projects?project=id。
 * 输入：路径参数 id（项目 ID）。
 * 输出：重定向响应；未登录由 (site)/layout 先行处理。
 */
import { redirect } from 'next/navigation';

export default async function ProjectChatPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const projectId = Number(id);
  if (!Number.isInteger(projectId) || projectId <= 0) redirect('/projects');
  redirect(`/projects?project=${projectId}`);
}
