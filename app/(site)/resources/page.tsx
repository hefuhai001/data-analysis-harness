/**
 * 作用：资源中心旧路由，统一收敛到工作台 SPA（视图切换）。
 * 位置：路由 /resources → redirect /projects?view=resources。
 * 输入：无。
 * 输出：重定向响应；未登录由 (site)/layout 先行处理。
 */
import { redirect } from 'next/navigation';

export default function ResourcesPage() {
  redirect('/projects?view=resources');
}
