"use client";

import Link from "next/link";
import type { ComponentProps } from "react";
import { useLocale } from "@/components/locale-provider";
import { localizedPath } from "@/lib/locale-routing";

/** A wrapper around Next.js Link that records the current landing page section
 *  in sessionStorage before navigating away. Use it for all outbound links on
 *  the landing page so subpages can return to the correct section. */
export function LandingLink({
  href,
  children,
  ...props
}: ComponentProps<typeof Link>) {
  const { language } = useLocale();
  const localizedHref = typeof href === "string" ? localizedPath(href, language.code) : href;

  const handleClick = () => {
    try {
      const hash = typeof window !== "undefined" ? window.location.hash : "";
      const pathname = typeof window !== "undefined" ? window.location.pathname : localizedPath("/", language.code);
      sessionStorage.setItem(
        "landing_nav_origin",
        JSON.stringify({
          href: `${pathname}${hash}`,
          scrollY: typeof window !== "undefined" ? window.scrollY : 0,
          timestamp: Date.now(),
        })
      );
    } catch {}
  };

  return (
    <Link href={localizedHref} onClick={handleClick} {...props}>
      {children}
    </Link>
  );
}
