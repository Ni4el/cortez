import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { defaultLocale, isSupportedLocale, supportedLocales } from "@/lib/locale-routing";

const skippedPrefixes = ["/_next", "/media", "/favicons", "/api"];

function legacyCatalogRedirect(request: NextRequest, localePrefix: string) {
  const requestedCatalog = request.nextUrl.searchParams.get("katalog")?.trim();
  if (!requestedCatalog) return null;
  const url = request.nextUrl.clone();
  url.pathname = `${localePrefix}/katalogi/${encodeURIComponent(requestedCatalog)}`;
  url.searchParams.delete("katalog");
  return NextResponse.redirect(url, 308);
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (
    skippedPrefixes.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))
    || pathname === "/admin"
    || pathname.startsWith("/admin/")
    || pathname === "/robots.txt"
    || pathname === "/sitemap.xml"
  ) {
    return NextResponse.next();
  }

  const firstSegment = pathname.split("/")[1];

  if (firstSegment === defaultLocale) {
    const rest = pathname.slice(`/${defaultLocale}`.length) || "/";
    if (rest === "/katalogi") {
      const legacyRedirect = legacyCatalogRedirect(request, "");
      if (legacyRedirect) return legacyRedirect;
    }
    const url = request.nextUrl.clone();
    url.pathname = rest.startsWith("/") ? rest : `/${rest}`;
    return NextResponse.redirect(url, 308);
  }

  if (isSupportedLocale(firstSegment) || supportedLocales.includes(firstSegment)) {
    if (pathname === `/${firstSegment}/katalogi`) {
      const legacyRedirect = legacyCatalogRedirect(request, `/${firstSegment}`);
      if (legacyRedirect) return legacyRedirect;
    }
    return NextResponse.next();
  }

  if (pathname === "/katalogi") {
    const legacyRedirect = legacyCatalogRedirect(request, "");
    if (legacyRedirect) return legacyRedirect;
  }

  const url = request.nextUrl.clone();
  url.pathname = `/${defaultLocale}${pathname === "/" ? "" : pathname}`;
  return NextResponse.rewrite(url);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|media/|favicon.ico|robots.txt|sitemap.xml|.*\\.[^/]+).*)"],
};
