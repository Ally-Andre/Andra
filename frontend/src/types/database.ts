export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.2"
  }
  public: {
    Tables: {
      activities: {
        Row: {
          activity_type: string | null
          aerobic_training_effect: number | null
          anaerobic_training_effect: number | null
          average_cadence_spm: number | null
          average_ground_contact_time_ms: number | null
          average_heart_rate_bpm: number | null
          average_power_w: number | null
          average_speed_mps: number | null
          average_stride_length_m: number | null
          average_temperature_c: number | null
          average_vertical_oscillation_mm: number | null
          average_vertical_ratio_percent: number | null
          calories: number | null
          distance_m: number | null
          elapsed_time_seconds: number | null
          elevation_gain_m: number | null
          elevation_loss_m: number | null
          id: string
          imported_at: string
          max_cadence_spm: number | null
          max_heart_rate_bpm: number | null
          max_power_w: number | null
          max_speed_mps: number | null
          moving_time_seconds: number | null
          name: string
          notes: string | null
          perceived_effort: number | null
          source: string
          source_activity_id: string | null
          source_metadata: NonNullable<Json>
          source_timezone: string | null
          sport: string
          started_at: string
          timer_time_seconds: number | null
          training_load: number | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          activity_type?: string | null
          aerobic_training_effect?: number | null
          anaerobic_training_effect?: number | null
          average_cadence_spm?: number | null
          average_ground_contact_time_ms?: number | null
          average_heart_rate_bpm?: number | null
          average_power_w?: number | null
          average_speed_mps?: number | null
          average_stride_length_m?: number | null
          average_temperature_c?: number | null
          average_vertical_oscillation_mm?: number | null
          average_vertical_ratio_percent?: number | null
          calories?: number | null
          distance_m?: number | null
          elapsed_time_seconds?: number | null
          elevation_gain_m?: number | null
          elevation_loss_m?: number | null
          id?: string
          imported_at?: string
          max_cadence_spm?: number | null
          max_heart_rate_bpm?: number | null
          max_power_w?: number | null
          max_speed_mps?: number | null
          moving_time_seconds?: number | null
          name: string
          notes?: string | null
          perceived_effort?: number | null
          source: string
          source_activity_id?: string | null
          source_metadata?: NonNullable<Json>
          source_timezone?: string | null
          sport?: string
          started_at: string
          timer_time_seconds?: number | null
          training_load?: number | null
          updated_at?: string
          user_id: string
        }
        Update: {
          activity_type?: string | null
          aerobic_training_effect?: number | null
          anaerobic_training_effect?: number | null
          average_cadence_spm?: number | null
          average_ground_contact_time_ms?: number | null
          average_heart_rate_bpm?: number | null
          average_power_w?: number | null
          average_speed_mps?: number | null
          average_stride_length_m?: number | null
          average_temperature_c?: number | null
          average_vertical_oscillation_mm?: number | null
          average_vertical_ratio_percent?: number | null
          calories?: number | null
          distance_m?: number | null
          elapsed_time_seconds?: number | null
          elevation_gain_m?: number | null
          elevation_loss_m?: number | null
          id?: string
          imported_at?: string
          max_cadence_spm?: number | null
          max_heart_rate_bpm?: number | null
          max_power_w?: number | null
          max_speed_mps?: number | null
          moving_time_seconds?: number | null
          name?: string
          notes?: string | null
          perceived_effort?: number | null
          source?: string
          source_activity_id?: string | null
          source_metadata?: NonNullable<Json>
          source_timezone?: string | null
          sport?: string
          started_at?: string
          timer_time_seconds?: number | null
          training_load?: number | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      activity_laps: {
        Row: {
          activity_id: string
          average_cadence_spm: number | null
          average_ground_contact_time_ms: number | null
          average_heart_rate_bpm: number | null
          average_power_w: number | null
          average_speed_mps: number | null
          average_stride_length_m: number | null
          average_vertical_oscillation_mm: number | null
          distance_m: number | null
          elapsed_time_seconds: number | null
          elevation_gain_m: number | null
          elevation_loss_m: number | null
          id: string
          lap_number: number
          max_heart_rate_bpm: number | null
          max_speed_mps: number | null
          moving_time_seconds: number | null
          source_lap_type: string | null
          source_workout_step_index: number | null
          start_offset_seconds: number | null
          timer_time_seconds: number | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          activity_id: string
          average_cadence_spm?: number | null
          average_ground_contact_time_ms?: number | null
          average_heart_rate_bpm?: number | null
          average_power_w?: number | null
          average_speed_mps?: number | null
          average_stride_length_m?: number | null
          average_vertical_oscillation_mm?: number | null
          distance_m?: number | null
          elapsed_time_seconds?: number | null
          elevation_gain_m?: number | null
          elevation_loss_m?: number | null
          id?: string
          lap_number: number
          max_heart_rate_bpm?: number | null
          max_speed_mps?: number | null
          moving_time_seconds?: number | null
          source_lap_type?: string | null
          source_workout_step_index?: number | null
          start_offset_seconds?: number | null
          timer_time_seconds?: number | null
          user_id: string
        }
        Update: {
          activity_id?: string
          average_cadence_spm?: number | null
          average_ground_contact_time_ms?: number | null
          average_heart_rate_bpm?: number | null
          average_power_w?: number | null
          average_speed_mps?: number | null
          average_stride_length_m?: number | null
          average_vertical_oscillation_mm?: number | null
          distance_m?: number | null
          elapsed_time_seconds?: number | null
          elevation_gain_m?: number | null
          elevation_loss_m?: number | null
          id?: string
          lap_number?: number
          max_heart_rate_bpm?: number | null
          max_speed_mps?: number | null
          moving_time_seconds?: number | null
          source_lap_type?: string | null
          source_workout_step_index?: number | null
          start_offset_seconds?: number | null
          timer_time_seconds?: number | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "activity_laps_activity_id_user_id_fkey"
            columns: ["activity_id", "user_id"]
            isOneToOne: false
            referencedRelation: "activities"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      activity_samples: {
        Row: {
          activity_id: string
          altitude_m: number | null
          cadence_spm: number | null
          distance_m: number | null
          elapsed_milliseconds: number
          ground_contact_time_ms: number | null
          heart_rate_bpm: number | null
          latitude: number | null
          longitude: number | null
          power_w: number | null
          respiration_rate_bpm: number | null
          sample_index: number
          speed_mps: number | null
          stride_length_m: number | null
          temperature_c: number | null
          user_id: string
          vertical_oscillation_mm: number | null
          vertical_ratio_percent: number | null
        }
        ComputedFields: never
        Insert: {
          activity_id: string
          altitude_m?: number | null
          cadence_spm?: number | null
          distance_m?: number | null
          elapsed_milliseconds: number
          ground_contact_time_ms?: number | null
          heart_rate_bpm?: number | null
          latitude?: number | null
          longitude?: number | null
          power_w?: number | null
          respiration_rate_bpm?: number | null
          sample_index: number
          speed_mps?: number | null
          stride_length_m?: number | null
          temperature_c?: number | null
          user_id: string
          vertical_oscillation_mm?: number | null
          vertical_ratio_percent?: number | null
        }
        Update: {
          activity_id?: string
          altitude_m?: number | null
          cadence_spm?: number | null
          distance_m?: number | null
          elapsed_milliseconds?: number
          ground_contact_time_ms?: number | null
          heart_rate_bpm?: number | null
          latitude?: number | null
          longitude?: number | null
          power_w?: number | null
          respiration_rate_bpm?: number | null
          sample_index?: number
          speed_mps?: number | null
          stride_length_m?: number | null
          temperature_c?: number | null
          user_id?: string
          vertical_oscillation_mm?: number | null
          vertical_ratio_percent?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "activity_samples_activity_id_user_id_fkey"
            columns: ["activity_id", "user_id"]
            isOneToOne: false
            referencedRelation: "activities"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      athlete_profiles: {
        Row: {
          created_at: string
          display_name: string
          experience: string | null
          long_run_day: number | null
          review_changes: boolean
          running_days: number[]
          user_id: string
          weekly_distance_m: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_name?: string
          experience?: string | null
          long_run_day?: number | null
          review_changes?: boolean
          running_days?: number[]
          user_id: string
          weekly_distance_m?: number | null
        }
        Update: {
          created_at?: string
          display_name?: string
          experience?: string | null
          long_run_day?: number | null
          review_changes?: boolean
          running_days?: number[]
          user_id?: string
          weekly_distance_m?: number | null
        }
        Relationships: []
      }
      planned_workouts: {
        Row: {
          created_at: string
          description: string | null
          id: string
          planned_distance_m: number | null
          planned_duration_seconds: number | null
          scheduled_date: string
          status: string
          title: string
          training_plan_id: string
          updated_at: string
          user_id: string
          week_number: number
          workout_type: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          planned_distance_m?: number | null
          planned_duration_seconds?: number | null
          scheduled_date: string
          status?: string
          title: string
          training_plan_id: string
          updated_at?: string
          user_id: string
          week_number: number
          workout_type: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          planned_distance_m?: number | null
          planned_duration_seconds?: number | null
          scheduled_date?: string
          status?: string
          title?: string
          training_plan_id?: string
          updated_at?: string
          user_id?: string
          week_number?: number
          workout_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "planned_workouts_training_plan_id_user_id_fkey"
            columns: ["training_plan_id", "user_id"]
            isOneToOne: false
            referencedRelation: "training_plans"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      race_goals: {
        Row: {
          created_at: string
          distance_m: number
          id: string
          is_primary: boolean
          race_date: string | null
          race_name: string
          target_time_seconds: number | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          distance_m: number
          id?: string
          is_primary?: boolean
          race_date?: string | null
          race_name?: string
          target_time_seconds?: number | null
          user_id: string
        }
        Update: {
          created_at?: string
          distance_m?: number
          id?: string
          is_primary?: boolean
          race_date?: string | null
          race_name?: string
          target_time_seconds?: number | null
          user_id?: string
        }
        Relationships: []
      }
      training_plans: {
        Row: {
          created_at: string
          end_date: string
          id: string
          name: string
          race_goal_id: string | null
          start_date: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          end_date: string
          id?: string
          name: string
          race_goal_id?: string | null
          start_date: string
          status?: string
          user_id: string
        }
        Update: {
          created_at?: string
          end_date?: string
          id?: string
          name?: string
          race_goal_id?: string | null
          start_date?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "training_plans_race_goal_id_user_id_fkey"
            columns: ["race_goal_id", "user_id"]
            isOneToOne: false
            referencedRelation: "race_goals"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      workout_activity_matches: {
        Row: {
          activity_id: string
          id: string
          matched_at: string
          planned_workout_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          activity_id: string
          id?: string
          matched_at?: string
          planned_workout_id: string
          user_id: string
        }
        Update: {
          activity_id?: string
          id?: string
          matched_at?: string
          planned_workout_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workout_activity_matches_activity_id_user_id_fkey"
            columns: ["activity_id", "user_id"]
            isOneToOne: false
            referencedRelation: "activities"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "workout_activity_matches_planned_workout_id_user_id_fkey"
            columns: ["planned_workout_id", "user_id"]
            isOneToOne: false
            referencedRelation: "planned_workouts"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      workout_reschedule_events: {
        Row: {
          created_at: string
          id: string
          new_date: string
          original_date: string
          planned_workout_id: string
          training_plan_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          new_date: string
          original_date: string
          planned_workout_id: string
          training_plan_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          new_date?: string
          original_date?: string
          planned_workout_id?: string
          training_plan_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workout_reschedule_events_planned_workout_id_user_id_fkey"
            columns: ["planned_workout_id", "user_id"]
            isOneToOne: false
            referencedRelation: "planned_workouts"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "workout_reschedule_events_training_plan_id_user_id_fkey"
            columns: ["training_plan_id", "user_id"]
            isOneToOne: false
            referencedRelation: "training_plans"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      workout_steps: {
        Row: {
          distance_m: number | null
          duration_seconds: number | null
          fastest_pace_seconds_per_km: number | null
          id: string
          instructions: string | null
          planned_workout_id: string
          slowest_pace_seconds_per_km: number | null
          step_order: number
          step_type: string
          target_hr_max: number | null
          target_hr_min: number | null
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          distance_m?: number | null
          duration_seconds?: number | null
          fastest_pace_seconds_per_km?: number | null
          id?: string
          instructions?: string | null
          planned_workout_id: string
          slowest_pace_seconds_per_km?: number | null
          step_order: number
          step_type: string
          target_hr_max?: number | null
          target_hr_min?: number | null
          title: string
          user_id: string
        }
        Update: {
          distance_m?: number | null
          duration_seconds?: number | null
          fastest_pace_seconds_per_km?: number | null
          id?: string
          instructions?: string | null
          planned_workout_id?: string
          slowest_pace_seconds_per_km?: number | null
          step_order?: number
          step_type?: string
          target_hr_max?: number | null
          target_hr_min?: number | null
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workout_steps_planned_workout_id_user_id_fkey"
            columns: ["planned_workout_id", "user_id"]
            isOneToOne: false
            referencedRelation: "planned_workouts"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      activate_training_plan: {
        Args: { p_plan_id: string }
        Returns: {
          plan_id: string
          status: string
        }[]
      }
      archive_training_draft: {
        Args: { p_plan_id: string }
        Returns: {
          plan_id: string
          status: string
        }[]
      }
      confirm_workout_match: {
        Args: { p_activity_id: string; p_workout_id: string }
        Returns: {
          match_id: string
          status: string
        }[]
      }
      finalise_training_week: {
        Args: {
          p_acknowledged_activity_ids: string[]
          p_plan_id: string
          p_skipped_workout_ids: string[]
        }
        Returns: {
          plan_id: string
          status: string
        }[]
      }
      import_garmin_activity: {
        Args: { p_activity: Json; p_laps: Json; p_samples: Json }
        Returns: Json
      }
      reschedule_training_workout: {
        Args: {
          p_new_date: string
          p_original_date: string
          p_plan_id: string
          p_rest_day_id: string
          p_workout_id: string
        }
        Returns: {
          plan_id: string
          status: string
        }[]
      }
      save_structured_training_draft: {
        Args: {
          p_distances: number[]
          p_race_goal_id: string | null
          p_start_date: string
          p_workout_types: string[]
        }
        Returns: {
          plan_id: string
          status: string
        }[]
      }
      save_training_draft: {
        Args: {
          p_distances: number[]
          p_race_goal_id: string | null
          p_start_date: string
        }
        Returns: {
          plan_id: string
          status: string
        }[]
      }
      undo_workout_match: {
        Args: { p_activity_id: string; p_workout_id: string }
        Returns: {
          match_id: string
          status: string
        }[]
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

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
