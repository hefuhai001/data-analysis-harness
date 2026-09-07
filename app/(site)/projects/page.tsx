/**
 * 作用：项目列表页，渲染项目列表客户端组件。
 * 位置：路由 /projects。
 * 输入：无（登录校验由 (site)/layout 负责）。
 * 输出：<ProjectsClient /> JSX。
 */
import ProjectsClient from '@/components/ProjectsClient';

export default function ProjectsPage() {
  return <ProjectsClient />;
}
