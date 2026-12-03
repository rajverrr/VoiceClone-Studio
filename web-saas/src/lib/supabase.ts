import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || "";
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || "";

export const isSupabaseConfigured = Boolean(
  supabaseUrl && supabaseAnonKey && !supabaseUrl.includes("YOUR_PROJECT_REF"),
);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey)
  : null;

export interface UserProfile {
  id: string;
  email: string | null;
  credits_seconds: number;
}

export interface VoiceProfileRow {
  id: string;
  name: string;
  ref_storage_path: string;
  ref_text: string;
  created_at: string;
}

export interface CloneJobRow {
  id: string;
  status: "queued" | "processing" | "completed" | "failed";
  script: string;
  ref_text: string | null;
  language: string;
  credits_reserved: number;
  credits_charged: number;
  output_wav_path: string | null;
  output_mp3_path: string | null;
  duration_sec: number | null;
  error_message: string | null;
  created_at: string;
}
