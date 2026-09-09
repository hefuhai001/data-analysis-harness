/**
 * 作用：项目工作台页（项目列表与对话界面融合后的统一入口）。
 * 位置：路由 /projects（支持 ?project=id 预选项目，兼容旧详情页链接）。
 * 输入：无（登录校验由 (site)/layout 负责；email/role 供侧边栏用户菜单）。
 * 输出：<WorkspaceClient /> JSX（useSearchParams 需 Suspense边界）。
 */
import { Suspense } from 'react';
import { getUser } from '@/lib/auth';
import WorkspaceClient from '@/components/WorkspaceClient';

export default async function ProjectsPage() {
  const user = await getUser();
  return (
    <Suspense>
      <WorkspaceClient email={user?.email ?? ''} role={user?.role ?? 'user'} />
    </Suspense>
  );
}
