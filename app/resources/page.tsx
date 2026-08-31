// 资源中心页：需登录，展示当前用户的全部分析结果文件
import { redirect } from 'next/navigation';
import { getUser } from '@/lib/auth';
import ResourceCenter from '@/components/ResourceCenter';

export default async function ResourcesPage() {
  const user = await getUser();
  if (!user) redirect('/login');
  return (
    <main className="min-h-screen bg-background text-foreground">
      <div className="mx-auto max-w-6xl px-6 py-10">
        <div className="mb-8 border-b border-border pb-6">
          <h1 className="text-2xl font-semibold tracking-tight">资源中心</h1>
          <p className="mt-1 text-sm text-muted">汇总你在沙箱中生成的全部分析结果文件，可预览、下载与删除</p>
        </div>
        <ResourceCenter />
      </div>
    </main>
  );
}
