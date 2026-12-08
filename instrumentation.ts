export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { setupDemoData } = await import('./lib/demo-data')
    setupDemoData()
  }
}
