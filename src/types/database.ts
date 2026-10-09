export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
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
      destinations: {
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
      driver_fleet_assignments: {
        Row: {
          carrier_id: string
          created_at: string
          created_by: string | null
          driver_id: string
          end_date: string | null
          end_reason: string | null
          fleet_unit_id: string
          id: string
          observations: string | null
          reactivated_from_assignment_id: string | null
          start_date: string
          trailer_id: string | null
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          carrier_id: string
          created_at?: string
          created_by?: string | null
          driver_id: string
          end_date?: string | null
          end_reason?: string | null
          fleet_unit_id: string
          id?: string
          observations?: string | null
          reactivated_from_assignment_id?: string | null
          start_date?: string
          trailer_id?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          carrier_id?: string
          created_at?: string
          created_by?: string | null
          driver_id?: string
          end_date?: string | null
          end_reason?: string | null
          fleet_unit_id?: string
          id?: string
          observations?: string | null
          reactivated_from_assignment_id?: string | null
          start_date?: string
          trailer_id?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "driver_fleet_assignments_carrier_id_fkey"
            columns: ["carrier_id"]
            isOneToOne: false
            referencedRelation: "carriers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "driver_fleet_assignments_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "driver_fleet_assignments_driver_id_fkey"
            columns: ["driver_id"]
            isOneToOne: false
            referencedRelation: "drivers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "driver_fleet_assignments_fleet_unit_id_fkey"
            columns: ["fleet_unit_id"]
            isOneToOne: false
            referencedRelation: "fleet_units"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "driver_fleet_assignments_reactivated_from_fkey"
            columns: ["reactivated_from_assignment_id"]
            isOneToOne: false
            referencedRelation: "driver_fleet_assignments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "driver_fleet_assignments_trailer_id_fkey"
            columns: ["trailer_id"]
            isOneToOne: false
            referencedRelation: "trailers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "driver_fleet_assignments_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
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
          profile_id: string | null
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
          profile_id?: string | null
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
          profile_id?: string | null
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
            foreignKeyName: "drivers_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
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
      farm_driver_notes: {
        Row: {
          created_at: string
          driver_id: string
          farm_id: string
          id: string
          is_active: boolean
          note: string
          route_id: string | null
          updated_at: string | null
        }
        Insert: {
          created_at?: string
          driver_id: string
          farm_id: string
          id?: string
          is_active?: boolean
          note: string
          route_id?: string | null
          updated_at?: string | null
        }
        Update: {
          created_at?: string
          driver_id?: string
          farm_id?: string
          id?: string
          is_active?: boolean
          note?: string
          route_id?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "farm_driver_notes_driver_id_fkey"
            columns: ["driver_id"]
            isOneToOne: false
            referencedRelation: "drivers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "farm_driver_notes_farm_id_fkey"
            columns: ["farm_id"]
            isOneToOne: false
            referencedRelation: "farms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "farm_driver_notes_route_id_fkey"
            columns: ["route_id"]
            isOneToOne: false
            referencedRelation: "routes"
            referencedColumns: ["id"]
          },
        ]
      }
      farm_reference_media: {
        Row: {
          caption: string | null
          created_at: string
          farm_id: string
          id: string
          is_active: boolean
          media_type: string
          mime_type: string
          original_filename: string | null
          route_id: string | null
          size_bytes: number | null
          storage_bucket: string
          storage_path: string
          uploaded_by_profile_id: string
        }
        Insert: {
          caption?: string | null
          created_at?: string
          farm_id: string
          id?: string
          is_active?: boolean
          media_type: string
          mime_type: string
          original_filename?: string | null
          route_id?: string | null
          size_bytes?: number | null
          storage_bucket?: string
          storage_path: string
          uploaded_by_profile_id: string
        }
        Update: {
          caption?: string | null
          created_at?: string
          farm_id?: string
          id?: string
          is_active?: boolean
          media_type?: string
          mime_type?: string
          original_filename?: string | null
          route_id?: string | null
          size_bytes?: number | null
          storage_bucket?: string
          storage_path?: string
          uploaded_by_profile_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "farm_reference_media_farm_id_fkey"
            columns: ["farm_id"]
            isOneToOne: false
            referencedRelation: "farms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "farm_reference_media_route_id_fkey"
            columns: ["route_id"]
            isOneToOne: false
            referencedRelation: "routes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "farm_reference_media_uploaded_by_profile_id_fkey"
            columns: ["uploaded_by_profile_id"]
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
          estimated_outbound_minutes: number | null
          estimated_return_minutes: number | null
          id: string
          is_active: boolean
          latitude: number | null
          longitude: number | null
          name: string
          outbound_distance_km: number | null
          return_distance_km: number | null
          supplier_id: string
          updated_at: string
          updated_by: string | null
          zone: string
        }
        Insert: {
          code?: string
          created_at?: string
          created_by?: string | null
          estimated_outbound_minutes?: number | null
          estimated_return_minutes?: number | null
          id?: string
          is_active?: boolean
          latitude?: number | null
          longitude?: number | null
          name: string
          outbound_distance_km?: number | null
          return_distance_km?: number | null
          supplier_id: string
          updated_at?: string
          updated_by?: string | null
          zone: string
        }
        Update: {
          code?: string
          created_at?: string
          created_by?: string | null
          estimated_outbound_minutes?: number | null
          estimated_return_minutes?: number | null
          id?: string
          is_active?: boolean
          latitude?: number | null
          longitude?: number | null
          name?: string
          outbound_distance_km?: number | null
          return_distance_km?: number | null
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
      file_assets: {
        Row: {
          created_at: string
          declared_size_bytes: number
          entity_id: string
          entity_type: string
          etag: string | null
          failure_reason: string | null
          finalized_at: string | null
          id: string
          mime_type: string
          object_key: string
          original_filename: string | null
          purpose: string | null
          size_bytes: number | null
          status: string
          storage_bucket: string
          storage_provider: string
          upload_expires_at: string
          uploaded_by: string
        }
        Insert: {
          created_at?: string
          declared_size_bytes: number
          entity_id: string
          entity_type: string
          etag?: string | null
          failure_reason?: string | null
          finalized_at?: string | null
          id?: string
          mime_type: string
          object_key: string
          original_filename?: string | null
          purpose?: string | null
          size_bytes?: number | null
          status?: string
          storage_bucket?: string
          storage_provider?: string
          upload_expires_at: string
          uploaded_by: string
        }
        Update: {
          created_at?: string
          declared_size_bytes?: number
          entity_id?: string
          entity_type?: string
          etag?: string | null
          failure_reason?: string | null
          finalized_at?: string | null
          id?: string
          mime_type?: string
          object_key?: string
          original_filename?: string | null
          purpose?: string | null
          size_bytes?: number | null
          status?: string
          storage_bucket?: string
          storage_provider?: string
          upload_expires_at?: string
          uploaded_by?: string
        }
        Relationships: []
      }
      fleet_unit_fuel_types: {
        Row: {
          created_at: string
          fleet_unit_id: string
          fuel_type_id: string
        }
        Insert: {
          created_at?: string
          fleet_unit_id: string
          fuel_type_id: string
        }
        Update: {
          created_at?: string
          fleet_unit_id?: string
          fuel_type_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "fleet_unit_fuel_types_fleet_unit_id_fkey"
            columns: ["fleet_unit_id"]
            isOneToOne: false
            referencedRelation: "fleet_units"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fleet_unit_fuel_types_fuel_type_id_fkey"
            columns: ["fuel_type_id"]
            isOneToOne: false
            referencedRelation: "fuel_types"
            referencedColumns: ["id"]
          },
        ]
      }
      fleet_units: {
        Row: {
          capacity_crates: number | null
          carrier_id: string | null
          code: string
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          max_payload_kg: number | null
          plate: string
          status: string
          updated_at: string
          updated_by: string | null
          vehicle_type: string
        }
        Insert: {
          capacity_crates?: number | null
          carrier_id?: string | null
          code?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          max_payload_kg?: number | null
          plate: string
          status?: string
          updated_at?: string
          updated_by?: string | null
          vehicle_type: string
        }
        Update: {
          capacity_crates?: number | null
          carrier_id?: string | null
          code?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          max_payload_kg?: number | null
          plate?: string
          status?: string
          updated_at?: string
          updated_by?: string | null
          vehicle_type?: string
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
      fuel_types: {
        Row: {
          code: string
          created_at: string
          id: string
          is_active: boolean
          name: string
        }
        Insert: {
          code: string
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
        }
        Update: {
          code?: string
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
        }
        Relationships: []
      }
      notifications: {
        Row: {
          body: string
          created_at: string
          created_by: string | null
          id: string
          payload: Json
          read_at: string | null
          recipient_profile_id: string
          route_id: string | null
          title: string
          type: string
        }
        Insert: {
          body: string
          created_at?: string
          created_by?: string | null
          id?: string
          payload?: Json
          read_at?: string | null
          recipient_profile_id: string
          route_id?: string | null
          title: string
          type: string
        }
        Update: {
          body?: string
          created_at?: string
          created_by?: string | null
          id?: string
          payload?: Json
          read_at?: string | null
          recipient_profile_id?: string
          route_id?: string | null
          title?: string
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_recipient_profile_id_fkey"
            columns: ["recipient_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_route_id_fkey"
            columns: ["route_id"]
            isOneToOne: false
            referencedRelation: "routes"
            referencedColumns: ["id"]
          },
        ]
      }
      origins: {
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
          purchasing_company_code_snapshot: string | null
          purchasing_company_id: string | null
          purchasing_company_name_snapshot: string | null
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
          purchasing_company_code_snapshot?: string | null
          purchasing_company_id?: string | null
          purchasing_company_name_snapshot?: string | null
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
          purchasing_company_code_snapshot?: string | null
          purchasing_company_id?: string | null
          purchasing_company_name_snapshot?: string | null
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
            foreignKeyName: "purchase_orders_purchasing_company_id_fkey"
            columns: ["purchasing_company_id"]
            isOneToOne: false
            referencedRelation: "purchasing_companies"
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
      purchasing_companies: {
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
        Relationships: [
          {
            foreignKeyName: "purchasing_companies_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchasing_companies_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      route_events: {
        Row: {
          actor_profile_id: string
          created_at: string
          event_type: string
          from_status: string | null
          id: string
          occurred_at: string
          payload: Json
          route_id: string
          route_version: number
          to_status: string | null
        }
        Insert: {
          actor_profile_id: string
          created_at?: string
          event_type: string
          from_status?: string | null
          id?: string
          occurred_at: string
          payload?: Json
          route_id: string
          route_version: number
          to_status?: string | null
        }
        Update: {
          actor_profile_id?: string
          created_at?: string
          event_type?: string
          from_status?: string | null
          id?: string
          occurred_at?: string
          payload?: Json
          route_id?: string
          route_version?: number
          to_status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "route_events_actor_profile_id_fkey"
            columns: ["actor_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "route_events_route_id_fkey"
            columns: ["route_id"]
            isOneToOne: false
            referencedRelation: "routes"
            referencedColumns: ["id"]
          },
        ]
      }
      route_lines: {
        Row: {
          actual_average_weight_kg: number | null
          actual_crates: number
          assigned_crates: number
          birds_per_crate_snapshot: number
          created_at: string
          display_order: number
          id: string
          maximum_weight_kg_snapshot: number
          minimum_weight_kg_snapshot: number
          observations: string | null
          ordered_crates_snapshot: number
          planned_average_weight_kg: number | null
          price_category: number
          price_per_kg_snapshot: number
          product_code_snapshot: string
          product_id: string
          product_name_snapshot: string
          purchase_order_item_id: string
          route_id: string
          updated_at: string
        }
        Insert: {
          actual_average_weight_kg?: number | null
          actual_crates?: number
          assigned_crates: number
          birds_per_crate_snapshot: number
          created_at?: string
          display_order: number
          id?: string
          maximum_weight_kg_snapshot: number
          minimum_weight_kg_snapshot: number
          observations?: string | null
          ordered_crates_snapshot: number
          planned_average_weight_kg?: number | null
          price_category: number
          price_per_kg_snapshot: number
          product_code_snapshot: string
          product_id: string
          product_name_snapshot: string
          purchase_order_item_id: string
          route_id: string
          updated_at?: string
        }
        Update: {
          actual_average_weight_kg?: number | null
          actual_crates?: number
          assigned_crates?: number
          birds_per_crate_snapshot?: number
          created_at?: string
          display_order?: number
          id?: string
          maximum_weight_kg_snapshot?: number
          minimum_weight_kg_snapshot?: number
          observations?: string | null
          ordered_crates_snapshot?: number
          planned_average_weight_kg?: number | null
          price_category?: number
          price_per_kg_snapshot?: number
          product_code_snapshot?: string
          product_id?: string
          product_name_snapshot?: string
          purchase_order_item_id?: string
          route_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "route_lines_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "route_lines_purchase_order_item_id_fkey"
            columns: ["purchase_order_item_id"]
            isOneToOne: false
            referencedRelation: "purchase_order_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "route_lines_route_id_fkey"
            columns: ["route_id"]
            isOneToOne: false
            referencedRelation: "routes"
            referencedColumns: ["id"]
          },
        ]
      }
      route_operation_requests: {
        Row: {
          actor_profile_id: string
          completed_at: string | null
          created_at: string
          expires_at: string
          operation: string
          payload_hash: string
          purchase_order_id: string | null
          request_id: string
          result_payload: Json | null
          route_id: string | null
          status: string
          updated_at: string
        }
        Insert: {
          actor_profile_id: string
          completed_at?: string | null
          created_at?: string
          expires_at?: string
          operation: string
          payload_hash: string
          purchase_order_id?: string | null
          request_id: string
          result_payload?: Json | null
          route_id?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          actor_profile_id?: string
          completed_at?: string | null
          created_at?: string
          expires_at?: string
          operation?: string
          payload_hash?: string
          purchase_order_id?: string | null
          request_id?: string
          result_payload?: Json | null
          route_id?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "route_operation_requests_actor_profile_id_fkey"
            columns: ["actor_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "route_operation_requests_purchase_order_id_fkey"
            columns: ["purchase_order_id"]
            isOneToOne: false
            referencedRelation: "purchase_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "route_operation_requests_route_id_fkey"
            columns: ["route_id"]
            isOneToOne: false
            referencedRelation: "routes"
            referencedColumns: ["id"]
          },
        ]
      }
      routes: {
        Row: {
          annul_reason: string | null
          annulled_at: string | null
          annulled_by: string | null
          arrived_destination_at: string | null
          arrived_farm_at: string | null
          arrived_farm_by: string | null
          cancel_reason: string | null
          cancelled_at: string | null
          cancelled_by: string | null
          carrier_code_snapshot: string | null
          carrier_id: string | null
          carrier_name_snapshot: string | null
          code: string
          completed_at: string | null
          completed_by: string | null
          created_at: string
          created_by: string | null
          default_price_category: number
          departed_farm_at: string | null
          departed_farm_by: string | null
          departed_origin_at: string | null
          departure_order: number
          destination_id: string | null
          destination_snapshot: string
          driver_code_snapshot: string | null
          driver_id: string | null
          driver_name_snapshot: string | null
          effective_capacity_crates_snapshot: number | null
          effective_max_payload_kg_snapshot: number | null
          estimated_destination_arrival_driver_at: string | null
          estimated_destination_arrival_t1_at: string | null
          farm_code_snapshot: string
          farm_id: string
          farm_name_snapshot: string
          farm_zone_snapshot: string
          fleet_unit_capacity_crates_snapshot: number | null
          fleet_unit_code_snapshot: string | null
          fleet_unit_id: string | null
          fleet_unit_max_payload_kg_snapshot: number | null
          fleet_unit_plate_snapshot: string | null
          fleet_unit_type_snapshot: string | null
          gross_weight_kg: number | null
          id: string
          loading_completed_at: string | null
          loading_started_at: string | null
          loading_started_by: string | null
          observations: string | null
          origin: string
          origin_id: string | null
          planned_load_weight_kg_snapshot: number | null
          purchase_order_code_snapshot: string
          purchase_order_id: string
          route_date: string
          source_commercial_version: number
          started_by: string | null
          status: string
          supplier_code_snapshot: string
          supplier_id: string
          supplier_name_snapshot: string
          trailer_capacity_crates_snapshot: number | null
          trailer_code_snapshot: string | null
          trailer_id: string | null
          trailer_max_payload_kg_snapshot: number | null
          trailer_plate_snapshot: string | null
          updated_at: string
          updated_by: string | null
          version: number
        }
        Insert: {
          annul_reason?: string | null
          annulled_at?: string | null
          annulled_by?: string | null
          arrived_destination_at?: string | null
          arrived_farm_at?: string | null
          arrived_farm_by?: string | null
          cancel_reason?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          carrier_code_snapshot?: string | null
          carrier_id?: string | null
          carrier_name_snapshot?: string | null
          code?: string
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string
          created_by?: string | null
          default_price_category: number
          departed_farm_at?: string | null
          departed_farm_by?: string | null
          departed_origin_at?: string | null
          departure_order: number
          destination_id?: string | null
          destination_snapshot: string
          driver_code_snapshot?: string | null
          driver_id?: string | null
          driver_name_snapshot?: string | null
          effective_capacity_crates_snapshot?: number | null
          effective_max_payload_kg_snapshot?: number | null
          estimated_destination_arrival_driver_at?: string | null
          estimated_destination_arrival_t1_at?: string | null
          farm_code_snapshot: string
          farm_id: string
          farm_name_snapshot: string
          farm_zone_snapshot: string
          fleet_unit_capacity_crates_snapshot?: number | null
          fleet_unit_code_snapshot?: string | null
          fleet_unit_id?: string | null
          fleet_unit_max_payload_kg_snapshot?: number | null
          fleet_unit_plate_snapshot?: string | null
          fleet_unit_type_snapshot?: string | null
          gross_weight_kg?: number | null
          id?: string
          loading_completed_at?: string | null
          loading_started_at?: string | null
          loading_started_by?: string | null
          observations?: string | null
          origin: string
          origin_id?: string | null
          planned_load_weight_kg_snapshot?: number | null
          purchase_order_code_snapshot: string
          purchase_order_id: string
          route_date: string
          source_commercial_version: number
          started_by?: string | null
          status?: string
          supplier_code_snapshot: string
          supplier_id: string
          supplier_name_snapshot: string
          trailer_capacity_crates_snapshot?: number | null
          trailer_code_snapshot?: string | null
          trailer_id?: string | null
          trailer_max_payload_kg_snapshot?: number | null
          trailer_plate_snapshot?: string | null
          updated_at?: string
          updated_by?: string | null
          version?: number
        }
        Update: {
          annul_reason?: string | null
          annulled_at?: string | null
          annulled_by?: string | null
          arrived_destination_at?: string | null
          arrived_farm_at?: string | null
          arrived_farm_by?: string | null
          cancel_reason?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          carrier_code_snapshot?: string | null
          carrier_id?: string | null
          carrier_name_snapshot?: string | null
          code?: string
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string
          created_by?: string | null
          default_price_category?: number
          departed_farm_at?: string | null
          departed_farm_by?: string | null
          departed_origin_at?: string | null
          departure_order?: number
          destination_id?: string | null
          destination_snapshot?: string
          driver_code_snapshot?: string | null
          driver_id?: string | null
          driver_name_snapshot?: string | null
          effective_capacity_crates_snapshot?: number | null
          effective_max_payload_kg_snapshot?: number | null
          estimated_destination_arrival_driver_at?: string | null
          estimated_destination_arrival_t1_at?: string | null
          farm_code_snapshot?: string
          farm_id?: string
          farm_name_snapshot?: string
          farm_zone_snapshot?: string
          fleet_unit_capacity_crates_snapshot?: number | null
          fleet_unit_code_snapshot?: string | null
          fleet_unit_id?: string | null
          fleet_unit_max_payload_kg_snapshot?: number | null
          fleet_unit_plate_snapshot?: string | null
          fleet_unit_type_snapshot?: string | null
          gross_weight_kg?: number | null
          id?: string
          loading_completed_at?: string | null
          loading_started_at?: string | null
          loading_started_by?: string | null
          observations?: string | null
          origin?: string
          origin_id?: string | null
          planned_load_weight_kg_snapshot?: number | null
          purchase_order_code_snapshot?: string
          purchase_order_id?: string
          route_date?: string
          source_commercial_version?: number
          started_by?: string | null
          status?: string
          supplier_code_snapshot?: string
          supplier_id?: string
          supplier_name_snapshot?: string
          trailer_capacity_crates_snapshot?: number | null
          trailer_code_snapshot?: string | null
          trailer_id?: string | null
          trailer_max_payload_kg_snapshot?: number | null
          trailer_plate_snapshot?: string | null
          updated_at?: string
          updated_by?: string | null
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "routes_annulled_by_fkey"
            columns: ["annulled_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "routes_arrived_farm_by_fkey"
            columns: ["arrived_farm_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "routes_cancelled_by_fkey"
            columns: ["cancelled_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "routes_carrier_id_fkey"
            columns: ["carrier_id"]
            isOneToOne: false
            referencedRelation: "carriers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "routes_completed_by_fkey"
            columns: ["completed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "routes_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "routes_departed_farm_by_fkey"
            columns: ["departed_farm_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "routes_destination_id_fkey"
            columns: ["destination_id"]
            isOneToOne: false
            referencedRelation: "destinations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "routes_driver_id_fkey"
            columns: ["driver_id"]
            isOneToOne: false
            referencedRelation: "drivers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "routes_farm_id_fkey"
            columns: ["farm_id"]
            isOneToOne: false
            referencedRelation: "farms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "routes_fleet_unit_id_fkey"
            columns: ["fleet_unit_id"]
            isOneToOne: false
            referencedRelation: "fleet_units"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "routes_loading_started_by_fkey"
            columns: ["loading_started_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "routes_origin_id_fkey"
            columns: ["origin_id"]
            isOneToOne: false
            referencedRelation: "origins"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "routes_purchase_order_id_fkey"
            columns: ["purchase_order_id"]
            isOneToOne: false
            referencedRelation: "purchase_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "routes_started_by_fkey"
            columns: ["started_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "routes_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "routes_trailer_id_fkey"
            columns: ["trailer_id"]
            isOneToOne: false
            referencedRelation: "trailers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "routes_updated_by_fkey"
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
          capacity_crates: number | null
          carrier_id: string | null
          code: string
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          max_payload_kg: number | null
          plate: string | null
          status: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          asset_type: string
          capacity_crates?: number | null
          carrier_id?: string | null
          code?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          max_payload_kg?: number | null
          plate?: string | null
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          asset_type?: string
          capacity_crates?: number | null
          carrier_id?: string | null
          code?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          max_payload_kg?: number | null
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
      vehicle_mileage_fuel_log_routes: {
        Row: {
          created_at: string
          id: string
          log_id: string
          route_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          log_id: string
          route_id: string
        }
        Update: {
          created_at?: string
          id?: string
          log_id?: string
          route_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vehicle_mileage_fuel_log_routes_log_id_fkey"
            columns: ["log_id"]
            isOneToOne: false
            referencedRelation: "vehicle_mileage_fuel_logs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_mileage_fuel_log_routes_route_id_fkey"
            columns: ["route_id"]
            isOneToOne: false
            referencedRelation: "routes"
            referencedColumns: ["id"]
          },
        ]
      }
      vehicle_mileage_fuel_logs: {
        Row: {
          created_at: string
          created_by_profile_id: string
          distance_km: number | null
          driver_id: string
          efficiency_km_per_liter: number | null
          fleet_unit_id: string
          fuel_quantity: number
          fuel_quantity_liters: number | null
          fuel_type_id: string
          fuel_unit: string
          id: string
          log_date: string
          notes: string | null
          odometer_km: number
          odometer_photo_bucket: string | null
          odometer_photo_path: string | null
          previous_odometer_km: number | null
          recorded_at: string
          status: string
          trip_direction: string | null
          updated_at: string | null
        }
        Insert: {
          created_at?: string
          created_by_profile_id: string
          distance_km?: number | null
          driver_id: string
          efficiency_km_per_liter?: number | null
          fleet_unit_id: string
          fuel_quantity: number
          fuel_quantity_liters?: number | null
          fuel_type_id: string
          fuel_unit: string
          id?: string
          log_date: string
          notes?: string | null
          odometer_km: number
          odometer_photo_bucket?: string | null
          odometer_photo_path?: string | null
          previous_odometer_km?: number | null
          recorded_at: string
          status?: string
          trip_direction?: string | null
          updated_at?: string | null
        }
        Update: {
          created_at?: string
          created_by_profile_id?: string
          distance_km?: number | null
          driver_id?: string
          efficiency_km_per_liter?: number | null
          fleet_unit_id?: string
          fuel_quantity?: number
          fuel_quantity_liters?: number | null
          fuel_type_id?: string
          fuel_unit?: string
          id?: string
          log_date?: string
          notes?: string | null
          odometer_km?: number
          odometer_photo_bucket?: string | null
          odometer_photo_path?: string | null
          previous_odometer_km?: number | null
          recorded_at?: string
          status?: string
          trip_direction?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "vehicle_mileage_fuel_logs_created_by_profile_id_fkey"
            columns: ["created_by_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_mileage_fuel_logs_driver_id_fkey"
            columns: ["driver_id"]
            isOneToOne: false
            referencedRelation: "drivers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_mileage_fuel_logs_fleet_unit_id_fkey"
            columns: ["fleet_unit_id"]
            isOneToOne: false
            referencedRelation: "fleet_units"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_mileage_fuel_logs_fuel_type_id_fkey"
            columns: ["fuel_type_id"]
            isOneToOne: false
            referencedRelation: "fuel_types"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      admin_fleet_unit_fuel_config: { Args: { p_payload: Json }; Returns: Json }
      admin_monthly_mileage_fuel_report: {
        Args: { p_payload: Json }
        Returns: Json
      }
      admin_set_fleet_unit_fuel_types: {
        Args: { p_payload: Json }
        Returns: Json
      }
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
      annul_route: { Args: { p_payload: Json }; Returns: Json }
      arrive_at_farm: { Args: { p_payload: Json }; Returns: Json }
      assert_purchase_order_payload: {
        Args: { p_allowed: string[]; p_payload: Json; p_required: string[] }
        Returns: undefined
      }
      assign_purchase_order_purchasing_company: {
        Args: { p_payload: Json }
        Returns: Json
      }
      cancel_route: { Args: { p_payload: Json }; Returns: Json }
      complete_route: { Args: { p_payload: Json }; Returns: Json }
      create_purchase_order_commercial: {
        Args: { p_payload: Json }
        Returns: Json
      }
      create_purchase_order_commercial_internal: {
        Args: {
          p_currency_code: string
          p_dispatch_date: string
          p_items: Json
          p_purchasing_company_id: string
          p_supplier_id: string
        }
        Returns: Json
      }
      create_route: { Args: { p_payload: Json }; Returns: Json }
      current_user_role: {
        Args: never
        Returns: Database["public"]["Enums"]["app_role"]
      }
      driver_add_farm_note: { Args: { p_payload: Json }; Returns: Json }
      driver_create_mileage_fuel_log: {
        Args: { p_payload: Json }
        Returns: Json
      }
      driver_mileage_log_vehicle_options: {
        Args: { p_payload: Json }
        Returns: Json
      }
      driver_my_mileage_fuel_logs: { Args: { p_payload: Json }; Returns: Json }
      driver_my_routes: { Args: { p_payload: Json }; Returns: Json }
      driver_route_detail: { Args: { p_payload: Json }; Returns: Json }
      farm_driver_can_upload_media: {
        Args: { p_farm_id: string }
        Returns: boolean
      }
      farm_driver_has_route_to_farm: {
        Args: { p_farm_id: string }
        Returns: boolean
      }
      farm_reference_summary: {
        Args: { p_farm_id: string; p_include_notes?: boolean }
        Returns: Json
      }
      file_asset_can_finalize: { Args: { p_file_id: string }; Returns: string }
      file_asset_can_upload: {
        Args: { p_entity_id: string; p_entity_type: string }
        Returns: string
      }
      file_asset_can_view: {
        Args: { p_entity_id: string; p_entity_type: string }
        Returns: string
      }
      file_asset_create_pending_internal:
        | {
            Args: {
              p_actor_user_id: string
              p_declared_size_bytes: number
              p_entity_id: string
              p_entity_type: string
              p_mime_type: string
              p_original_filename?: string
            }
            Returns: Json
          }
        | {
            Args: {
              p_actor_user_id: string
              p_declared_size_bytes: number
              p_entity_id: string
              p_entity_type: string
              p_mime_type: string
              p_original_filename: string
              p_purpose: string
            }
            Returns: Json
          }
      file_asset_entity_authorized: {
        Args: {
          p_action: string
          p_actor_user_id: string
          p_entity_id: string
          p_entity_type: string
        }
        Returns: string
      }
      file_asset_finalize_internal:
        | {
            Args: {
              p_actor_user_id: string
              p_actual_size_bytes: number
              p_content_type_observed: string
              p_etag?: string
              p_file_id: string
            }
            Returns: Json
          }
        | {
            Args: {
              p_actor_user_id: string
              p_actual_size_bytes: number
              p_content_signature_valid: boolean
              p_content_type_observed: string
              p_etag: string
              p_file_id: string
            }
            Returns: Json
          }
      finish_loading_and_depart: { Args: { p_payload: Json }; Returns: Json }
      insert_route_event: {
        Args: {
          p_actor_profile_id: string
          p_event_type: string
          p_from_status: string
          p_occurred_at: string
          p_payload?: Json
          p_route_id: string
          p_route_version: number
          p_to_status: string
        }
        Returns: string
      }
      is_active_user: { Args: never; Returns: boolean }
      is_admin: { Args: never; Returns: boolean }
      list_routes_operational: { Args: { p_payload: Json }; Returns: Json }
      mileage_log_owned_by_current_driver: {
        Args: { p_log_id: string }
        Returns: boolean
      }
      mileage_log_photo_path_authorized: {
        Args: { p_log_id: string; p_path_fleet_unit_id: string }
        Returns: boolean
      }
      next_route_departure_order: {
        Args: { p_check_departure_order?: number; p_route_date: string }
        Returns: Json
      }
      normalize_route_location_name: {
        Args: { p_name: string }
        Returns: string
      }
      parse_purchase_order_date: { Args: { p_value: string }; Returns: string }
      parse_purchase_order_uuid: {
        Args: { p_error: string; p_value: string }
        Returns: string
      }
      preview_route_allocation: { Args: { p_payload: Json }; Returns: Json }
      purchase_order_commercial_detail: {
        Args: { p_purchase_order_id: string }
        Returns: Json
      }
      purchase_order_commercial_detail_core: {
        Args: { p_order_id: string }
        Returns: Json
      }
      purchase_order_commercial_list: { Args: never; Returns: Json[] }
      purchase_order_latest_supplier_product_price: {
        Args: { p_product_id: string; p_supplier_id: string }
        Returns: Json
      }
      purchase_order_operational_detail: {
        Args: { p_purchase_order_id: string }
        Returns: Json
      }
      purchase_order_operational_list: { Args: never; Returns: Json[] }
      reactivate_driver_fleet_assignment: {
        Args: { p_payload: Json }
        Returns: Json
      }
      recompute_purchase_order_operational_status: {
        Args: { p_purchase_order_id: string }
        Returns: undefined
      }
      route_active_resource_conflict: {
        Args: {
          p_driver_id: string
          p_exclude_route_id?: string
          p_fleet_unit_id: string
          p_trailer_id: string
        }
        Returns: string
      }
      route_assigned_coverage: {
        Args: { p_exclude_route_id?: string; p_purchase_order_item_id: string }
        Returns: {
          actual_covered: number
          assigned_elsewhere: number
          ordered_crates: number
        }[]
      }
      route_capacity_evaluation: {
        Args: { p_proposed_total: number; p_trailer_capacity: number }
        Returns: Json
      }
      route_complete_operation_request: {
        Args: {
          p_actor_profile_id: string
          p_operation: string
          p_payload_hash: string
          p_request_id: string
          p_result_payload: Json
          p_route_id?: string
        }
        Returns: Json
      }
      route_create_notification: {
        Args: {
          p_body: string
          p_created_by: string
          p_payload: Json
          p_recipient_profile_id: string
          p_route_id: string
          p_title: string
          p_type: string
        }
        Returns: undefined
      }
      route_detail: { Args: { p_payload: Json }; Returns: Json }
      route_effective_capacity: {
        Args: {
          p_trailer_capacity_crates: number
          p_trailer_max_payload_kg: number
          p_unit_capacity_crates: number
          p_unit_max_payload_kg: number
          p_vehicle_type: string
        }
        Returns: {
          effective_capacity_crates: number
          effective_max_payload_kg: number
        }[]
      }
      route_hash_canonical_payload: {
        Args: { p_canonical_payload: Json }
        Returns: string
      }
      route_lima_date: { Args: never; Returns: string }
      route_normalize_optional_text: {
        Args: { p_value: string }
        Returns: string
      }
      route_release_operation_request: {
        Args: {
          p_actor_profile_id: string
          p_operation: string
          p_payload_hash: string
          p_request_id: string
        }
        Returns: undefined
      }
      route_reserve_operation_request: {
        Args: {
          p_actor_profile_id: string
          p_operation: string
          p_payload_hash: string
          p_purchase_order_id: string
          p_request_id: string
          p_route_id: string
        }
        Returns: {
          reservation_state: string
          result_payload: Json
        }[]
      }
      route_resource_conflict_code: {
        Args: { p_constraint_name: string }
        Returns: string
      }
      route_state_shape_is_valid: {
        Args: { p_route: Database["public"]["Tables"]["routes"]["Row"] }
        Returns: boolean
      }
      set_display_name: {
        Args: { new_display_name: string }
        Returns: undefined
      }
      start_loading: { Args: { p_payload: Json }; Returns: Json }
      start_route: { Args: { p_payload: Json }; Returns: Json }
      update_completed_route_actuals: {
        Args: { p_payload: Json }
        Returns: Json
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
      update_route: { Args: { p_payload: Json }; Returns: Json }
      validate_purchase_order_items: {
        Args: { p_items: Json }
        Returns: {
          item: Json
          ordinal: number
        }[]
      }
      warehouse_t2_qa_get_context: {
        Args: { p_purchase_order_id: string }
        Returns: Json
      }
      warehouse_t2_qa_get_route_context: {
        Args: { p_route_id: string }
        Returns: Json
      }
      warehouse_t2_qa_list_contexts: { Args: never; Returns: Json }
    }
    Enums: {
      app_role:
        | "administrator"
        | "buyer"
        | "t1_programmer"
        | "driver"
        | "qa_viewer"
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
    Enums: {
      app_role: [
        "administrator",
        "buyer",
        "t1_programmer",
        "driver",
        "qa_viewer",
      ],
    },
  },
} as const

