import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ANALYTICS } from "@/presentation/analytics/analytics";
import { config, proxy } from "./proxy";

function forwardedHeader(response: Response, name: string): string | null {
  // NextResponse.next({ request: { headers } }) passes the request headers on to the render
  // as `x-middleware-request-<name>`.
  return response.headers.get(`x-middleware-request-${name}`);
}

describe("proxy", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("sends a page a nonce policy and passes the same nonce to the render", () => {
    vi.stubEnv("NODE_ENV", "production");
    const response = proxy(
      new NextRequest("https://fontus.fr/eau-robinet/paris", {
        headers: { "x-nonce": "attacker-chosen" },
      }),
    );
    const policy = response.headers.get("content-security-policy") ?? "";
    const nonce = /'nonce-([^']+)'/.exec(policy)?.[1];
    expect(nonce).toMatch(/^[A-Za-z0-9+/]{22}==$/);
    expect(policy).toContain("'strict-dynamic'");
    expect(policy).toContain("frame-ancestors 'none'");
    expect(policy).toContain("report-uri /api/csp-report");
    expect(policy).not.toContain("unsafe-eval");
    expect(forwardedHeader(response, "x-nonce")).toBe(nonce);
    expect(forwardedHeader(response, "content-security-policy")).toBe(policy);
    expect(response.headers.get("reporting-endpoints")).toBe('csp="/api/csp-report"');
  });

  it("uses a fresh nonce on every request", () => {
    const nonces = new Set(
      Array.from({ length: 20 }, () =>
        proxy(new NextRequest("https://fontus.fr/")).headers.get("content-security-policy"),
      ),
    );
    expect(nonces.size).toBe(20);
  });

  it("allows eval in development only", () => {
    vi.stubEnv("NODE_ENV", "development");
    const policy = proxy(new NextRequest("https://fontus.fr/")).headers.get(
      "content-security-policy",
    );
    expect(policy).toContain("'unsafe-eval'");
  });

  it("allows the configured analytics on the pages of a production build only", () => {
    const policy = () =>
      proxy(new NextRequest("https://fontus.fr/eau-robinet/paris")).headers.get(
        "content-security-policy",
      ) ?? "";
    const host = ANALYTICS?.host;
    vi.stubEnv("NODE_ENV", "production");
    if (host) {
      expect(policy()).toContain(`connect-src 'self' ${host}`);
      expect(policy()).toContain(`'strict-dynamic' ${host}`);
    } else {
      expect(policy()).toContain("connect-src 'self';");
    }
    vi.stubEnv("NODE_ENV", "test");
    expect(policy()).toContain("connect-src 'self';");
  });

  it("sends the API a sandbox policy without nonce or report endpoint", () => {
    const response = proxy(new NextRequest("https://fontus.fr/api/health"));
    expect(response.headers.get("content-security-policy")).toBe(
      "default-src 'none'; frame-ancestors 'none'; sandbox",
    );
    expect(response.headers.get("reporting-endpoints")).toBeNull();
    expect(forwardedHeader(response, "x-nonce")).toBeNull();
  });

  it("runs on every path except Next's hashed static files and image optimiser", () => {
    expect(config.matcher).toEqual(["/((?!_next/static|_next/image).*)"]);
  });
  describe("?lang= link", () => {
    const setCookie = (response: Response) => response.headers.get("set-cookie") ?? "";

    it.each(["en", "fr"] as const)(
      "renders the page in %s and stores the choice in the locale cookie",
      (locale) => {
        const response = proxy(
          new NextRequest(`https://fontus.fr/?lang=${locale}&utm_source=hn`, {
            headers: { cookie: "theme=dark; eau-robinet-locale=xx" },
          }),
        );
        expect(forwardedHeader(response, "cookie")).toBe(
          `theme=dark; eau-robinet-locale=${locale}`,
        );
        expect(setCookie(response)).toMatch(
          new RegExp(`^eau-robinet-locale=${locale}; Path=/; .*Max-Age=31536000; .*SameSite=lax`, "i"),
        );
        expect(response.headers.get("content-security-policy")).toMatch(/'nonce-[^']+'/);
      },
    );

    it("adds the cookie when the request has none", () => {
      const response = proxy(new NextRequest("https://fontus.fr/eau-robinet/rennes?lang=en"));
      expect(forwardedHeader(response, "cookie")).toBe("eau-robinet-locale=en");
    });

    it("marks the cookie Secure on HTTPS, also behind the reverse proxy", () => {
      expect(setCookie(proxy(new NextRequest("https://fontus.fr/?lang=en")))).toMatch(/; Secure/i);
      expect(
        setCookie(
          proxy(
            new NextRequest("http://fontus.fr/?lang=en", {
              headers: { "x-forwarded-proto": "https" },
            }),
          ),
        ),
      ).toMatch(/; Secure/i);
      expect(setCookie(proxy(new NextRequest("http://localhost:3000/?lang=en")))).not.toMatch(
        /Secure/i,
      );
    });

    it.each(["", "?lang=de", "?lang=EN", "?lang="])(
      "leaves the language alone for %j",
      (search) => {
        const response = proxy(
          new NextRequest(`https://fontus.fr/${search}`, {
            headers: { cookie: "eau-robinet-locale=en" },
          }),
        );
        expect(response.headers.get("set-cookie")).toBeNull();
        expect(forwardedHeader(response, "cookie")).toBe("eau-robinet-locale=en");
      },
    );

    it("does not set the language from an API call", () => {
      const response = proxy(new NextRequest("https://fontus.fr/api/health?lang=en"));
      expect(response.headers.get("set-cookie")).toBeNull();
    });
  });
});
