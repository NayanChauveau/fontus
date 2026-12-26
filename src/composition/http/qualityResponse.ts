import { createHash } from "node:crypto";
import type { QualityResponseEntry } from "./createQualityResponseMemo";
import { createQualityResponseMemo } from "./createQualityResponseMemo";

/** About 150 typical networks (200 kB each); the web container has 768 MB. */
const MEMO_MAX_BYTES = 32 * 1024 * 1024;

export const qualityResponseMemo = createQualityResponseMemo({
  maxBytes: MEMO_MAX_BYTES,
});

export function qualityVersionKey(version: {
  fetchedAt: string;
  windowFrom: string;
  stale: boolean;
}): string {
  return `${version.fetchedAt}|${version.windowFrom}|${version.stale ? "stale" : "fresh"}`;
}

export function toQualityEntry(payload: unknown, version: string): QualityResponseEntry {
  const body = new TextEncoder().encode(JSON.stringify(payload));
  // Weak: the same JSON is sent gzip-compressed or not.
  const etag = `W/"${createHash("sha256").update(body).digest("base64url").slice(0, 27)}"`;
  return { version, body, etag };
}

/** 200 with the body, or 304 when the browser already holds this answer (If-None-Match). */
export function qualityResponse(
  request: Request,
  entry: Pick<QualityResponseEntry, "body"> & { etag: string | null },
  cacheControl: string,
): Response {
  const headers = new Headers({ "Cache-Control": cacheControl });
  if (entry.etag) {
    headers.set("ETag", entry.etag);
    if (matchesEtag(request.headers.get("if-none-match"), entry.etag)) {
      return new Response(null, { status: 304, headers });
    }
  }
  headers.set("Content-Type", "application/json");
  return new Response(entry.body as BodyInit, { status: 200, headers });
}

function matchesEtag(header: string | null, etag: string): boolean {
  if (!header) {
    return false;
  }
  const opaque = etag.replace(/^W\//, "");
  return header
    .split(",")
    .some((candidate) => {
      const value = candidate.trim();
      return value === "*" || value.replace(/^W\//, "") === opaque;
    });
}
