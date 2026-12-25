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
    key: `${bucket}:${clientIpFrom(request)}`,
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
