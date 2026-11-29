import { createClient } from '@supabase/supabase-js'

export const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL ?? ''
export const SUPABASE_KEY =
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? import.meta.env.VITE_SUPABASE_ANON_KEY ?? ''

export const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_KEY)

export function createSupabaseClient(getToken) {
  if (!isSupabaseConfigured) return null
  return createClient(SUPABASE_URL, SUPABASE_KEY, {
    accessToken: async () => {
      try {
        return (await getToken()) ?? null
      } catch {
        return null
      }
    },
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    global: {
      headers: { 'x-application-name': 'classtrack' },
    },
  })
}

export function createPublicSupabaseClient() {
  if (!isSupabaseConfigured) return null
  return createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  })
}

export const SCHEMA_ERROR_CODES = new Set(['42P01', '42883', 'PGRST202', 'PGRST205', 'PGRST204'])

export function isSchemaMissing(error) {
  if (!error) return false
  if (SCHEMA_ERROR_CODES.has(error.code)) return true
  const message = String(error.message ?? '').toLowerCase()
  return (
    message.includes('could not find the function') ||
    message.includes('does not exist') ||
    message.includes('schema cache') ||
    message.includes('relation') && message.includes('not found')
  )
}

export function toError(error, fallback = 'Something went wrong.') {
  if (!error) return new Error(fallback)
  const message =
    error.message ||
    error.error_description ||
    error.details ||
    (typeof error === 'string' ? error : fallback)
  const mapped = new Error(message)
  mapped.code = error.code ?? 'unknown'
  mapped.details = error.details
  return mapped
}
