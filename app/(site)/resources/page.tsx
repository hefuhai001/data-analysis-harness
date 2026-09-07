/**
 * 作用：资源中心页，渲染资源中心客户端组件。
 * 位置：路由 /resources。
 * 输入：无。
 * 输出：<ResourceCenter /> JSX（内边距由组件内部统一控制）。
 */
import ResourceCenter from '@/components/ResourceCenter';

export default function ResourcesPage() {
  return <ResourceCenter />;
}
