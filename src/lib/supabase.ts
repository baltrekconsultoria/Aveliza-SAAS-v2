import { createClient } from "@supabase/supabase-js";
import type { Database } from "../types/database";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabasePublishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

if (!supabaseUrl || !supabasePublishableKey) {
  throw new Error("Missing required Supabase environment configuration.");
}

export const supabase = createClient<Database>(supabaseUrl, supabasePublishableKey, {
  auth: { persistSession: import.meta.env.VITE_T1_EPHEMERAL_SESSION !== 'true' },
});
