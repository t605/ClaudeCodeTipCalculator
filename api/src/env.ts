// Values Cloudflare passes to the Worker: plain vars from wrangler.jsonc and, from later stages,
// secrets and the D1 database binding.
export interface Env {
  /** Commit the deployed code came from; "local" when run with wrangler dev. */
  COMMIT_SHA: string
  /** Frankfurter address; empty means the public https://api.frankfurter.dev/v2. */
  FRANKFURTER_URL?: string
  /** The D1 database (binding DB in wrangler.jsonc). */
  DB?: D1Database
  /** Secrets, set in Cloudflare (Settings > Variables and Secrets) and locally in api/.dev.vars. */
  ADMIN_PASSWORD?: string
  DEMO_PASSWORD?: string
  /** Signs the login tokens; at least 32 characters. */
  TOKEN_SECRET?: string
}

export type AppEnv = {
  Bindings: Env
  Variables: { user: { username: string; role: 'admin' | 'user' } }
}
