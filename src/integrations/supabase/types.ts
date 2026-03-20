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
    PostgrestVersion: "14.4"
  }
  public: {
    Tables: {
      event_settings: {
        Row: {
          check_in_open: boolean | null
          event_date: string | null
          event_name: string | null
          face_threshold: number | null
          id: string
        }
        Insert: {
          check_in_open?: boolean | null
          event_date?: string | null
          event_name?: string | null
          face_threshold?: number | null
          id?: string
        }
        Update: {
          check_in_open?: boolean | null
          event_date?: string | null
          event_name?: string | null
          face_threshold?: number | null
          id?: string
        }
        Relationships: []
      }
      notifications: {
        Row: {
          created_at: string
          id: string
          is_read: boolean
          message: string
          metadata: Json | null
          title: string
          type: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_read?: boolean
          message: string
          metadata?: Json | null
          title: string
          type?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_read?: boolean
          message?: string
          metadata?: Json | null
          title?: string
          type?: string
        }
        Relationships: []
      }
      participants: {
        Row: {
          checked_in_at: string | null
          college: string | null
          created_at: string | null
          domain: string | null
          email: string | null
          face_descriptor: Json | null
          id: string
          is_present: boolean | null
          is_team_leader: boolean | null
          name: string
          phone: string | null
          photo_url: string | null
          qr_code_url: string | null
          registration_id: string
          team_id: string | null
          team_member_number: number
          team_name: string
        }
        Insert: {
          checked_in_at?: string | null
          college?: string | null
          created_at?: string | null
          domain?: string | null
          email?: string | null
          face_descriptor?: Json | null
          id?: string
          is_present?: boolean | null
          is_team_leader?: boolean | null
          name: string
          phone?: string | null
          photo_url?: string | null
          qr_code_url?: string | null
          registration_id: string
          team_id?: string | null
          team_member_number: number
          team_name: string
        }
        Update: {
          checked_in_at?: string | null
          college?: string | null
          created_at?: string | null
          domain?: string | null
          email?: string | null
          face_descriptor?: Json | null
          id?: string
          is_present?: boolean | null
          is_team_leader?: boolean | null
          name?: string
          phone?: string | null
          photo_url?: string | null
          qr_code_url?: string | null
          registration_id?: string
          team_id?: string | null
          team_member_number?: number
          team_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "participants_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      rate_limits: {
        Row: {
          action: string
          attempt_count: number | null
          first_attempt: string | null
          id: string
          identifier: string
          last_attempt: string | null
        }
        Insert: {
          action: string
          attempt_count?: number | null
          first_attempt?: string | null
          id?: string
          identifier: string
          last_attempt?: string | null
        }
        Update: {
          action?: string
          attempt_count?: number | null
          first_attempt?: string | null
          id?: string
          identifier?: string
          last_attempt?: string | null
        }
        Relationships: []
      }
      teams: {
        Row: {
          college: string | null
          domain: string | null
          fully_checked_in: boolean | null
          group_id: string | null
          id: string
          payment_screenshot_url: string | null
          payment_verified: boolean | null
          registered_at: string | null
          team_name: string
          transaction_id: string | null
        }
        Insert: {
          college?: string | null
          domain?: string | null
          fully_checked_in?: boolean | null
          group_id?: string | null
          id?: string
          payment_screenshot_url?: string | null
          payment_verified?: boolean | null
          registered_at?: string | null
          team_name: string
          transaction_id?: string | null
        }
        Update: {
          college?: string | null
          domain?: string | null
          fully_checked_in?: boolean | null
          group_id?: string | null
          id?: string
          payment_screenshot_url?: string | null
          payment_verified?: boolean | null
          registered_at?: string | null
          team_name?: string
          transaction_id?: string | null
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      check_registration_rate_limit: {
        Args: { p_identifier: string }
        Returns: boolean
      }
      get_public_event_stats: { Args: never; Returns: Json }
      get_public_participants: {
        Args: {
          p_is_present?: boolean
          p_limit?: number
          p_order_by_checkin?: boolean
          p_registration_id?: string
          p_team_id?: string
          p_team_name?: string
        }
        Returns: {
          checked_in_at: string
          college: string
          created_at: string
          id: string
          is_present: boolean
          is_team_leader: boolean
          name: string
          photo_url: string
          registration_id: string
          team_id: string
          team_member_number: number
          team_name: string
        }[]
      }
      get_public_team_info: {
        Args: { p_team_id?: string; p_team_name?: string }
        Returns: {
          college: string
          domain: string
          fully_checked_in: boolean
          id: string
          payment_verified: boolean
          registered_at: string
          team_name: string
        }[]
      }
      get_team_checkin_stats: {
        Args: { p_team_names: string[] }
        Returns: {
          checked_in: number
          team_name: string
          total: number
        }[]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      next_registration_id: { Args: never; Returns: string }
      reset_registration_sequence: { Args: never; Returns: undefined }
      update_participant_after_registration: {
        Args: {
          p_face_descriptor?: Json
          p_qr_code_url?: string
          p_registration_id: string
        }
        Returns: boolean
      }
      update_team_payment_url: {
        Args: { p_payment_url: string; p_team_id: string }
        Returns: boolean
      }
    }
    Enums: {
      app_role: "admin" | "moderator" | "user"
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "moderator", "user"],
    },
  },
} as const
