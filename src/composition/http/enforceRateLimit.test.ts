import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApplicationError } from "@/application/errors/ApplicationError";

const consumeRateLimit = vi.fn();

vi.mock("@/composition/bootstrap", () => ({
  ensureApplication: () => ({ consumeRateLimit }),
}));

function request(headers: Record<string, string> = {}) {
  return new Request("http://localhost/api", { headers });
}

describe("enforceRateLimit", () => {
  beforeEach(() => {
    consumeRateLimit.mockReset();
  });

  it("keys the bucket on the address Traefik set and throws when exhausted", async () => {
    const { enforceRateLimit } = await import("./enforceRateLimit");
    consumeRateLimit.mockResolvedValueOnce(true);
    await enforceRateLimit(
      request({
        "x-forwarded-for": "1.2.3.4, 203.0.113.7",
        "x-real-ip": "203.0.113.7",
      }),
      "quality",
    );
    expect(consumeRateLimit).toHaveBeenCalledWith({
      key: "quality:203.0.113.7",
      limit: 20,
      windowMs: 60_000,
    });

    consumeRateLimit.mockResolvedValueOnce(false);
    await expect(enforceRateLimit(request(), "errors")).rejects.toBeInstanceOf(
      ApplicationError,
    );
    consumeRateLimit.mockResolvedValueOnce(true);
    await enforceRateLimit(request(), "networks");
    expect(consumeRateLimit).toHaveBeenLastCalledWith({
      key: "networks:unknown",
      limit: 30,
      windowMs: 60_000,
    });
  });

  it("does not let a forged X-Forwarded-For change the key", async () => {
    const { enforceRateLimit } = await import("./enforceRateLimit");
    consumeRateLimit.mockResolvedValue(true);
    for (const forged of ["1.1.1.1", "2.2.2.2, 3.3.3.3", "unknown"]) {
      await enforceRateLimit(
        request({
          "x-forwarded-for": `${forged}, 203.0.113.7`,
          "x-real-ip": "203.0.113.7",
        }),
        "quality",
      );
    }
    expect(
      new Set(consumeRateLimit.mock.calls.map(([input]) => input.key)),
    ).toEqual(new Set(["quality:203.0.113.7"]));
  });
});

describe("clientIpFrom", () => {
  it("prefers X-Real-Ip, which Traefik overwrites with the TCP peer", async () => {
    const { clientIpFrom } = await import("./enforceRateLimit");
    expect(
      clientIpFrom(
        request({
          "x-forwarded-for": "6.6.6.6",
          "x-real-ip": " 203.0.113.7 ",
        }),
      ),
    ).toBe("203.0.113.7");
  });

  it("falls back to the last X-Forwarded-For hop, never the first", async () => {
    const { clientIpFrom } = await import("./enforceRateLimit");
    expect(
      clientIpFrom(request({ "x-forwarded-for": "6.6.6.6, 203.0.113.7 " })),
    ).toBe("203.0.113.7");
    expect(clientIpFrom(request({ "x-forwarded-for": "203.0.113.7" }))).toBe(
      "203.0.113.7",
    );
    expect(clientIpFrom(request({ "x-real-ip": " " }))).toBe("unknown");
    expect(clientIpFrom(request({ "x-forwarded-for": "6.6.6.6, " }))).toBe(
      "unknown",
    );
    expect(clientIpFrom(request())).toBe("unknown");
  });
});

describe("rateLimitSubject", () => {
  it("keys an IPv6 address on its /64, which one subscriber usually holds whole", async () => {
    const { rateLimitSubject } = await import("./enforceRateLimit");
    expect(rateLimitSubject("2001:db8:1:2:3:4:5:6")).toBe("2001:db8:1:2::/64");
    expect(rateLimitSubject("2001:DB8:1:2::9")).toBe("2001:db8:1:2::/64");
    expect(rateLimitSubject("2001:db8::1")).toBe("2001:db8:0:0::/64");
    expect(rateLimitSubject("fe80::1%eth0")).toBe("fe80:0:0:0::/64");
    expect(rateLimitSubject("::1")).toBe("0:0:0:0::/64");
  });

  it("keeps IPv4 as is, IPv4-mapped IPv6 included", async () => {
    const { rateLimitSubject } = await import("./enforceRateLimit");
    expect(rateLimitSubject("203.0.113.7")).toBe("203.0.113.7");
    expect(rateLimitSubject("::ffff:203.0.113.7")).toBe("203.0.113.7");
    expect(rateLimitSubject("unknown")).toBe("unknown");
  });

  it("gives one bucket to every address of a /64", async () => {
    const { enforceRateLimit } = await import("./enforceRateLimit");
    consumeRateLimit.mockReset();
    consumeRateLimit.mockResolvedValue(true);
    for (const ip of ["2001:db8:1:2::1", "2001:db8:1:2:ffff::2"]) {
      await enforceRateLimit(request({ "x-real-ip": ip }), "suggest");
    }
    expect(
      new Set(consumeRateLimit.mock.calls.map(([input]) => input.key)),
    ).toEqual(new Set(["suggest:2001:db8:1:2::/64"]));
  });
});
