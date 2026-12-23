"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { useLocale } from "@/components/locale-provider";
import { useConsent } from "@/components/consent-provider";
import { flushAnalytics, routeForPath, setAnalyticsConsentState, setAnalyticsContext, track, trackPageView, trackScrollDepth, trackUiClick } from "@/lib/analytics";
import { setGa4Consent } from "@/lib/ga4";

const scrollMarks = [25, 50, 75, 90];

export function AnalyticsProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { language, currency } = useLocale();
  const { analyticsConsent } = useConsent();

  useEffect(() => {
    setAnalyticsConsentState(analyticsConsent);
    setGa4Consent(analyticsConsent === "granted");
  }, [analyticsConsent]);

  useEffect(() => {
    setAnalyticsContext({ language: language.code, currency });
  }, [language.code, currency]);

  useEffect(() => {
    if (analyticsConsent !== "granted") return;
    let referrerHost = "";
    try {
      const host = document.referrer ? new URL(document.referrer).hostname.toLowerCase() : "";
      if (host && host !== window.location.hostname.toLowerCase()) referrerHost = host;
    } catch {}
    setAnalyticsContext({
      path: pathname,
      route: routeForPath(pathname),
      ...(referrerHost ? { referrerHost } : {}),
    });
    trackPageView();
  }, [pathname, analyticsConsent]);

  useEffect(() => {
    if (analyticsConsent !== "granted") return;
    let ticking = false;
    let activeSince: number | null = null;
    let lastActivity = Date.now();
    let accumulated = 0;

    function markActivity() {
      const now = Date.now();
      lastActivity = now;
      if (document.visibilityState === "visible" && activeSince == null) activeSince = now;
    }

    function flushEngagement() {
      if (activeSince != null) {
        accumulated += Math.max(0, Math.min(Date.now(), lastActivity + 30_000) - activeSince);
        activeSince = null;
      }
      if (accumulated >= 1000) track("engagement_time", { engagement_ms: Math.round(accumulated) });
      accumulated = 0;
    }

    function tickEngagement() {
      if (document.visibilityState !== "visible") {
        flushEngagement();
        return;
      }
      const now = Date.now();
      if (activeSince != null) {
        if (now - lastActivity > 30_000) {
          accumulated += Math.max(0, Math.min(now, lastActivity + 30_000) - activeSince);
          activeSince = null;
        } else {
          accumulated += now - activeSince;
          activeSince = now;
        }
      }
      if (accumulated >= 30_000) {
        track("engagement_time", { engagement_ms: Math.round(accumulated) });
        accumulated = 0;
      }
    }

    function onClick(event: MouseEvent) {
      const target = event.target as Element | null;
      const element = target?.closest("[data-analytics]");
      if (element) trackUiClick(element);
    }

    function onScroll() {
      if (ticking || document.visibilityState !== "visible") return;
      ticking = true;
      window.requestAnimationFrame(() => {
        ticking = false;
        const scrollable = document.documentElement.scrollHeight - window.innerHeight;
        if (scrollable <= 0) return;
        const percent = ((window.scrollY + window.innerHeight) / document.documentElement.scrollHeight) * 100;
        for (const mark of scrollMarks) {
          if (percent >= mark) trackScrollDepth(mark);
        }
      });
    }

    function onVisibilityChange() {
      if (document.visibilityState === "hidden") {
        flushEngagement();
        void flushAnalytics();
      } else {
        markActivity();
      }
    }

    function onPageHide() {
      flushEngagement();
      void flushAnalytics();
    }

    markActivity();
    const engagementTimer = window.setInterval(tickEngagement, 15_000);
    document.addEventListener("click", onClick, true);
    window.addEventListener("scroll", onScroll, { passive: true });
    for (const eventName of ["pointerdown", "keydown", "scroll", "touchstart"] as const) {
      window.addEventListener(eventName, markActivity, { passive: true });
    }
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("pagehide", onPageHide);

    return () => {
      window.clearInterval(engagementTimer);
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("scroll", onScroll);
      for (const eventName of ["pointerdown", "keydown", "scroll", "touchstart"] as const) {
        window.removeEventListener(eventName, markActivity);
      }
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("pagehide", onPageHide);
      flushEngagement();
      void flushAnalytics();
    };
  }, [pathname, analyticsConsent]);

  return <>{children}</>;
}
