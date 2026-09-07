/**
 * 作用：资源中心页，渲染资源中心客户端组件。
 * 位置：路由 /resources。
 * 输入：无。
 * 输出：带页面内边距的 <ResourceCenter /> JSX。
 */
import ResourceCenter from '@/components/ResourceCenter';

export default function ResourcesPage() {
  return (
    <div className="px-4 py-8 sm:px-6">
      <ResourceCenter />
    </div>
  );
}
