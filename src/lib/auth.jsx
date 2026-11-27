import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { useAuth as useClerkAuth, useClerk, useUser } from '@clerk/react'
import { createSupabaseClient, hasSupabaseConfig } from './supabase'

const AuthContext = createContext(null)

function splitName(user) {
  const first = user?.firstName || user?.unsafeMetadata?.first_name || ''
  const last = user?.lastName || user?.unsafeMetadata?.last_name || ''
  if (first || last) return { firstName: first || 'New', lastName: last || 'User' }
  const full = (user?.fullName || '').trim()
  if (!full) return { firstName: 'New', lastName: 'User' }
  const parts = full.split(/\s+/)
  return { firstName: parts[0], lastName: parts.slice(1).join(' ') || 'User' }
}

function normalizeRole(value, fallback = 'student') {
  return value === 'teacher' || value === 'admin' || value === 'student' ? value : fallback
}

function normalizeStatus(value, fallback = 'active') {
  return value === 'invited' || value === 'suspended' || value === 'active' ? value : fallback
}

export function AuthProvider({ children }) {
  const { isLoaded, isSignedIn, signOut: clerkSignOut, getToken } = useClerkAuth()
  const { user } = useUser()
  const clerk = useClerk()

  const userId = user?.id ?? ''
  const syncedRef = useRef('')
  const [dbProfile, setDbProfile] = useState(null)
  const [profileSyncing, setProfileSyncing] = useState(false)
  const [profileError, setProfileError] = useState('')

  // Clerk authenticates the user; Supabase stores the application profile.
  // On every sign-in/sign-up we exchange the signed Clerk token for a profile
  // row linked by clerk_id. The database result becomes the authoritative
  // role/status source for the rest of the app.
  useEffect(() => {
    if (!isLoaded) return undefined
    if (!isSignedIn || !userId) {
      syncedRef.current = ''
      return undefined
    }
    if (!hasSupabaseConfig || syncedRef.current === userId) return undefined

    let cancelled = false
    syncedRef.current = userId
    setProfileSyncing(true)

    const syncProfile = async () => {
      try {
        // Native Clerk ↔ Supabase integration: the default Clerk session token
        // is accepted directly by Supabase (no JWT template required).
        const token = await getToken()
        if (!token) {
          throw new Error('Enable the Clerk provider in Supabase and sign in again to sync your profile.')
        }
        const client = createSupabaseClient({
          accessToken: async () => (await getToken()) ?? null,
        })
        const { data, error } = await client.rpc('rpc_sync_clerk_profile')
        if (error) throw new Error(error.message || 'Supabase rejected the profile sync.')
        if (!cancelled) {
          setDbProfile({ ...data, clerk_id: data?.clerk_id || userId })
          setProfileError('')
        }
      } catch (error) {
        // eslint-disable-next-line no-console
        console.error('ClassTrack profile sync failed', error)
        if (!cancelled) setProfileError(error?.message || 'Unable to sync your profile with Supabase.')
      } finally {
        if (!cancelled) setProfileSyncing(false)
      }
    }

    syncProfile()
    return () => {
      cancelled = true
    }
  }, [getToken, isLoaded, isSignedIn, userId])

  // A profile from a previous account must never be used after account switch
  // or sign-out; the RPC echoes clerk_id so it can be checked cheaply.
  const activeDbProfile = dbProfile?.clerk_id === userId ? dbProfile : null
  const activeProfileError = isSignedIn ? profileError : ''
  const activeSyncing = Boolean(isSignedIn && profileSyncing && !activeDbProfile)

  const email = user?.primaryEmailAddress?.emailAddress || user?.emailAddresses?.[0]?.emailAddress || ''
  const { firstName, lastName } = splitName(user)
  // publicMetadata is signed by Clerk and cannot be edited by the user;
  // unsafeMetadata is client-writable and must never grant permissions.
  const clerkRole = normalizeRole(user?.publicMetadata?.role)
  const clerkStatus = normalizeStatus(user?.publicMetadata?.status)

  const profile = useMemo(() => {
    if (!user) return null
    const fallback = {
      id: user.id,
      clerk_id: user.id,
      institution_id: user?.publicMetadata?.institution_id || null,
      role: clerkRole,
      first_name: firstName,
      last_name: lastName,
      email,
      status: clerkStatus,
    }
    if (!activeDbProfile?.id) return fallback
    return {
      ...fallback,
      id: activeDbProfile.id,
      clerk_id: activeDbProfile.clerk_id || user.id,
      institution_id: activeDbProfile.institution_id || fallback.institution_id,
      role: normalizeRole(activeDbProfile.role, clerkRole),
      status: normalizeStatus(activeDbProfile.status, clerkStatus),
      first_name: activeDbProfile.first_name || firstName,
      last_name: activeDbProfile.last_name || lastName,
      email: activeDbProfile.email || email,
    }
  }, [activeDbProfile, clerkRole, clerkStatus, email, firstName, lastName, user])

  const value = useMemo(
    () => ({
      session: isSignedIn && user ? { user: { id: user.id, email } } : null,
      profile,
      role: profile?.status === 'active' ? profile.role : null,
      loading: !isLoaded || activeSyncing,
      profileError: activeProfileError,
      profileSyncing: activeSyncing,
      authError: '',
      clerkUser: user,
      isSignedIn: Boolean(isSignedIn),
      /**
       * Clerk ↔ Supabase bridge. The native Clerk provider in Supabase accepts
       * the default Clerk session token. RPCs resolve the caller via the JWT
       * `sub` claim and public.profiles.clerk_id.
       */
      getSupabaseToken: async () => {
        if (!user) return null
        try {
          return await getToken()
        } catch {
          return null
        }
      },
      signIn: async (emailAddress, password) => {
        try {
          const result = await clerk.client.signIn.create({ identifier: emailAddress, password })
          if (result.status === 'complete') {
            await clerk.setActive({ session: result.createdSessionId })
            return { error: null }
          }
          return { error: { message: 'Additional sign-in steps are required in Clerk. Complete them in Clerk Dashboard configuration.' } }
        } catch (error) {
          return { error: { message: error?.errors?.[0]?.longMessage || error?.errors?.[0]?.message || error.message || 'Unable to sign in.' } }
        }
      },
      signUp: async (emailAddress, password, meta) => {
        try {
          const result = await clerk.client.signUp.create({
            emailAddress,
            password,
            firstName: meta?.first_name,
            lastName: meta?.last_name,
            // Public signup may request a teacher account, but it is stored as
            // requested_role in client-writable metadata. The server-side sync
            // treats a requested teacher account as invited until an
            // administrator activates it. Granted roles still come from signed
            // publicMetadata only.
            unsafeMetadata: {
              first_name: meta?.first_name,
              last_name: meta?.last_name,
              requested_role: meta?.role === 'teacher' ? 'teacher' : 'student',
            },
          })
          if (result.status === 'complete') {
            await clerk.setActive({ session: result.createdSessionId })
            return { data: { session: { id: result.createdSessionId } }, error: null }
          }
          await result.prepareEmailAddressVerification({ strategy: 'email_code' })
          return { data: { session: null }, error: null, verificationRequired: true }
        } catch (error) {
          return { data: {}, error: { message: error?.errors?.[0]?.longMessage || error?.errors?.[0]?.message || error.message || 'Unable to create your account.' } }
        }
      },
      verifySignUpCode: async (code) => {
        try {
          const result = await clerk.client.signUp.attemptEmailAddressVerification({ code })
          if (result.status === 'complete') {
            await clerk.setActive({ session: result.createdSessionId })
            return { error: null }
          }
          return { error: { message: 'Verification incomplete. Please check the code and try again.' } }
        } catch (error) {
          return { error: { message: error?.errors?.[0]?.longMessage || error?.errors?.[0]?.message || error.message || 'Unable to verify code.' } }
        }
      },
      signOut: async () => {
        try {
          await clerkSignOut()
          return { error: null }
        } catch (error) {
          return { error: { message: error.message || 'Unable to sign out.' } }
        }
      },
      resetPassword: async (emailAddress) => {
        try {
          await clerk.client.signIn.create({ strategy: 'reset_password_email_code', identifier: emailAddress })
          return { error: null }
        } catch (error) {
          return { error: { message: error?.errors?.[0]?.longMessage || error?.errors?.[0]?.message || error.message || 'Unable to request a password reset.' } }
        }
      },
      updatePassword: async (password) => {
        try {
          if (!user) return { error: { message: 'No signed-in user.' } }
          await user.updatePassword({ newPassword: password })
          return { error: null }
        } catch (error) {
          return { error: { message: error?.errors?.[0]?.longMessage || error?.errors?.[0]?.message || error.message || 'Unable to update your password.' } }
        }
      },
      updateProfile: async ({ firstName: fn, lastName: ln }) => {
        try {
          if (!user) return { error: { message: 'No signed-in user.' } }
          await user.update({ firstName: fn, lastName: ln, unsafeMetadata: { ...user.unsafeMetadata, first_name: fn, last_name: ln } })
          return { error: null }
        } catch (error) {
          return { error: { message: error?.errors?.[0]?.longMessage || error?.errors?.[0]?.message || error.message || 'Unable to update profile.' } }
        }
      },
    }),
    [activeProfileError, activeSyncing, clerk, clerkSignOut, email, getToken, isLoaded, isSignedIn, profile, user],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
