// Entry point for Cloudflare Workers: HTTP requests go to the app; the nightly Cron Trigger
// (wrangler.jsonc, 03:00 UTC) puts the test data back to the start.
import { createApp } from './app'
import type { Env } from './env'
import { resetTestData } from './lib/reset'

const app = createApp()

export async function scheduled(_controller: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
  if (!env.DB) {
    console.warn('Nightly reset skipped: no database bound')
    return
  }
  ctx.waitUntil(resetTestData(env.DB).then((result) => console.log('Nightly reset done', result)))
}

export default { fetch: app.fetch, scheduled } satisfies ExportedHandler<Env>
