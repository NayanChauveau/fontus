import { readCappedText } from "@/shared/infrastructure/http/readCappedBody";

/** Ceiling of the small JSON bodies the site accepts (address resolution, client errors). */
export const MAX_JSON_BODY_BYTES = 16 * 1024;

export type CappedJson =
  | { ok: true; value: unknown }
  | { ok: false; reason: "too_large" | "invalid" };

export async function readCappedJson(
  request: Request,
  limit: number = MAX_JSON_BODY_BYTES,
): Promise<CappedJson> {
  const text = await readCappedText(request, limit);
  if (text === null) {
    return { ok: false, reason: "too_large" };
  }
  try {
    return { ok: true, value: JSON.parse(text) as unknown };
  } catch {
    return { ok: false, reason: "invalid" };
  }
}

/** 413, the answer to a body over the ceiling. */
export function payloadTooLarge(): Response {
  return Response.json({ error: "PAYLOAD_TOO_LARGE" }, { status: 413 });
}
