import { ApplicationError } from "@/application/errors/ApplicationError";
import { ensureApplication } from "@/composition/bootstrap";

const WINDOWS = {
  // Counted only when the request really goes to Hub’Eau (cache miss, refresh):
  // see beforeRemoteFetch in the analyses and network use cases.
  quality: { limit: 20, windowMs: 60_000 },
  suggest: { limit: 60, windowMs: 60_000 },
  networks: { limit: 30, windowMs: 60_000 },
  resolve: { limit: 30, windowMs: 60_000 },
  errors: { limit: 10, windowMs: 60_000 },
} as const;

export async function enforceRateLimit(
  request: Request,
  bucket: keyof typeof WINDOWS,
) {
  const allowed = await ensureApplication().consumeRateLimit({
    key: `${bucket}:${rateLimitSubject(clientIpFrom(request))}`,
    ...WINDOWS[bucket],
  });
  if (!allowed) {
    throw new ApplicationError("RATE_LIMITED");
  }
}

/**
 * The client address as Traefik saw it. In production every request reaches
 * the app through Traefik (infra-traefik/docker-compose.yml), whose entrypoints
 * set no `forwardedHeaders.trustedIPs` nor `insecure`: Traefik then drops any
 * `X-Real-Ip` a client sends and writes the TCP peer address there. That header
 * is the one to trust. Without it, the last `X-Forwarded-For` entry is the hop
 * the nearest proxy appended; earlier entries are whatever the client wrote.
 */
export function clientIpFrom(request: Request): string {
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) {
    return realIp;
  }
  const forwarded = request.headers.get("x-forwarded-for")?.split(",");
  return forwarded?.at(-1)?.trim() || "unknown";
}

/**
 * Who a rate limit counts. An IPv4 address as is. An IPv6 address by its /64: an access provider
 * hands each subscriber a whole /64 (often a /56), so counting single addresses would let one
 * visitor draw a fresh address per request. IPv4-mapped IPv6 (::ffff:a.b.c.d) is the IPv4 address.
 */
export function rateLimitSubject(ip: string): string {
  const address = ip.split("%")[0].toLowerCase();
  if (!address.includes(":")) {
    return address;
  }
  const mapped = address.match(/^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/);
  if (mapped) {
    return mapped[1];
  }
  const halves = address.split("::");
  if (halves.length > 2) {
    return address;
  }
  const head = halves[0] ? halves[0].split(":") : [];
  const tail = halves.length === 2 && halves[1] ? halves[1].split(":") : [];
  const missing = 8 - head.length - tail.length;
  if ((halves.length === 2 && missing < 1) || (halves.length === 1 && missing !== 0)) {
    return address;
  }
  const groups = [...head, ...Array<string>(missing).fill("0"), ...tail];
  if (!groups.every((group) => /^[0-9a-f]{1,4}$/.test(group))) {
    return address;
  }
  return `${groups
    .slice(0, 4)
    .map((group) => group.replace(/^0+(?=.)/, ""))
    .join(":")}::/64`;
}
