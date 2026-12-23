// Database types for the StudyBuddy schema, in the shape `supabase gen types typescript` produces.
// Regenerate after a migration: npx supabase gen types typescript --local > src/lib/supabase/database.types.ts

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  public: {
    Tables: {
      activity_log: {
        Row: {
          id: string
          user_id: string
          day: string
          kind: string
          title: string
          detail: string | null
          created_at: string
          plan_item_id: string | null
        }
        Insert: {
          id?: string
          user_id?: string
          day: string
          kind: string
          title: string
          detail?: string | null
          created_at?: string
          plan_item_id?: string | null
        }
        Update: {
          id?: string
          user_id?: string
          day?: string
          kind?: string
          title?: string
          detail?: string | null
          created_at?: string
          plan_item_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "activity_log_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      chapters: {
        Row: {
          id: string
          user_id: string
          subject_id: string
          name: string
          position: number
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id?: string
          subject_id: string
          name: string
          position?: number
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          subject_id?: string
          name?: string
          position?: number
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "chapters_subject_id_user_id_fkey"
            columns: ["subject_id", "user_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      daily_targets: {
        Row: {
          user_id: string
          day: string
          goal_minutes: number
        }
        Insert: {
          user_id?: string
          day: string
          goal_minutes: number
        }
        Update: {
          user_id?: string
          day?: string
          goal_minutes?: number
        }
        Relationships: [
          {
            foreignKeyName: "daily_targets_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      exam_plans: {
        Row: {
          user_id: string
          name: string | null
          exam_date: string | null
          starts_on: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          user_id?: string
          name?: string | null
          exam_date?: string | null
          starts_on?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          user_id?: string
          name?: string | null
          exam_date?: string | null
          starts_on?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "exam_plans_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      friendships: {
        Row: {
          id: string
          requester_id: string
          addressee_id: string
          status: string
          created_at: string
          responded_at: string | null
        }
        Insert: {
          id?: string
          requester_id?: string
          addressee_id: string
          status?: string
          created_at?: string
          responded_at?: string | null
        }
        Update: {
          id?: string
          requester_id?: string
          addressee_id?: string
          status?: string
          created_at?: string
          responded_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "friendships_addressee_id_fkey"
            columns: ["addressee_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "friendships_requester_id_fkey"
            columns: ["requester_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      group_members: {
        Row: {
          group_id: string
          user_id: string
          role: string
          joined_at: string
        }
        Insert: {
          group_id: string
          user_id: string
          role?: string
          joined_at?: string
        }
        Update: {
          group_id?: string
          user_id?: string
          role?: string
          joined_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_members_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "study_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      plan_items: {
        Row: {
          id: string
          user_id: string
          kind: string
          title: string
          note: string | null
          plan_date: string | null
          start_time: string | null
          duration_minutes: number | null
          due_at: string | null
          status: string
          completed_at: string | null
          subject_id: string | null
          topic_id: string | null
          position: number
          mandatory: boolean
          from_routine: boolean
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id?: string
          kind?: string
          title: string
          note?: string | null
          plan_date?: string | null
          start_time?: string | null
          duration_minutes?: number | null
          due_at?: string | null
          status?: string
          completed_at?: string | null
          subject_id?: string | null
          topic_id?: string | null
          position?: number
          mandatory?: boolean
          from_routine?: boolean
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          kind?: string
          title?: string
          note?: string | null
          plan_date?: string | null
          start_time?: string | null
          duration_minutes?: number | null
          due_at?: string | null
          status?: string
          completed_at?: string | null
          subject_id?: string | null
          topic_id?: string | null
          position?: number
          mandatory?: boolean
          from_routine?: boolean
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "plan_items_subject_id_user_id_fkey"
            columns: ["subject_id", "user_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "plan_items_topic_id_user_id_fkey"
            columns: ["topic_id", "user_id"]
            isOneToOne: false
            referencedRelation: "topics"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      profiles: {
        Row: {
          id: string
          username: string | null
          display_name: string
          avatar_url: string | null
          timezone: string
          daily_goal_minutes: number
          revision_ladder: number[]
          week_starts_on: number
          theme: string
          buddy_muted: boolean
          buddy_hidden: boolean
          onboarded_at: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id: string
          username?: string | null
          display_name: string
          avatar_url?: string | null
          timezone?: string
          daily_goal_minutes?: number
          revision_ladder?: number[]
          week_starts_on?: number
          theme?: string
          buddy_muted?: boolean
          buddy_hidden?: boolean
          onboarded_at?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          username?: string | null
          display_name?: string
          avatar_url?: string | null
          timezone?: string
          daily_goal_minutes?: number
          revision_ladder?: number[]
          week_starts_on?: number
          theme?: string
          buddy_muted?: boolean
          buddy_hidden?: boolean
          onboarded_at?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      revisions: {
        Row: {
          id: string
          user_id: string
          topic_id: string
          round: number
          total_rounds: number
          due_on: string
          completed_at: string | null
          outcome: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id?: string
          topic_id: string
          round: number
          total_rounds: number
          due_on: string
          completed_at?: string | null
          outcome?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          topic_id?: string
          round?: number
          total_rounds?: number
          due_on?: string
          completed_at?: string | null
          outcome?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "revisions_topic_id_user_id_fkey"
            columns: ["topic_id", "user_id"]
            isOneToOne: false
            referencedRelation: "topics"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      shared_status: {
        Row: {
          user_id: string
          presence: string
          activity: string | null
          status_date: string
          today_minutes: number
          goal_minutes: number
          updated_at: string
        }
        Insert: {
          user_id?: string
          presence?: string
          activity?: string | null
          status_date?: string
          today_minutes?: number
          goal_minutes?: number
          updated_at?: string
        }
        Update: {
          user_id?: string
          presence?: string
          activity?: string | null
          status_date?: string
          today_minutes?: number
          goal_minutes?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "shared_status_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      study_groups: {
        Row: {
          id: string
          name: string
          owner_id: string
          invite_code: string
          daily_commitment_minutes: number
          max_members: number
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          name: string
          owner_id?: string
          invite_code?: string
          daily_commitment_minutes?: number
          max_members?: number
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          name?: string
          owner_id?: string
          invite_code?: string
          daily_commitment_minutes?: number
          max_members?: number
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "study_groups_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      study_room_members: {
        Row: {
          room_id: string
          user_id: string
          subject: string | null
          note: string | null
          joined_at: string
          last_seen_at: string
          left_at: string | null
        }
        Insert: {
          room_id: string
          user_id?: string
          subject?: string | null
          note?: string | null
          joined_at?: string
          last_seen_at?: string
          left_at?: string | null
        }
        Update: {
          room_id?: string
          user_id?: string
          subject?: string | null
          note?: string | null
          joined_at?: string
          last_seen_at?: string
          left_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "study_room_members_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "study_rooms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "study_room_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      study_rooms: {
        Row: {
          id: string
          owner_id: string
          name: string
          privacy: string
          invite_code: string
          capacity: number
          focus_minutes: number
          break_minutes: number
          timer_phase: string
          timer_round: number
          timer_started_at: string | null
          timer_paused_at: string | null
          timer_version: number
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          owner_id?: string
          name: string
          privacy?: string
          invite_code?: string
          capacity?: number
          focus_minutes?: number
          break_minutes?: number
          timer_phase?: string
          timer_round?: number
          timer_started_at?: string | null
          timer_paused_at?: string | null
          timer_version?: number
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          owner_id?: string
          name?: string
          privacy?: string
          invite_code?: string
          capacity?: number
          focus_minutes?: number
          break_minutes?: number
          timer_phase?: string
          timer_round?: number
          timer_started_at?: string | null
          timer_paused_at?: string | null
          timer_version?: number
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "study_rooms_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      study_sessions: {
        Row: {
          id: string
          user_id: string
          technique: string
          segments: Json
          subject_id: string | null
          topic_id: string | null
          plan_item_id: string | null
          revision_id: string | null
          started_at: string
          paused_at: string | null
          paused_ms: number
          ended_at: string | null
          focus_seconds: number
          local_date: string
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id?: string
          technique?: string
          segments?: Json
          subject_id?: string | null
          topic_id?: string | null
          plan_item_id?: string | null
          revision_id?: string | null
          started_at?: string
          paused_at?: string | null
          paused_ms?: number
          ended_at?: string | null
          focus_seconds?: number
          local_date: string
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          technique?: string
          segments?: Json
          subject_id?: string | null
          topic_id?: string | null
          plan_item_id?: string | null
          revision_id?: string | null
          started_at?: string
          paused_at?: string | null
          paused_ms?: number
          ended_at?: string | null
          focus_seconds?: number
          local_date?: string
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "study_sessions_plan_item_id_user_id_fkey"
            columns: ["plan_item_id", "user_id"]
            isOneToOne: false
            referencedRelation: "plan_items"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "study_sessions_revision_id_user_id_fkey"
            columns: ["revision_id", "user_id"]
            isOneToOne: false
            referencedRelation: "revisions"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "study_sessions_subject_id_user_id_fkey"
            columns: ["subject_id", "user_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "study_sessions_topic_id_user_id_fkey"
            columns: ["topic_id", "user_id"]
            isOneToOne: false
            referencedRelation: "topics"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      subjects: {
        Row: {
          id: string
          user_id: string
          name: string
          position: number
          exam_date: string | null
          exam_label: string | null
          revision_ladder: number[] | null
          archived_at: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id?: string
          name: string
          position?: number
          exam_date?: string | null
          exam_label?: string | null
          revision_ladder?: number[] | null
          archived_at?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          name?: string
          position?: number
          exam_date?: string | null
          exam_label?: string | null
          revision_ladder?: number[] | null
          archived_at?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "subjects_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      routines: {
        Row: {
          user_id: string
          blocks: Json
          starts_on: string
          filled_through: string
          created_at: string
          updated_at: string
        }
        Insert: {
          user_id?: string
          blocks: Json
          starts_on: string
          filled_through: string
          created_at?: string
          updated_at?: string
        }
        Update: {
          user_id?: string
          blocks?: Json
          starts_on?: string
          filled_through?: string
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "routines_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      test_settings: {
        Row: {
          user_id: string
          takes_tests: boolean
          created_at: string
          updated_at: string
        }
        Insert: {
          user_id?: string
          takes_tests: boolean
          created_at?: string
          updated_at?: string
        }
        Update: {
          user_id?: string
          takes_tests?: boolean
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "test_settings_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      tests: {
        Row: {
          id: string
          user_id: string
          name: string
          subject_id: string | null
          test_date: string
          taken: boolean
          score: number | null
          max_score: number | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id?: string
          name: string
          subject_id?: string | null
          test_date: string
          taken?: boolean
          score?: number | null
          max_score?: number | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          name?: string
          subject_id?: string | null
          test_date?: string
          taken?: boolean
          score?: number | null
          max_score?: number | null
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tests_subject_id_user_id_fkey"
            columns: ["subject_id", "user_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "tests_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      topics: {
        Row: {
          id: string
          user_id: string
          chapter_id: string
          parent_topic_id: string | null
          name: string
          note: string | null
          note_body: string | null
          position: number
          status: string
          studied_at: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id?: string
          chapter_id: string
          parent_topic_id?: string | null
          name: string
          note?: string | null
          note_body?: string | null
          position?: number
          status?: string
          studied_at?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          chapter_id?: string
          parent_topic_id?: string | null
          name?: string
          note?: string | null
          note_body?: string | null
          position?: number
          status?: string
          studied_at?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "topics_chapter_id_user_id_fkey"
            columns: ["chapter_id", "user_id"]
            isOneToOne: false
            referencedRelation: "chapters"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "topics_parent_topic_id_user_id_fkey"
            columns: ["parent_topic_id", "user_id"]
            isOneToOne: false
            referencedRelation: "topics"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
    }
    Views: {
      chapter_coverage: {
        Row: {
          chapter_id: string | null
          subject_id: string | null
          user_id: string | null
          topics_total: number | null
          topics_studied: number | null
          topics_revised: number | null
        }
        Relationships: []
      }
      daily_progress: {
        Row: {
          user_id: string | null
          day: string | null
          focus_minutes: number | null
          sessions: number | null
          goal_minutes: number | null
          mandatory_left: number | null
        }
        Relationships: []
      }
      subject_coverage: {
        Row: {
          subject_id: string | null
          user_id: string | null
          chapters_total: number | null
          chapters_studied: number | null
          chapters_revised: number | null
          topics_total: number | null
          topics_studied: number | null
          topics_revised: number | null
        }
        Relationships: []
      }
    }
    Functions: {
      close_study_room: {
        Args: { p_room_id: string }
        Returns: undefined
      }
      control_room_timer: {
        Args: { p_room_id: string; p_action: string }
        Returns: Json
      }
      create_study_room: {
        Args: { p_name: string; p_privacy: string; p_capacity: number; p_focus_minutes: number; p_break_minutes: number }
        Returns: string
      }
      is_temporary_email: {
        Args: { p_email: string }
        Returns: boolean
      }
      join_study_room: {
        Args: { p_room_id?: string; p_invite_code?: string }
        Returns: string
      }
      keep_study_seat: {
        Args: { p_room_id: string; p_announce?: boolean }
        Returns: string
      }
      leave_study_room: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      list_study_mates: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      list_study_rooms: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      my_study_room: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      update_desk_note: {
        Args: { p_room_id: string; p_subject: string; p_note: string }
        Returns: undefined
      }
      update_study_room: {
        Args: { p_room_id: string; p_name: string; p_privacy: string; p_capacity: number; p_focus_minutes: number; p_break_minutes: number }
        Returns: undefined
      }
      complete_revision: {
        Args: { p_revision_id: string; p_outcome?: string }
        Returns: Json
      }
      complete_topic: {
        Args: { p_topic_id: string }
        Returns: Json
      }
      uncomplete_topic: {
        Args: { p_topic_id: string }
        Returns: undefined
      }
      uncomplete_revision: {
        Args: { p_revision_id: string }
        Returns: Json
      }
      set_revision_schedule: {
        Args: { p_subject_id: string; p_ladder: number[] }
        Returns: undefined
      }
      add_to_revision: {
        Args: { p_topic_ids: string[] }
        Returns: Json
      }
      start_topic: {
        Args: { p_topic_id: string }
        Returns: undefined
      }
      copy_plan_day: {
        Args: { p_from: string; p_to: string; p_replace?: boolean }
        Returns: number
      }
      fill_routine: {
        Args: { p_today: string; p_through: string }
        Returns: Json
      }
      set_routine: {
        Args: { p_from: string; p_today: string }
        Returns: number
      }
      stop_routine: {
        Args: { p_today: string }
        Returns: undefined
      }
      find_profile_by_username: {
        Args: { p_username: string }
        Returns: {
          id: string
          username: string | null
          display_name: string
          avatar_url: string | null
        }[]
      }
      join_group: {
        Args: { p_invite_code: string }
        Returns: string
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type PublicSchema = Database["public"]

export type Tables<T extends keyof (PublicSchema["Tables"] & PublicSchema["Views"])> =
  (PublicSchema["Tables"] & PublicSchema["Views"])[T] extends { Row: infer R } ? R : never

export type TablesInsert<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Insert"]

export type TablesUpdate<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Update"]
