"use server";

import { updateTag } from "next/cache";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function revalidateArtworkCatalog() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false };
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { ok: false };
  const { data: admin, error } = await supabase
    .from("admin_users")
    .select("user_id")
    .eq("user_id", auth.user.id)
    .maybeSingle();
  if (error || !admin) return { ok: false };
  updateTag("artworks");
  updateTag("catalog");
  return { ok: true };
}

export async function revalidateExhibitions() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false };
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { ok: false };
  const { data: admin, error } = await supabase
    .from("admin_users")
    .select("user_id")
    .eq("user_id", auth.user.id)
    .maybeSingle();
  if (error || !admin) return { ok: false };
  updateTag("exhibitions");
  updateTag("catalog");
  return { ok: true };
}
