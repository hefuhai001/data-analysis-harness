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
