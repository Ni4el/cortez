import type { Metadata } from "next";
import Script from "next/script";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { BackToTop } from "@/components/back-to-top";
import { ArtworkScrollRestorer } from "@/components/artwork-scroll-restorer";
import { LocaleProvider } from "@/components/locale-provider";
import { AnalyticsProvider } from "@/components/analytics-provider";
import { ConsentProvider } from "@/components/consent-provider";
import { getRequestPreferences } from "@/lib/i18n.server";
import "./globals.css";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { messages } = await getRequestPreferences();
  return {
    title: { default: "Portfolio Cortez", template: "%s | Portfolio Cortez" },
    description: messages.metaDescription,
    robots: { index: false, follow: false },
    icons: {
      icon: [
        { url: "/media/favicons/favicon.ico", type: "image/x-icon", sizes: "48x48" },
        { url: "/media/favicons/cortez-favicon-512.png", type: "image/png", sizes: "512x512" },
      ],
      shortcut: "/media/favicons/favicon.ico",
      apple: [{ url: "/media/favicons/apple-touch-icon.png", type: "image/png", sizes: "180x180" }],
    },
  };
}

const themeInitScript = `(function(){try{var t=localStorage.getItem("cortez-theme");document.documentElement.dataset.theme=t==="light"?"light":"dark";}catch(e){document.documentElement.dataset.theme="dark";}})();`;

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const preferences = await getRequestPreferences();
  return (
    <html lang={preferences.language.code} data-theme="dark" suppressHydrationWarning>
      <head>
        <Script id="theme-init" strategy="beforeInteractive">{themeInitScript}</Script>
      </head>
      <body>
        <LocaleProvider {...preferences}>
        <ConsentProvider>
        <AnalyticsProvider>
        <a className="skip-link" href="#main-content">{preferences.messages.skip}</a>
        <ArtworkScrollRestorer />
        <div className="site-shell">
          <SiteHeader />
          <main id="main-content">{children}</main>
          <BackToTop />
          <SiteFooter />
        </div>
        </AnalyticsProvider>
        </ConsentProvider>
        </LocaleProvider>
      </body>
    </html>
  );
}
