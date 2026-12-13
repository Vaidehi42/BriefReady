import type { User, UserPreferences, UserProfile } from './models'
import type { User as SupabaseUser } from '@supabase/supabase-js'
import { getSupabaseClient } from './supabase/client'
import type { Json } from './supabase/json'
import type { ProfileRow } from './supabase/database.types'

export const DEMO_USER: User = {
  id: 'demo-user-1',
  name: 'Alex Morgan',
  email: 'alex.morgan@briefready.demo',
  createdAt: 'Dec 2026',
}

export const DEFAULT_PROFILE: UserProfile = {
  userId: DEMO_USER.id,
  profession: 'Freelance Web & Product Designer',
  businessName: 'Morgan Studio',
  bio: 'Helping small businesses turn rough ideas into clear, build-ready project scopes.',
  portfolioUrl: 'https://morganstudio.example',
  preferredLanguage: 'English',
  timezone: 'UTC+0',
}

export const DEFAULT_PREFERENCES: UserPreferences = {
  userId: DEMO_USER.id,
  defaultAnalysisEngine: 'deterministic',
  preferredQuestionWording: 'technical',
  defaultExportFormat: 'client',
  inspectorDefaultOpen: true,
  reducedMotion: false,
}

export interface DemoSession {
  authenticated: boolean
  user: User
  profile: UserProfile
  preferences: UserPreferences
  isDemo?: boolean
}

let sessionState: DemoSession = {
  authenticated: process.env.NODE_ENV !== 'production',
  user: DEMO_USER,
  profile: DEFAULT_PROFILE,
  preferences: DEFAULT_PREFERENCES,
}

export function getDemoSession(): DemoSession {
  return sessionState
}

export function signInDemo(): DemoSession {
  sessionState = { ...sessionState, authenticated: true }
  return sessionState
}

export function signOutDemo(): DemoSession {
  sessionState = { ...sessionState, authenticated: false }
  return sessionState
}

export function updateDemoProfile(patch: Partial<UserProfile> & { name?: string }): DemoSession {
  const { name, ...profilePatch } = patch
  sessionState = {
    ...sessionState,
    user: name ? { ...sessionState.user, name } : sessionState.user,
    profile: { ...sessionState.profile, ...profilePatch },
  }
  return sessionState
}

export function updateDemoPreferences(patch: Partial<UserPreferences>): DemoSession {
  sessionState = {
    ...sessionState,
    preferences: { ...sessionState.preferences, ...patch },
  }
  return sessionState
}

export function createUserSession(user: SupabaseUser, profile: ProfileRow): DemoSession {
  const preferences = parsePreferences(profile.preferences, user.id)
  return {
    authenticated: process.env.NODE_ENV !== 'production',
    isDemo: false,
    user: {
      id: user.id,
      name: profile.full_name || user.user_metadata.full_name || user.email || 'BriefReady user',
      email: user.email ?? '',
      createdAt: new Date(user.created_at).toLocaleDateString(undefined, {
        month: 'short',
        year: 'numeric',
      }),
    },
    profile: {
      userId: user.id,
      profession: profile.profession,
      businessName: profile.business_name,
      bio: profile.bio,
      portfolioUrl: profile.portfolio_url,
      preferredLanguage: profile.preferred_language,
      timezone: profile.timezone,
    },
    preferences,
  }
}

function parsePreferences(value: Json, userId: string): UserPreferences {
  const defaults: UserPreferences = { ...DEFAULT_PREFERENCES, userId }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return defaults
  const prefs = value as Record<string, Json | undefined>
  return {
    ...defaults,
    defaultAnalysisEngine:
      prefs.defaultAnalysisEngine === 'ai' ? 'ai' : 'deterministic',
    preferredQuestionWording:
      prefs.preferredQuestionWording === 'client' ? 'client' : 'technical',
    defaultExportFormat: prefs.defaultExportFormat === 'internal' ? 'internal' : 'client',
    inspectorDefaultOpen:
      typeof prefs.inspectorDefaultOpen === 'boolean'
        ? prefs.inspectorDefaultOpen
        : defaults.inspectorDefaultOpen,
    reducedMotion:
      typeof prefs.reducedMotion === 'boolean' ? prefs.reducedMotion : defaults.reducedMotion,
  }
}

export async function fetchUserProfile(user: SupabaseUser): Promise<ProfileRow> {
  const supabase = getSupabaseClient()
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .maybeSingle()
  if (error) throw error
  if (data) return data

  const { data: created, error: createError } = await supabase
    .from('profiles')
    .upsert(
      {
        id: user.id,
        full_name: user.user_metadata.full_name ?? user.email ?? '',
      },
      { onConflict: 'id' },
    )
    .select('*')
    .single()
  if (createError) throw createError
  return created
}

export async function signInWithPassword(email: string, password: string): Promise<void> {
  const { error } = await getSupabaseClient().auth.signInWithPassword({ email, password })
  if (error) throw error
}

export async function signUpWithPassword(
  name: string,
  email: string,
  password: string,
): Promise<boolean> {
  const { data, error } = await getSupabaseClient().auth.signUp({
    email,
    password,
    options: {
      data: { full_name: name },
      emailRedirectTo: `${window.location.origin}/workspace`,
    },
  })
  if (error) throw error
  return Boolean(data.session)
}

export async function signOut(): Promise<void> {
  const { error } = await getSupabaseClient().auth.signOut()
  if (error) throw error
}

export async function requestPasswordReset(email: string): Promise<void> {
  const { error } = await getSupabaseClient().auth.resetPasswordForEmail(email, {
    redirectTo: `${window.location.origin}/reset-password`,
  })
  if (error) throw error
}

export async function updatePassword(password: string): Promise<void> {
  const { error } = await getSupabaseClient().auth.updateUser({ password })
  if (error) throw error
}

export async function saveUserProfile(
  userId: string,
  patch: Partial<UserProfile> & { name?: string },
): Promise<void> {
  const { name, ...profile } = patch
  const { error } = await getSupabaseClient()
    .from('profiles')
    .update({
      ...(name !== undefined ? { full_name: name } : {}),
      ...(profile.profession !== undefined ? { profession: profile.profession } : {}),
      ...(profile.businessName !== undefined ? { business_name: profile.businessName } : {}),
      ...(profile.bio !== undefined ? { bio: profile.bio } : {}),
      ...(profile.portfolioUrl !== undefined ? { portfolio_url: profile.portfolioUrl } : {}),
      ...(profile.preferredLanguage !== undefined
        ? { preferred_language: profile.preferredLanguage }
        : {}),
      ...(profile.timezone !== undefined ? { timezone: profile.timezone } : {}),
    })
    .eq('id', userId)
  if (error) throw error
}

export async function saveUserPreferences(
  userId: string,
  preferences: UserPreferences,
): Promise<void> {
  const { error } = await getSupabaseClient()
    .from('profiles')
    .update({
      preferences: {
        defaultAnalysisEngine: preferences.defaultAnalysisEngine,
        preferredQuestionWording: preferences.preferredQuestionWording,
        defaultExportFormat: preferences.defaultExportFormat,
        inspectorDefaultOpen: preferences.inspectorDefaultOpen,
        reducedMotion: preferences.reducedMotion,
      },
    })
    .eq('id', userId)
  if (error) throw error
}
