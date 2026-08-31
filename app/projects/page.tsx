// 项目列表页：未登录跳转登录，已登录渲染项目客户端组件
import { redirect } from 'next/navigation';
import { getUser } from '@/lib/auth';
import ProjectsClient from '@/components/ProjectsClient';

export default async function ProjectsPage() {
  const user = await getUser();
  if (!user) redirect('/login');
  return <ProjectsClient email={user.email} role={user.role} />;
}
