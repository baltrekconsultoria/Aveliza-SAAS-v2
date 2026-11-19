import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../../types/database";

export function readSupabaseProfile(client: SupabaseClient<Database>, userId: string) {
  return client.from("profiles")
    .select("id, display_name, role, is_active")
    .eq("id", userId)
    .maybeSingle();
}
