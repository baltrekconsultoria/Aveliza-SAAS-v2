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
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      carriers: {
        Row: {
          code: string
          created_at: string
          created_by: string | null
          id: string
          is_active: boolean
          name: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          code?: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          name: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          code?: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          name?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      drivers: {
        Row: {
          carrier_id: string | null
          code: string
          created_at: string
          created_by: string | null
          document_number: string
          email: string | null
          full_name: string
          id: string
          license_category: string
          license_number: string
          observations: string | null
          phone: string | null
          status: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          carrier_id?: string | null
          code?: string
          created_at?: string
          created_by?: string | null
          document_number: string
          email?: string | null
          full_name: string
          id?: string
          license_category: string
          license_number: string
          observations?: string | null
          phone?: string | null
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          carrier_id?: string | null
          code?: string
          created_at?: string
          created_by?: string | null
          document_number?: string
          email?: string | null
          full_name?: string
          id?: string
          license_category?: string
          license_number?: string
          observations?: string | null
          phone?: string | null
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "drivers_carrier_id_fkey"
            columns: ["carrier_id"]
            isOneToOne: false
            referencedRelation: "carriers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "drivers_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "drivers_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      farms: {
        Row: {
          code: string
          created_at: string
          created_by: string | null
          id: string
          is_active: boolean
          name: string
          supplier_id: string
          updated_at: string
          updated_by: string | null
          zone: string
        }
        Insert: {
          code?: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          name: string
          supplier_id: string
          updated_at?: string
          updated_by?: string | null
          zone: string
        }
        Update: {
          code?: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          name?: string
          supplier_id?: string
          updated_at?: string
          updated_by?: string | null
          zone?: string
        }
        Relationships: [
          {
            foreignKeyName: "farms_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      fleet_units: {
        Row: {
          carrier_id: string | null
          code: string
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          plate: string
          status: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          carrier_id?: string | null
          code?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          plate: string
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          carrier_id?: string | null
          code?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          plate?: string
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fleet_units_carrier_id_fkey"
            columns: ["carrier_id"]
            isOneToOne: false
            referencedRelation: "carriers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fleet_units_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fleet_units_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          code: string
          created_at: string
          created_by: string | null
          description: string
          id: string
          is_active: boolean
          name: string
          updated_at: string
          updated_by: string | null
          weight_max_kg: number
          weight_min_kg: number
        }
        Insert: {
          code?: string
          created_at?: string
          created_by?: string | null
          description: string
          id?: string
          is_active?: boolean
          name: string
          updated_at?: string
          updated_by?: string | null
          weight_max_kg: number
          weight_min_kg: number
        }
        Update: {
          code?: string
          created_at?: string
          created_by?: string | null
          description?: string
          id?: string
          is_active?: boolean
          name?: string
          updated_at?: string
          updated_by?: string | null
          weight_max_kg?: number
          weight_min_kg?: number
        }
        Relationships: []
      }
      profile_access_audit: {
        Row: {
          action: string
          actor_user_id: string
          correlation_id: string | null
          created_at: string
          id: string
          new_is_active: boolean | null
          new_role: Database["public"]["Enums"]["app_role"] | null
          old_is_active: boolean | null
          old_role: Database["public"]["Enums"]["app_role"] | null
          profile_id: string
        }
        Insert: {
          action: string
          actor_user_id: string
          correlation_id?: string | null
          created_at?: string
          id?: string
          new_is_active?: boolean | null
          new_role?: Database["public"]["Enums"]["app_role"] | null
          old_is_active?: boolean | null
          old_role?: Database["public"]["Enums"]["app_role"] | null
          profile_id: string
        }
        Update: {
          action?: string
          actor_user_id?: string
          correlation_id?: string | null
          created_at?: string
          id?: string
          new_is_active?: boolean | null
          new_role?: Database["public"]["Enums"]["app_role"] | null
          old_is_active?: boolean | null
          old_role?: Database["public"]["Enums"]["app_role"] | null
          profile_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          display_name: string | null
          id: string
          is_active: boolean
          role: Database["public"]["Enums"]["app_role"] | null
          role_changed_at: string | null
          status_changed_at: string | null
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          created_at?: string
          display_name?: string | null
          id: string
          is_active?: boolean
          role?: Database["public"]["Enums"]["app_role"] | null
          role_changed_at?: string | null
          status_changed_at?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          display_name?: string | null
          id?: string
          is_active?: boolean
          role?: Database["public"]["Enums"]["app_role"] | null
          role_changed_at?: string | null
          status_changed_at?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      purchase_order_items: {
        Row: {
          birds_per_crate: number
          configured_max_weight_snapshot: number
          configured_min_weight_snapshot: number
          crates: number
          created_at: string
          display_order: number
          id: string
          price_per_kg: number
          product_code_snapshot: string
          product_id: string
          product_name_snapshot: string
          purchase_order_id: string
          reference_amount: number | null
          requested_max_weight: number
          requested_min_weight: number
          updated_at: string
        }
        Insert: {
          birds_per_crate: number
          configured_max_weight_snapshot: number
          configured_min_weight_snapshot: number
          crates: number
          created_at?: string
          display_order: number
          id?: string
          price_per_kg: number
          product_code_snapshot: string
          product_id: string
          product_name_snapshot: string
          purchase_order_id: string
          reference_amount?: number | null
          requested_max_weight: number
          requested_min_weight: number
          updated_at?: string
        }
        Update: {
          birds_per_crate?: number
          configured_max_weight_snapshot?: number
          configured_min_weight_snapshot?: number
          crates?: number
          created_at?: string
          display_order?: number
          id?: string
          price_per_kg?: number
          product_code_snapshot?: string
          product_id?: string
          product_name_snapshot?: string
          purchase_order_id?: string
          reference_amount?: number | null
          requested_max_weight?: number
          requested_min_weight?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "purchase_order_items_order_id_fkey"
            columns: ["purchase_order_id"]
            isOneToOne: false
            referencedRelation: "purchase_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_order_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      purchase_orders: {
        Row: {
          cancellation_reason: string | null
          cancelled_at: string | null
          cancelled_by: string | null
          carrier_code_snapshot: string | null
          carrier_id: string | null
          carrier_name_snapshot: string | null
          code: string
          commercial_version: number
          created_at: string
          created_by: string | null
          currency_code: string
          destination: string | null
          dispatch_date: string
          farm_code_snapshot: string | null
          farm_id: string | null
          farm_name_snapshot: string | null
          farm_zone_snapshot: string | null
          id: string
          operational_status: string
          supplier_code_snapshot: string
          supplier_id: string
          supplier_name_snapshot: string
          synced_commercial_version: number
          synchronized_at: string | null
          synchronized_by: string | null
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          cancellation_reason?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          carrier_code_snapshot?: string | null
          carrier_id?: string | null
          carrier_name_snapshot?: string | null
          code?: string
          commercial_version?: number
          created_at?: string
          created_by?: string | null
          currency_code?: string
          destination?: string | null
          dispatch_date: string
          farm_code_snapshot?: string | null
          farm_id?: string | null
          farm_name_snapshot?: string | null
          farm_zone_snapshot?: string | null
          id?: string
          operational_status?: string
          supplier_code_snapshot: string
          supplier_id: string
          supplier_name_snapshot: string
          synced_commercial_version?: number
          synchronized_at?: string | null
          synchronized_by?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          cancellation_reason?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          carrier_code_snapshot?: string | null
          carrier_id?: string | null
          carrier_name_snapshot?: string | null
          code?: string
          commercial_version?: number
          created_at?: string
          created_by?: string | null
          currency_code?: string
          destination?: string | null
          dispatch_date?: string
          farm_code_snapshot?: string | null
          farm_id?: string | null
          farm_name_snapshot?: string | null
          farm_zone_snapshot?: string | null
          id?: string
          operational_status?: string
          supplier_code_snapshot?: string
          supplier_id?: string
          supplier_name_snapshot?: string
          synced_commercial_version?: number
          synchronized_at?: string | null
          synchronized_by?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "purchase_orders_cancelled_by_fkey"
            columns: ["cancelled_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_orders_carrier_id_fkey"
            columns: ["carrier_id"]
            isOneToOne: false
            referencedRelation: "carriers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_orders_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_orders_farm_id_fkey"
            columns: ["farm_id"]
            isOneToOne: false
            referencedRelation: "farms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_orders_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_orders_synchronized_by_fkey"
            columns: ["synchronized_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_orders_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      suppliers: {
        Row: {
          code: string
          created_at: string
          created_by: string | null
          id: string
          is_active: boolean
          name: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          code?: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          name: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          code?: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          name?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      trailers: {
        Row: {
          asset_type: string
          carrier_id: string | null
          code: string
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          plate: string | null
          status: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          asset_type: string
          carrier_id?: string | null
          code?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          plate?: string | null
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          asset_type?: string
          carrier_id?: string | null
          code?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          plate?: string | null
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "trailers_carrier_id_fkey"
            columns: ["carrier_id"]
            isOneToOne: false
            referencedRelation: "carriers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trailers_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trailers_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      admin_set_user_active: {
        Args: {
          active: boolean
          correlation_id?: string
          target_user_id: string
        }
        Returns: undefined
      }
      admin_set_user_role: {
        Args: {
          correlation_id?: string
          new_role: Database["public"]["Enums"]["app_role"]
          target_user_id: string
        }
        Returns: undefined
      }
      assert_purchase_order_payload: {
        Args: { p_allowed: string[]; p_payload: Json; p_required: string[] }
        Returns: undefined
      }
      create_purchase_order_commercial: {
        Args: { p_payload: Json }
        Returns: Json
      }
      create_purchase_order_commercial_internal: {
        Args: {
          p_currency_code: string
          p_dispatch_date: string
          p_items: Json
          p_supplier_id: string
        }
        Returns: Json
      }
      current_user_role: {
        Args: never
        Returns: Database["public"]["Enums"]["app_role"]
      }
      is_active_user: { Args: never; Returns: boolean }
      is_admin: { Args: never; Returns: boolean }
      parse_purchase_order_date: { Args: { p_value: string }; Returns: string }
      parse_purchase_order_uuid: {
        Args: { p_error: string; p_value: string }
        Returns: string
      }
      purchase_order_commercial_detail: {
        Args: { p_purchase_order_id: string }
        Returns: Json
      }
      purchase_order_commercial_list: { Args: never; Returns: Json[] }
      purchase_order_operational_detail: {
        Args: { p_purchase_order_id: string }
        Returns: Json
      }
      purchase_order_operational_list: { Args: never; Returns: Json[] }
      set_display_name: {
        Args: { new_display_name: string }
        Returns: undefined
      }
      update_purchase_order_commercial: {
        Args: { p_payload: Json }
        Returns: Json
      }
      update_purchase_order_commercial_internal: {
        Args: {
          p_dispatch_date: string
          p_expected_commercial_version: number
          p_items: Json
          p_purchase_order_id: string
          p_supplier_id: string
        }
        Returns: Json
      }
      update_purchase_order_logistics: {
        Args: { p_payload: Json }
        Returns: Json
      }
      update_purchase_order_logistics_internal: {
        Args: {
          p_carrier_id: string
          p_destination: string
          p_expected_commercial_version: number
          p_farm_id: string
          p_purchase_order_id: string
        }
        Returns: Json
      }
      validate_purchase_order_items: {
        Args: { p_items: Json }
        Returns: {
          item: Json
          ordinal: number
        }[]
      }
    }
    Enums: {
      app_role: "administrator" | "buyer" | "t1_programmer" | "driver"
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
      app_role: ["administrator", "buyer", "t1_programmer", "driver"],
    },
  },
} as const
