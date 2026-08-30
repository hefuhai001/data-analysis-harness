export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { startIdleReaper } = await import('./lib/sandbox');
    const { seedAdmin } = await import('./lib/db/seed');
    startIdleReaper();
    await seedAdmin();
  }
}
