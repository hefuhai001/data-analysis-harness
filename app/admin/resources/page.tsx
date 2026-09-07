/**
 * 作用：管理端资源管理页，查看并管理全部用户的沙箱文件。
 * 位置：路由 /admin/resources。
 * 输入：无。
 * 输出：标题区 + <AdminResources /> JSX。
 */
import AdminResources from '@/components/AdminResources';

export default function AdminResourcesPage() {
  return (
    <div>
      <div className="mb-8">
        <h1 className="text-2xl font-semibold tracking-tight">资源管理</h1>
        <p className="mt-1 text-sm text-muted">全部用户在沙箱中生成的分析结果文件</p>
      </div>
      <AdminResources />
    </div>
  );
}
