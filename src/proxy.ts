import { NextResponse, type NextRequest } from "next/server";
import { ANALYTICS, activeAnalytics } from "@/presentation/analytics/analytics";
import {
  LOCALE_COOKIE_MAX_AGE,
  LOCALE_COOKIE_NAME,
  LOCALE_PARAM,
  localeFromParam,
} from "@/presentation/i18n/locale";
import type { Locale } from "@/presentation/i18n/messages";
import { NONCE_HEADER } from "@/presentation/security/requestNonce";
import {
  CSP_REPORT_PATH,
  createNonce,
  policyForPath,
} from "@/shared/infrastructure/http/csp";

/** The request's Cookie header with the locale cookie set to `locale`, other cookies kept. */
function withLocaleCookie(cookieHeader: string | null, locale: Locale): string {
  const others = (cookieHeader ?? "")
    .split(";")
    .map((part) => part.trim())
    .filter((part) => part !== "" && !part.startsWith(`${LOCALE_COOKIE_NAME}=`));
  return [...others, `${LOCALE_COOKIE_NAME}=${locale}`].join("; ");
}

/**
 * Next.js proxy (formerly middleware): every page gets a Content Security Policy with a fresh
 * nonce (src/shared/infrastructure/http/csp.ts); route handlers get a sandbox that loads nothing.
 * The static headers (HSTS, nosniff, referrer, permissions) stay in next.config.ts.
 * A page link with `?lang=en` or `?lang=fr` renders in that language and stores it in the
 * locale cookie; without it, the cookie alone decides, as before.
 */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const nonce = createNonce();
  const policy = policyForPath(pathname, {
    nonce,
    dev: process.env.NODE_ENV === "development",
    analytics: activeAnalytics(ANALYTICS, process.env.NODE_ENV)?.host ?? null,
  });
  const isPage = policy.includes(`'nonce-${nonce}'`);
  const linkLocale = isPage
    ? localeFromParam(request.nextUrl.searchParams.get(LOCALE_PARAM))
    : null;
  const headers = new Headers(request.headers);
  // Always overwritten: a client-sent x-nonce never reaches the render.
  headers.delete(NONCE_HEADER);
  if (isPage) {
    headers.set(NONCE_HEADER, nonce);
  }
  if (linkLocale) {
    // The render reads the locale from this header (requestLocale), so it sees the new choice.
    headers.set("cookie", withLocaleCookie(request.headers.get("cookie"), linkLocale));
  }
  // Next.js takes the nonce from this request header and adds it to its own scripts.
  headers.set("Content-Security-Policy", policy);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set("Content-Security-Policy", policy);
  if (headers.has(NONCE_HEADER)) {
    response.headers.set("Reporting-Endpoints", `csp="${CSP_REPORT_PATH}"`);
  }
  if (linkLocale) {
    response.cookies.set(LOCALE_COOKIE_NAME, linkLocale, {
      path: "/",
      maxAge: LOCALE_COOKIE_MAX_AGE,
      sameSite: "lax",
      secure:
        request.nextUrl.protocol === "https:" ||
        request.headers.get("x-forwarded-proto") === "https",
    });
  }
  return response;
}

// Next.js reads `config.matcher` statically: it stays a literal.
export const config = {
  matcher: ["/((?!_next/static|_next/image).*)"],
};
