import { createPublicSupabaseClient, isSupabaseConfigured } from './supabase'
import { createDemoBackend } from './demo/backend'
import { toError } from './supabase'

let cached = null

const demoAuth =
  import.meta.env.VITE_DEMO_AUTH === 'true' || !import.meta.env.VITE_CLERK_PUBLISHABLE_KEY

export async function getPublicApi() {
  if (cached) return cached

  const client = !demoAuth && isSupabaseConfigured ? createPublicSupabaseClient() : null
  if (client) {
    try {
      const { error } = await client.rpc('app_health')
      if (!error) {
        cached = {
          mode: 'cloud',
          async getPublicSession(token) {
            const { data, error: rpcError } = await client.rpc('public_session', { p_token: token })
            if (rpcError) throw toError(rpcError)
            return data
          },
          async checkIn(token, studentNumber) {
            const { data, error: rpcError } = await client.rpc('public_check_in', {
              p_token: token,
              p_student_number: studentNumber,
            })
            if (rpcError) throw toError(rpcError)
            return data
          },
        }
        return cached
      }
    } catch {
      /* fall through to demo */
    }
  }

  const demo = createDemoBackend()
  cached = {
    mode: 'demo',
    getPublicSession: (token) => demo.getPublicSession(token),
    checkIn: (token, studentNumber) => demo.publicCheckIn(token, studentNumber),
  }
  return cached
}

export function extractToken(value = '') {
  const raw = String(value).trim()
  if (!raw) return ''
  try {
    const url = new URL(raw)
    return url.searchParams.get('token') ?? raw
  } catch {
    return raw
  }
}
