import type { Json } from './json'

type Table<Row, Insert, Update> = {
  Row: Row
  Insert: Insert
  Update: Update
  Relationships: []
}

export type ProfileRow = {
  id: string
  full_name: string
  profession: string
  business_name: string
  bio: string
  portfolio_url: string
  preferred_language: string
  timezone: string
  preferences: Json
  created_at: string
  updated_at: string
}

export type ProjectRow = {
  id: string
  owner_id: string
  legacy_id: string | null
  name: string
  description: string
  project_type: string
  readiness_label: string
  original_request: string
  analysis_result: Json
  original_brief: Json
  selected_question_ids: Json
  deliverables: Json
  clarification_log: Json
  analysis_version: number
  version: number
  primary_industry: string | null
  secondary_industries: Json
  knowledge_pack_version: string | null
  in_review_history: boolean
  archived_at: string | null
  workspace_data: Json
  created_at: string
  updated_at: string
}

export type ProjectVersionRow = {
  id: string
  owner_id: string
  project_id: string
  version: number
  change_type: string
  snapshot: Json
  created_at: string
}

export type ProjectMembershipRow = {
  id: string
  project_id: string
  owner_id: string
  member_id: string | null
  invite_email: string | null
  role: 'client' | 'collaborator'
  invited_by: string
  accepted_at: string | null
  created_at: string
}

export interface Database {
  public: {
    Tables: {
      profiles: Table<
        ProfileRow,
        Partial<Omit<ProfileRow, 'created_at' | 'updated_at'>> & { id: string },
        Partial<Omit<ProfileRow, 'id' | 'created_at'>>
      >
      projects: Table<
        ProjectRow,
        Partial<Omit<ProjectRow, 'created_at' | 'updated_at' | 'version'>> & { owner_id: string; name: string; original_request: string },
        Partial<Omit<ProjectRow, 'id' | 'owner_id' | 'created_at'>>
      >
      project_versions: Table<
        ProjectVersionRow,
        Partial<Omit<ProjectVersionRow, 'id' | 'created_at'>>,
        never
      >
      project_memberships: Table<
        ProjectMembershipRow,
        Partial<Omit<ProjectMembershipRow, 'id' | 'created_at'>> & { project_id: string; owner_id: string; invited_by: string },
        Partial<Omit<ProjectMembershipRow, 'id' | 'project_id' | 'owner_id' | 'created_at'>>
      >
    }
    Views: Record<string, never>
    Functions: Record<string, never>
    Enums: Record<string, never>
    CompositeTypes: Record<string, never>
  }
}
