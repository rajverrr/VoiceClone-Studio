import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";

export const isSupabaseConfigured = Boolean(
  supabaseUrl && supabaseAnonKey && !supabaseUrl.includes("YOUR_PROJECT_REF"),
);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey)
  : null;

export interface UserProfileRow {
  id: string;
  email: string | null;
  credits_seconds: number;
  created_at: string;
}

export interface VoiceProfileRow {
  id: string;
  name: string;
  ref_storage_path: string;
  additional_ref_paths?: string[];
  ref_start_sec?: number | null;
  ref_end_sec?: number | null;
  ref_text: string;
  consent_attested: boolean;
  created_at: string;
}

export interface CloneJobRow {
  id: string;
  status: "queued" | "processing" | "completed" | "failed";
  script: string;
  ref_storage_path: string;
  ref_text: string | null;
  language: string;
  engine?: string | null;
  exaggeration?: number | null;
  cfg_weight?: number | null;
  credits_reserved: number;
  credits_charged: number;
  output_wav_path: string | null;
  output_mp3_path: string | null;
  duration_sec: number | null;
  error_message: string | null;
  created_at: string;
  completed_at: string | null;
}

export interface PaymentOrderRow {
  id: string;
  razorpay_order_id: string;
  razorpay_payment_id: string | null;
  pack_id: string;
  amount_inr_paise: number;
  credits_seconds: number;
  status: "created" | "paid" | "failed";
  created_at: string;
  paid_at: string | null;
}

export async function extractFunctionError(
  fnErr: unknown,
  data: unknown,
  fallback: string,
): Promise<string> {
  if (
    data &&
    typeof data === "object" &&
    "error" in data &&
    typeof (data as { error: unknown }).error === "string"
  ) {
    return (data as { error: string }).error;
  }
  if (fnErr && typeof fnErr === "object" && "context" in fnErr) {
    const ctx = (fnErr as { context?: Response }).context;
    if (ctx && typeof ctx.clone === "function") {
      try {
        const parsed = await ctx.clone().json();
        if (parsed && typeof parsed.error === "string" && parsed.error.trim()) {
          return parsed.error;
        }
      } catch {
        try {
          const text = await ctx.clone().text();
          if (text.trim()) return text.slice(0, 260);
        } catch {
          // ignore
        }
      }
    }
  }
  if (fnErr instanceof Error && fnErr.message) {
    return fnErr.message;
  }
  return fallback;
}
