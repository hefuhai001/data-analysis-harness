// Next.js 服务端启动钩子：仅在 Node.js 运行时启动空闲容器回收器并播种初始管理员
export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { startIdleReaper } = await import('./lib/sandbox');
    const { seedAdmin } = await import('./lib/db/seed');
    startIdleReaper();
    try {
      await seedAdmin();
    } catch (e) {
      console.error('[seed-admin]', e);
    }
  }
}
