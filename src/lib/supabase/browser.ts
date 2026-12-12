import { createClient } from "@supabase/supabase-js";

type AdminDatabase = {
  public: {
    Tables: Record<string, {
      Row: Record<string, unknown>;
      Insert: Record<string, unknown>;
      Update: Record<string, unknown>;
      Relationships: [];
    }>;
    Views: Record<string, never>;
    Functions: {
      update_artwork_reservation_status: {
        Args: { p_reservation_id: string; p_status: string };
        Returns: Record<string, unknown> | null;
      };
      create_manual_artwork_reservation: {
        Args: { p_artwork_id: string; p_email: string; p_price_amount?: number | null; p_currency_code?: string | null };
        Returns: Record<string, unknown> | null;
      };
      analytics_summary: {
        Args: { p_from: string; p_to: string; p_language?: string | null; p_currency?: string | null; p_device?: string | null; p_source?: string | null };
        Returns: Record<string, unknown> | null;
      };
      analytics_recent_events: {
        Args: { p_from: string; p_to: string; p_language?: string | null; p_currency?: string | null; p_device?: string | null; p_source?: string | null; p_limit?: number };
        Returns: Record<string, unknown> | null;
      };
    };
    Enums: Record<string, string>;
    CompositeTypes: Record<string, never>;
  };
};

let browserClient: ReturnType<typeof createClient<AdminDatabase>> | null = null;

export function createSupabaseBrowserClient() {
  if (browserClient) return browserClient;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  browserClient = createClient<AdminDatabase>(url, key, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  });
  return browserClient;
}
