// 资源中心页：需登录，按项目展示当前用户的全部分析结果文件
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getUser } from '@/lib/auth';
import ResourceCenter from '@/components/ResourceCenter';

export default async function ResourcesPage() {
  const user = await getUser();
  if (!user) redirect('/login');
  return (
    <main className="min-h-screen bg-background text-foreground">
      <div className="mx-auto max-w-4xl px-6 py-10">
        <div className="mb-8 flex items-center justify-between border-b border-border pb-6">
          <p className="text-sm text-muted">分析结果按项目归类，与项目沙箱目录一一对应</p>
          <Link href="/projects" className="text-sm text-muted transition-colors duration-150 hover:text-foreground">← 返回项目列表</Link>
        </div>
        <ResourceCenter />
      </div>
    </main>
  );
}
