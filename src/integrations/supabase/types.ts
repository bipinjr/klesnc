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
            referencedRelation: "team_attendance_summary"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "participants_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      teams: {
        Row: {
          college: string | null
          domain: string | null
          fully_checked_in: boolean | null
          id: string
          payment_screenshot_url: string | null
          payment_verified: boolean | null
          registered_at: string | null
          team_name: string
        }
        Insert: {
          college?: string | null
          domain?: string | null
          fully_checked_in?: boolean | null
          id?: string
          payment_screenshot_url?: string | null
          payment_verified?: boolean | null
          registered_at?: string | null
          team_name: string
        }
        Update: {
          college?: string | null
          domain?: string | null
          fully_checked_in?: boolean | null
          id?: string
          payment_screenshot_url?: string | null
          payment_verified?: boolean | null
          registered_at?: string | null
          team_name?: string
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
      public_participants: {
        Row: {
          checked_in_at: string | null
          college: string | null
          created_at: string | null
          id: string | null
          is_present: boolean | null
          is_team_leader: boolean | null
          name: string | null
          photo_url: string | null
          registration_id: string | null
          team_id: string | null
          team_member_number: number | null
          team_name: string | null
        }
        Insert: {
          checked_in_at?: string | null
          college?: string | null
          created_at?: string | null
          id?: string | null
          is_present?: boolean | null
          is_team_leader?: boolean | null
          name?: string | null
          photo_url?: string | null
          registration_id?: string | null
          team_id?: string | null
          team_member_number?: number | null
          team_name?: string | null
        }
        Update: {
          checked_in_at?: string | null
          college?: string | null
          created_at?: string | null
          id?: string | null
          is_present?: boolean | null
          is_team_leader?: boolean | null
          name?: string | null
          photo_url?: string | null
          registration_id?: string | null
          team_id?: string | null
          team_member_number?: number | null
          team_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "participants_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "team_attendance_summary"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "participants_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      team_attendance_summary: {
        Row: {
          checked_in_count: number | null
          college: string | null
          first_checkin: string | null
          fully_checked_in: boolean | null
          id: string | null
          last_checkin: string | null
          payment_screenshot_url: string | null
          payment_verified: boolean | null
          pending_count: number | null
          team_name: string | null
          total_members: number | null
        }
        Relationships: []
      }
    }
    Functions: {
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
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
