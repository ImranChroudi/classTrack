import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key =
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY

/**
 * Supabase is optional: the workspace works in local demo mode when these
 * variables are absent. Importing this module must never crash the app.
 */
export const hasSupabaseConfig = Boolean(url && key)

/**
 * Native Clerk ↔ Supabase integration: pass a callback that returns the
 * current Clerk session token. Supabase validates it as a third-party auth
 * provider, so no `supabase` JWT template is needed.
 */
export function createSupabaseClient({ accessToken } = {}) {
  if (!hasSupabaseConfig) return null
  return createClient(url, key, {
    auth: { persistSession: !accessToken, autoRefreshToken: !accessToken },
    ...(accessToken ? { accessToken } : {}),
  })
}

/** Default client: uses a Supabase Auth session when one exists. */
export const supabase = createSupabaseClient()
