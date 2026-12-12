"use client";

import { useEffect } from "react";
import { track } from "@/lib/analytics";

export function GalleryViewTracker({ kind, slug, artworkSlug }: { kind: "room" | "view"; slug: string; artworkSlug?: string }) {
  useEffect(() => {
    if (kind === "view") {
      track("view_open", {
        view_slug: slug,
        ...(artworkSlug ? { artwork_slug: artworkSlug } : {}),
      });
    } else {
      track("room_open", { room_slug: slug });
    }
  }, [kind, slug, artworkSlug]);
  return null;
}
