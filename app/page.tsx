// 根路径：未登录跳转登录页，已登录跳转到项目列表页
import { redirect } from 'next/navigation';
import { getUser } from '@/lib/auth';

export default async function Home() {
  const user = await getUser();
  if (!user) redirect('/login');
  redirect('/projects');
}
