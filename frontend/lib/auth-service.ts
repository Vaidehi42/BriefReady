import type { User, UserPreferences, UserProfile } from './models'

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
}

let sessionState: DemoSession = {
  authenticated: true,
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
