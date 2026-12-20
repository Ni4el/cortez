"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useLocale } from "@/components/locale-provider";
import { localizedPath } from "@/lib/locale-routing";
import { sectionVisibility } from "@/lib/site-sections";

const links = [
  ["/#start", "start"],
  ...(sectionVisibility.gallery ? [["/#galeria", "gallery"] as const] : []),
  ["/#dziela", "works"],
  ...(sectionVisibility.exhibitions ? [["/#wystawy", "exhibitions"] as const] : []),
  ["/#o-autorze", "about"],
  ...(sectionVisibility.certification ? [["/#certyfikacja", "certification"] as const] : []),
  ...(sectionVisibility.order ? [["/#zamow", "order"] as const] : []),
  ["/#kontakt", "contact"],
] as const;

export function SideNavigation() {
  const { t, language } = useLocale();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const handleKey = (event: KeyboardEvent) => event.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [open]);

  return (
    <>
      <button className="menu-icon" type="button" data-analytics="nav_open" aria-label={t("openNav")} aria-expanded={open} onClick={() => setOpen(true)}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" /></svg>
      </button>
      {open ? <div className="side-nav-backdrop" onClick={() => setOpen(false)} /> : null}
      <aside className={`side-nav-panel${open ? " is-open" : ""}`} aria-label={t("mainMenu")} aria-hidden={!open}>
        <div className="side-nav-heading">
          <Link className="side-nav-wordmark" href={localizedPath("/", language.code)} aria-label={t("home")} onClick={() => setOpen(false)}>
            <Image src="/media/cortez_podpis-256.webp" alt="" width={64} height={64} unoptimized />
          </Link>
          <button type="button" data-analytics="nav_close" aria-label={t("closeNav")} onClick={() => setOpen(false)}>×</button>
        </div>
        <nav>
          {links.map(([href, label]) => <Link key={href} href={localizedPath(href, language.code)} data-analytics={`nav_${label}`} onClick={() => setOpen(false)}>{t(label)}</Link>)}
        </nav>
      </aside>
    </>
  );
}
