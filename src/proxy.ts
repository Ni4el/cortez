import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { defaultLocale, isSupportedLocale, supportedLocales } from "@/lib/locale-routing";

const skippedPrefixes = ["/_next", "/media", "/favicons", "/api"];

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
    const url = request.nextUrl.clone();
    url.pathname = rest.startsWith("/") ? rest : `/${rest}`;
    return NextResponse.redirect(url, 308);
  }

  if (isSupportedLocale(firstSegment) || supportedLocales.includes(firstSegment)) {
    const requestHeaders = new Headers(request.headers);
    requestHeaders.set("x-locale", firstSegment);
    return NextResponse.next({ request: { headers: requestHeaders } });
  }

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-locale", defaultLocale);
  const url = request.nextUrl.clone();
  url.pathname = `/${defaultLocale}${pathname === "/" ? "" : pathname}`;
  return NextResponse.rewrite(url, { request: { headers: requestHeaders } });
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|media/|favicon.ico|robots.txt|sitemap.xml|.*\\.[^/]+).*)"],
};
