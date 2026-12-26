import { existsSync } from "node:fs";

// Created in the old container by deploy/release.py just before it stops: Traefik's health
// check on /api/ready then takes it out of rotation, so no request reaches it as it closes.
const DRAIN_FLAG = "/tmp/draining";

/**
 * Readiness for Traefik (every second) and the Docker healthcheck (docker-compose.prod.yml).
 *
 * Until the database has answered once (`warmUp`), the container answers 503: the deploy only
 * swaps in a new container that reaches Postgres. After that, no database call: a slow Postgres
 * must not make Docker mark the container unhealthy and Traefik drop the whole site.
 */
export function createReadiness({
  flag = DRAIN_FLAG,
  warmUp,
}: {
  flag?: string;
  warmUp: () => Promise<boolean>;
}): () => Promise<Response> {
  let warm = false;
  let pending: Promise<boolean> | null = null;

  return async function readiness() {
    if (existsSync(flag)) {
      return Response.json({ status: "draining" }, { status: 503 });
    }
    if (!warm) {
      pending ??= warmUp()
        .catch(() => false)
        .finally(() => {
          pending = null;
        });
      warm = (await pending) || warm;
      if (!warm) {
        return Response.json({ status: "starting" }, { status: 503 });
      }
    }
    return Response.json({ status: "ready" });
  };
}
