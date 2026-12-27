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
      announcements: {
        Row: {
          id: string
          message: string
          created_at: string
          ends_at: string
        }
        Insert: {
          id?: string
          message: string
          created_at?: string
          ends_at: string
        }
        Update: {
          id?: string
          message?: string
          created_at?: string
          ends_at?: string
        }
        Relationships: []
      }
      demo_people: {
        Row: { only_row: boolean; shown: boolean }
        Insert: { only_row?: boolean; shown?: boolean }
        Update: { only_row?: boolean; shown?: boolean }
        Relationships: []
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
          kind: string
          name: string | null
          exam_date: string | null
          starts_on: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          user_id?: string
          kind?: string
          name?: string | null
          exam_date?: string | null
          starts_on?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          user_id?: string
          kind?: string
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
          username: string
          display_name: string
          avatar_url: string | null
          timezone: string
          daily_goal_minutes: number
          auto_room: boolean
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
          username: string
          display_name: string
          avatar_url?: string | null
          timezone?: string
          daily_goal_minutes?: number
          auto_room?: boolean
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
          username?: string
          display_name?: string
          avatar_url?: string | null
          timezone?: string
          daily_goal_minutes?: number
          auto_room?: boolean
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
          desk_status: string
          counted_until: string
          removed_at: string | null
          exiting_at: string | null
          hall_id: string | null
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
          owner_id: string | null
          name: string
          privacy: string
          invite_code: string
          capacity: number
          locked: boolean
          reactions: boolean
          timer_by: string
          invites_by: string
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
          owner_id?: string | null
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
          owner_id?: string | null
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
      room_privacy: {
        Row: {
          user_id: string
          see_name: string
          see_subject: string
          see_time: string
          see_streak: string
          who_cheer: string
          who_ask: string
          show_mates: boolean
          room_name: string | null
        }
        Insert: {
          user_id?: string
          see_name?: string
          see_subject?: string
          see_time?: string
          see_streak?: string
          who_cheer?: string
          who_ask?: string
          show_mates?: boolean
          room_name?: string | null
        }
        Update: {
          user_id?: string
          see_name?: string
          see_subject?: string
          see_time?: string
          see_streak?: string
          who_cheer?: string
          who_ask?: string
          show_mates?: boolean
          room_name?: string | null
        }
        Relationships: []
      }
      user_blocks: {
        Row: {
          blocker_id: string
          blocked_id: string
          label: string
          created_at: string
        }
        Insert: never
        Update: never
        Relationships: []
      }
      study_days: {
        Row: {
          user_id: string
          day: string
          starts_at: string
          ends_at: string
          study_seconds: number
          status: string
          completed_at: string | null
          freeze_earned: boolean
          streak: number
          target_seconds: number
          granted: boolean
        }
        Insert: {
          user_id: string
          day: string
          starts_at: string
          ends_at: string
          study_seconds?: number
          status?: string
          completed_at?: string | null
          freeze_earned?: boolean
          streak?: number
          target_seconds?: number
          granted?: boolean
        }
        Update: {
          user_id?: string
          day?: string
          starts_at?: string
          ends_at?: string
          study_seconds?: number
          status?: string
          completed_at?: string | null
          freeze_earned?: boolean
          streak?: number
          target_seconds?: number
          granted?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "study_days_user_id_fkey"
            columns: ["user_id"]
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
          run_started_at: string | null
          roomed: boolean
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
          run_started_at?: string | null
          roomed?: boolean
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
          run_started_at?: string | null
          roomed?: boolean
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
      streak_goals: {
        Row: {
          id: number
          user_id: string
          days: number
          set_at: string
          reached_on: string | null
        }
        Insert: {
          id?: never
          user_id: string
          days: number
          set_at?: string
          reached_on?: string | null
        }
        Update: {
          id?: never
          user_id?: string
          days?: number
          set_at?: string
          reached_on?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "streak_goals_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      streak_modes: {
        Row: {
          id: number
          user_id: string
          mode: string
          set_at: string
          starts_on: string
          locked_until: string
        }
        Insert: {
          id?: never
          user_id: string
          mode: string
          set_at?: string
          starts_on: string
          locked_until: string
        }
        Update: {
          id?: never
          user_id?: string
          mode?: string
          set_at?: string
          starts_on?: string
          locked_until?: string
        }
        Relationships: [
          {
            foreignKeyName: "streak_modes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      study_spans: {
        Row: {
          id: number
          user_id: string
          source: string
          session_id: string | null
          started_at: string
          ended_at: string
        }
        Insert: {
          id?: never
          user_id: string
          source: string
          session_id?: string | null
          started_at: string
          ended_at: string
        }
        Update: {
          id?: never
          user_id?: string
          source?: string
          session_id?: string | null
          started_at?: string
          ended_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "study_spans_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "study_spans_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "study_sessions"
            referencedColumns: ["id"]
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
      user_streaks: {
        Row: {
          user_id: string
          current_streak: number
          longest_streak: number
          freezes: number
          freeze_progress: number
          day: string
        }
        Insert: {
          user_id: string
          current_streak?: number
          longest_streak?: number
          freezes?: number
          freeze_progress?: number
          day: string
        }
        Update: {
          user_id?: string
          current_streak?: number
          longest_streak?: number
          freezes?: number
          freeze_progress?: number
          day?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_streaks_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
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
      is_admin: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      admin_overview: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      admin_students: {
        Args: { p_search?: string; p_show?: string; p_page?: number }
        Returns: Json
      }
      admin_student: {
        Args: { p_id: string }
        Returns: Json
      }
      admin_update_student: {
        Args: { p_id: string; p_name: string; p_username: string; p_room_name: string }
        Returns: undefined
      }
      admin_confirm_email: {
        Args: { p_id: string }
        Returns: undefined
      }
      admin_set_suspended: {
        Args: { p_id: string; p_suspended: boolean }
        Returns: undefined
      }
      admin_delete_student: {
        Args: { p_id: string }
        Returns: undefined
      }
      admin_export_student: {
        Args: { p_id: string }
        Returns: Json
      }
      admin_rooms: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      admin_rename_room: {
        Args: { p_id: string; p_name: string }
        Returns: undefined
      }
      admin_close_room: {
        Args: { p_id: string }
        Returns: undefined
      }
      admin_feedback: {
        Args: { p_done?: boolean; p_page?: number }
        Returns: Json
      }
      admin_set_feedback_done: {
        Args: { p_id: string; p_done: boolean }
        Returns: undefined
      }
      admin_delete_feedback: {
        Args: { p_id: string }
        Returns: undefined
      }
      admin_announcements: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      admin_announce: {
        Args: { p_message: string; p_days: number }
        Returns: undefined
      }
      admin_show_demo_people: {
        Args: { p_shown: boolean }
        Returns: undefined
      }
      admin_end_announcement: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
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
      delete_my_account: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      send_feedback: {
        Args: { p_kind: string; p_place: string; p_comment?: string | null; p_share?: boolean }
        Returns: undefined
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
        Args: { p_room_id: string; p_announce?: boolean; p_status?: string }
        Returns: string
      }
      invite_friend: {
        Args: { p_friend: string }
        Returns: undefined
      }
      my_room_invites: {
        Args: never
        Returns: Json
      }
      answer_room_invite: {
        Args: { p_invite_code: string }
        Returns: undefined
      }
      room_signal: {
        Args: { p_kind: string; p_target?: string }
        Returns: undefined
      }
      ask_pair: {
        Args: { p_target: string }
        Returns: undefined
      }
      answer_pair: {
        Args: { p_id: string; p_accept: boolean }
        Returns: undefined
      }
      end_pair: {
        Args: never
        Returns: undefined
      }
      exit_study_room: {
        Args: { p_logout?: boolean }
        Returns: undefined
      }
      start_sprint: {
        Args: { p_minutes: number }
        Returns: string
      }
      join_sprint: {
        Args: { p_id: string }
        Returns: string
      }
      finish_sprint: {
        Args: { p_id: string }
        Returns: undefined
      }
      set_room_rules: {
        Args: { p_room_id: string; p_locked: boolean; p_reactions: boolean; p_timer_by: string; p_invites_by: string }
        Returns: undefined
      }
      renew_room_code: {
        Args: { p_room_id: string }
        Returns: string
      }
      remove_from_room: {
        Args: { p_room_id: string; p_user: string }
        Returns: undefined
      }
      let_back_in: {
        Args: { p_room_id: string; p_user: string }
        Returns: undefined
      }
      hand_over_room: {
        Args: { p_room_id: string; p_user: string }
        Returns: undefined
      }
      list_removed: {
        Args: { p_room_id: string }
        Returns: Json
      }
      block_user: {
        Args: { p_user: string }
        Returns: undefined
      }
      unblock_user: {
        Args: { p_user: string }
        Returns: undefined
      }
      sent_friend_requests: {
        Args: never
        Returns: Json
      }
      join_any_study_room: {
        Args: never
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
      my_streak: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      my_study_room: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      study_room_invite: {
        Args: { p_invite_code: string }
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
      set_streak_goal: {
        Args: { p_days: number }
        Returns: Json
      }
      set_streak_mode: {
        Args: { p_mode: string }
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
          username: string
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
