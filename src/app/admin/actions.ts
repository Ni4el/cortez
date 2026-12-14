"use server";

import { updateTag } from "next/cache";
import { createClient } from "@supabase/supabase-js";
import { createSupabaseServerClient } from "@/lib/supabase/server";

async function isAdminRequest(accessToken?: string) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (accessToken && url && key) {
    const supabase = createClient(url, key, {
      auth: { autoRefreshToken: false, persistSession: false },
      global: {
        headers: { Authorization: `Bearer ${accessToken}` },
        fetch: (input, init) => fetch(input, { ...init, cache: "no-store" }),
      },
    });
    const { data: auth, error: authError } = await supabase.auth.getUser(accessToken);
    if (authError || !auth.user) return false;
    const { data: admin, error } = await supabase
      .from("admin_users")
      .select("user_id")
      .eq("user_id", auth.user.id)
      .maybeSingle();
    return !error && Boolean(admin);
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return false;
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return false;
  const { data: admin, error } = await supabase
    .from("admin_users")
    .select("user_id")
    .eq("user_id", auth.user.id)
    .maybeSingle();
  return !error && Boolean(admin);
}

export async function revalidateArtworkCatalog(accessToken?: string) {
  if (!(await isAdminRequest(accessToken))) return { ok: false };
  updateTag("artworks");
  updateTag("catalog");
  return { ok: true };
}

export async function revalidateExhibitions(accessToken?: string) {
  if (!(await isAdminRequest(accessToken))) return { ok: false };
  updateTag("exhibitions");
  updateTag("catalog");
  return { ok: true };
}
