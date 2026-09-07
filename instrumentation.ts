/**
 * 作用：服务端启动钩子，Node 运行时启动沙箱空闲回收器并播种初始管理员。
 * 位置：Next.js 服务启动时自动执行（仅 NEXT_RUNTIME === 'nodejs'）。
 * 输入：无。
 * 输出：Promise<void>；播种失败时仅 console.error 记录。
 */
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
