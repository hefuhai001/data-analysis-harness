// 资源中心页：前台布局（(site)/layout）负责登录校验与头部导航，这里只渲染资源中心组件
import ResourceCenter from '@/components/ResourceCenter';

export default function ResourcesPage() {
  return (
    <div className="px-4 py-8 sm:px-6">
      <ResourceCenter />
    </div>
  );
}
