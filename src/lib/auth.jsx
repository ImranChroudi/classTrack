import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { useAuth, useUser } from '@clerk/react'
import { createDemoBackend } from './demo/backend'
import { createCloudBackend } from './backend/cloud'
import { createSupabaseClient, isSchemaMissing, isSupabaseConfigured } from './supabase'

const IdentityContext = createContext(null)
const AuthContext = createContext(null)

export const useIdentity = () => {
  const context = useContext(IdentityContext)
  if (!context) throw new Error('useIdentity must be used inside an identity provider')
  return context
}

export const useAuthContext = () => {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuthContext must be used inside AuthProvider')
  return context
}

/* ------------------------------------------------------------------ */
/* Identity providers                                                  */
/* ------------------------------------------------------------------ */

export function ClerkIdentityProvider({ children }) {
  const { isLoaded, isSignedIn, userId, getToken, signOut } = useAuth()
  const { user, isLoaded: userLoaded } = useUser()

  const value = useMemo(
    () => ({
      isLoaded: isLoaded && userLoaded,
      isSignedIn: Boolean(isSignedIn),
      userId: userId ?? null,
      getToken,
      signOut,
      provider: 'clerk',
      fullName: user?.fullName ?? [user?.firstName, user?.lastName].filter(Boolean).join(' ') ?? '',
      email: user?.primaryEmailAddress?.emailAddress ?? '',
      avatarUrl: user?.imageUrl ?? '',
    }),
    [isLoaded, userLoaded, isSignedIn, userId, getToken, signOut, user],
  )

  return <IdentityContext.Provider value={value}>{children}</IdentityContext.Provider>
}

const LOCAL_USER_KEY = 'classtrack.demo.identity.v2'

export function LocalIdentityProvider({ children }) {
  const [localUser] = useState(() => {
    try {
      const raw = localStorage.getItem(LOCAL_USER_KEY)
      if (raw) return JSON.parse(raw)
    } catch {
      /* ignore */
    }
    const user = {
      userId: 'demo_clerk_user_teacher',
      fullName: 'Youssef El Amrani',
      email: 'y.elamrani@issa.ma',
      avatarUrl: '',
    }
    localStorage.setItem(LOCAL_USER_KEY, JSON.stringify(user))
    return user
  })

  const signOut = useCallback(() => {
    localStorage.removeItem('classtrack.auth.profile')
    window.location.href = '/'
  }, [])

  const value = useMemo(
    () => ({
      isLoaded: true,
      isSignedIn: true,
      userId: localUser.userId,
      getToken: async () => null,
      signOut,
      provider: 'local',
      fullName: localUser.fullName,
      email: localUser.email,
      avatarUrl: localUser.avatarUrl,
    }),
    [localUser, signOut],
  )

  return <IdentityContext.Provider value={value}>{children}</IdentityContext.Provider>
}

/* ------------------------------------------------------------------ */
/* Auth + backend provider                                             */
/* ------------------------------------------------------------------ */

const initial = {
  ready: false,
  loading: false,
  mode: null,
  backend: null,
  profile: null,
  institution: null,
  needsOnboarding: false,
  error: null,
  notice: null,
}

