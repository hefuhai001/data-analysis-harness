/**
 * 作用：管理后台首页，渲染模型管理组件。
 * 位置：路由 /admin。
 * 输入：无（权限校验由 admin/layout 负责）。
 * 输出：<AdminModels /> JSX。
 */
import AdminModels from '@/components/AdminModels';
export default function AdminPage() { return <AdminModels />; }
