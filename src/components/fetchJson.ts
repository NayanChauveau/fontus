/** A failed API call. `code` is the server's error code, such as HUBEAU_BUSY, when it sent one. */
class FetchJsonError extends Error {
  constructor(readonly code: string) {
    super("UNAVAILABLE");
    this.name = "FetchJsonError";
  }
}

export async function fetchJson<T>(
  input: string,
  signal: AbortSignal | undefined,
): Promise<T> {
  const response = await fetch(input, { signal });
  const payload = (await response.json()) as T | { error: string };
  if (payload && typeof payload === "object" && "error" in payload) {
    throw new FetchJsonError(String(payload.error));
  }
  if (!response.ok) {
    throw new FetchJsonError("UNAVAILABLE");
  }
  return payload as T;
}

/** The server did not call Hub’Eau (too busy, or Hub’Eau failing): retry in a little while. */
export function isHubeauBusy(error: unknown): boolean {
  return error instanceof FetchJsonError && error.code === "HUBEAU_BUSY";
}
