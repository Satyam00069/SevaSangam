export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          username: string;
          height_cm: number | null;
          weight_kg: number | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          username: string;
          height_cm?: number | null;
          weight_kg?: number | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          username?: string;
          height_cm?: number | null;
          weight_kg?: number | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      exercise_library: {
        Row: {
          id: string;
          name: string;
          muscle_group: string;
          difficulty: string;
          camera_view: string;
          scoring_config: Json;
          is_active: boolean;
        };
        Insert: {
          id: string;
          name: string;
          muscle_group: string;
          difficulty: string;
          camera_view: string;
          scoring_config: Json;
          is_active?: boolean;
        };
        Update: {
          name?: string;
          muscle_group?: string;
          difficulty?: string;
          camera_view?: string;
          scoring_config?: Json;
          is_active?: boolean;
        };
        Relationships: [];
      };
      workout_sessions: {
        Row: {
          id: string;
          user_id: string;
          started_at: string;
          ended_at: string;
          duration_seconds: number;
          active_duration_seconds: number;
          rest_duration_seconds: number;
          total_reps: number;
          valid_reps: number;
          average_score: number;
          client_submission_id: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          started_at: string;
          ended_at: string;
          duration_seconds: number;
          active_duration_seconds?: number;
          rest_duration_seconds?: number;
          total_reps: number;
          valid_reps: number;
          average_score: number;
          client_submission_id?: string | null;
        };
        Update: {
          ended_at?: string;
          duration_seconds?: number;
          active_duration_seconds?: number;
          rest_duration_seconds?: number;
          total_reps?: number;
          valid_reps?: number;
          average_score?: number;
        };
        Relationships: [];
      };
      exercise_sets: {
        Row: {
          id: string;
          session_id: string;
          exercise_id: string;
          set_number: number;
          reps: number;
          valid_reps: number;
          average_score: number;
          duration_seconds: number;
        };
        Insert: {
          id?: string;
          session_id: string;
          exercise_id: string;
          set_number: number;
          reps: number;
          valid_reps: number;
          average_score: number;
          duration_seconds: number;
        };
        Update: {
          reps?: number;
          valid_reps?: number;
          average_score?: number;
          duration_seconds?: number;
        };
        Relationships: [];
      };
      rep_scores: {
        Row: {
          id: string;
          set_id: string;
          rep_number: number;
          form_score: number;
          component_scores: Json;
          feedback: Json;
          duration_ms: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          set_id: string;
          rep_number: number;
          form_score: number;
          component_scores: Json;
          feedback: Json;
          duration_ms?: number;
          created_at?: string;
        };
        Update: {
          form_score?: number;
          component_scores?: Json;
          feedback?: Json;
        };
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: Record<string, never>;
  };
}
