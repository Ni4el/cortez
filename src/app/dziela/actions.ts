"use server";

import { updateTag } from "next/cache";
import { createPublicSupabaseClient } from "@/lib/supabase/public";

export async function reserveArtworkAction(slug: string, email: string, locale = "pl-PL", currency = "PLN") {
  try {
    const supabase = createPublicSupabaseClient();
    const { data, error } = await supabase.rpc("reserve_artwork", { p_slug: slug, p_email: email, p_locale: locale, p_currency: currency });
    if (error) return { ok: false as const, error: error.message };
    updateTag("artworks");
    updateTag("catalog");
    return { ok: true as const, reservation: data };
  } catch (error) {
    return { ok: false as const, error: error instanceof Error ? error.message : "Nie udało się zarezerwować obrazu." };
  }
}
