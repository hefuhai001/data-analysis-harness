/**
 * 作用：前台布局，仅负责登录校验；用户端已融合为工作台单页应用，
 *       全部界面（项目/对话/资源中心/账单）由 WorkspaceClient 内的视图切换承载。
 * 位置：app/(site)/ 分组下所有页面。
 * 输入：children；读取当前用户。
 * 输出：children；未登录时 redirect('/login')。
 */
import { redirect } from 'next/navigation';
import { getUser } from '@/lib/auth';

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const user = await getUser();
  if (!user) redirect('/login');
  return children;
}