export function AuthProvider({ children }) {
  const identity = useIdentity()
  const [state, setState] = useState(initial)
  const runId = useRef(0)

  const supabase = useMemo(() => {
    if (!isSupabaseConfigured) return null
    return createSupabaseClient(identity.getToken)
  }, [identity.getToken])

  const boot = useCallback(
    async ({ role = null } = {}) => {
      if (!identity.isLoaded) return
      if (!identity.isSignedIn) {
        setState({ ...initial, ready: true })
        return
      }
      const currentRun = runId.current + 1
      runId.current = currentRun
      setState((prev) => ({ ...prev, loading: true, error: null, ready: prev.ready }))

      let mode = 'demo'
      let backend
      let notice = null

      if (supabase && identity.provider !== 'local') {
        try {
          const { error } = await supabase.rpc('app_health')
          if (!error) {
            mode = 'cloud'
          } else if (isSchemaMissing(error)) {
            notice =
              'Supabase is connected but the ClassTrack schema is missing. Run supabase/migrations/0001_classtrack_v2.sql in the Supabase SQL Editor, then reload. Using local demo for now.'
          } else {
            notice = `Supabase is unreachable (${error.message}). Showing a local demo workspace instead.`
          }
        } catch (error) {
          notice = `Supabase is unreachable (${error.message}). Showing a local demo workspace instead.`
        }
      }

      backend = mode === 'cloud' ? createCloudBackend(supabase) : createDemoBackend()

      try {
        const existing = await backend.getProfile(identity.userId, identity.email)
        if (runId.current !== currentRun) return

        if (!existing?.profile && !role) {
          setState({
            ready: true,
            loading: false,
            mode,
            backend,
            profile: null,
            institution: existing?.institution ?? null,
            needsOnboarding: true,
            error: null,
            notice,
          })
          return
        }

        const result = await backend.syncProfile({
          clerkId: identity.userId,
          fullName: identity.fullName,
          email: identity.email,
          avatarUrl: identity.avatarUrl,
          role,
        })
        if (runId.current !== currentRun) return

        setState({
          ready: true,
          loading: false,
          mode,
          backend,
          profile: result.profile,
          institution: result.institution,
          needsOnboarding: false,
          error: null,
          notice,
        })
      } catch (error) {
        if (runId.current !== currentRun) return
        if (mode === 'cloud' && isSchemaMissing(error)) {
          const demo = createDemoBackend()
          try {
            const existing = await demo.getProfile(identity.userId, identity.email)
            const result = existing?.profile || role
              ? await demo.syncProfile({
                  clerkId: identity.userId,
                  fullName: identity.fullName,
                  email: identity.email,
                  avatarUrl: identity.avatarUrl,
                  role,
                })
              : null
            setState({
              ready: true,
              loading: false,
              mode: 'demo',
              backend: demo,
              profile: result?.profile ?? null,
              institution: result?.institution ?? existing?.institution ?? null,
              needsOnboarding: !result?.profile,
              error: null,
              notice: 'The ClassTrack schema is not installed on Supabase yet. Running in local demo mode.',
            })
            return
          } catch {
            /* fall through to the error state */
          }
        }
        setState({
          ready: true,
          loading: false,
          mode,
          backend,
          profile: null,
          institution: null,
          needsOnboarding: false,
          error: error.message || 'Unable to load your workspace.',
          notice,
        })
      }
    },
    [identity, supabase],
  )

  useEffect(() => {
    if (!identity.isLoaded) return
    boot()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [identity.isLoaded, identity.isSignedIn, identity.userId])

  const completeOnboarding = useCallback(
    async ({ role, fullName, email }) => {
      if (!state.backend) throw new Error('The workspace is still starting. Try again in a moment.')
      const result = await state.backend.syncProfile({
        clerkId: identity.userId,
        fullName: fullName || identity.fullName,
        email: email || identity.email,
        avatarUrl: identity.avatarUrl,
        role,
      })
      if (role === 'teacher' && result.profile?.role !== 'teacher') {
        throw new Error(
          state.mode === 'cloud'
            ? 'Your Supabase project still forces new accounts to the student role. Run supabase/migrations/0002_self_service_teacher.sql in the Supabase SQL Editor, then click “Open my workspace” again.'
            : 'This demo identity is linked to a student profile, so the teacher role could not be applied.',
        )
      }
      setState((prev) => ({
        ...prev,
        ready: true,
        loading: false,
        profile: result.profile,
        institution: result.institution,
        needsOnboarding: false,
        error: null,
        mode: result.mode ?? prev.mode,
      }))
      return result
    },
    [state.backend, identity],
  )

  const refresh = useCallback(async () => {
    await boot()
  }, [boot])

  const signOut = useCallback(async () => {
    try {
      await state.backend?.signOut?.()
    } catch {
      /* ignore */
    }
    await identity.signOut()
  }, [identity, state.backend])

  const value = useMemo(
    () => ({
      ...state,
      user: {
        id: identity.userId,
        fullName: identity.fullName,
        email: identity.email,
        avatarUrl: identity.avatarUrl,
        provider: identity.provider,
      },
      completeOnboarding,
      refresh,
      signOut,
    }),
    [state, identity, completeOnboarding, refresh, signOut],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

/* ------------------------------------------------------------------ */
/* Route helpers                                                       */
/* ------------------------------------------------------------------ */

export const ROLE_HOME = {
  teacher: '/teacher/dashboard',
  admin: '/admin/overview',
  student: '/student/dashboard',
}

export function useRequireRole(role) {
  const auth = useAuthContext()
  const allowed = role ? auth.profile?.role === role : Boolean(auth.profile)
  return { ...auth, allowed }
}
