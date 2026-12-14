'use client'

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import type { User as SupabaseUser } from '@supabase/supabase-js'
import { createUserSession, fetchUserProfile, type DemoSession } from '@/lib/auth-service'
import { getSupabaseClient, isSupabaseConfigured } from '@/lib/supabase/client'

interface AuthContextValue {
  session: DemoSession | null
  loading: boolean
  configured: boolean
  error: string | null
  refreshSession: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const configured = isSupabaseConfigured()
  const [authUser, setAuthUser] = useState<SupabaseUser | null>(null)
  const [session, setSession] = useState<DemoSession | null>(null)
  const [authLoading, setAuthLoading] = useState(true)
  const [profileLoading, setProfileLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [profileSettledUserId, setProfileSettledUserId] = useState<string | null>(null)

  useEffect(() => {
    if (!configured) {
      setAuthLoading(false)
      return
    }

    let active = true
    const supabase = getSupabaseClient()
    const { data: authListener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return
      setAuthUser(nextSession?.user ?? null)
      setAuthLoading(false)
      setError(null)
    })

    void supabase.auth.getSession().then(({ data, error: sessionError }) => {
      if (!active) return
      if (sessionError) throw sessionError
      setAuthUser(data.session?.user ?? null)
      setAuthLoading(false)
    }).catch((sessionError: unknown) => {
      if (!active) return
      setError(sessionError instanceof Error ? sessionError.message : 'Unable to read the Supabase session.')
      setAuthLoading(false)
    })

    return () => {
      active = false
      authListener.subscription.unsubscribe()
    }
  }, [configured])

  useEffect(() => {
    if (!authUser) {
      setSession(null)
      setProfileLoading(false)
      setProfileSettledUserId(null)
      return
    }

    let active = true
    setProfileLoading(true)
    void fetchUserProfile(authUser)
      .then((profile) => {
        if (active) {
          setSession(createUserSession(authUser, profile))
          setError(null)
        }
      })
      .catch((profileError: unknown) => {
        if (active) {
          setSession(null)
          setError(profileError instanceof Error ? profileError.message : 'Unable to load your profile.')
        }
      })
      .finally(() => {
        if (active) {
          setProfileLoading(false)
          setProfileSettledUserId(authUser.id)
        }
      })

    return () => {
      active = false
    }
  }, [authUser])

  const profileSettled = authUser ? profileSettledUserId === authUser.id : true

  const refreshSession = useCallback(async () => {
    if (!authUser) return
    setProfileLoading(true)
    try {
      const profile = await fetchUserProfile(authUser)
      setSession(createUserSession(authUser, profile))
      setError(null)
    } catch (refreshError) {
      setError(refreshError instanceof Error ? refreshError.message : 'Unable to refresh your profile.')
      throw refreshError
    } finally {
      setProfileLoading(false)
    }
  }, [authUser])

  const value = useMemo(
    () => ({
      session,
      loading: authLoading || profileLoading || (Boolean(authUser) && !profileSettled),
      configured,
      error,
      refreshSession,
    }),
    [session, authLoading, profileLoading, authUser, profileSettled, configured, error, refreshSession],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used within AuthProvider.')
  return context
}
