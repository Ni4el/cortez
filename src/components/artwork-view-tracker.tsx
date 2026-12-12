"use client";

import { useEffect } from "react";
import { track } from "@/lib/analytics";

export function ArtworkViewTracker({ slug }: { slug: string }) {
  useEffect(() => {
    track("artwork_view", { artwork_slug: slug });
  }, [slug]);
  return null;
}
