export type QualityResponseEntry = {
  /** The cache version the body was built from (see qualityVersionKey). */
  version: string;
  body: Uint8Array;
  etag: string;
};

/**
 * The analyses answers already built, one per network, for as long as that network's Postgres
 * cache is unchanged: rebuilding one (reading the snapshot, resolving, comparing, histories,
 * JSON) costs far more than the one-row version lookup that guards it. Bounded in bytes; the
 * least recently used answers go first.
 */
export function createQualityResponseMemo(options: { maxBytes: number }) {
  const entries = new Map<string, QualityResponseEntry>();
  let total = 0;

  function remove(networkCode: string) {
    const existing = entries.get(networkCode);
    if (existing) {
      total -= existing.body.byteLength;
      entries.delete(networkCode);
    }
  }

  return {
    get(networkCode: string, version: string): QualityResponseEntry | null {
      const entry = entries.get(networkCode);
      if (!entry || entry.version !== version) {
        return null;
      }
      // Most recently used last.
      entries.delete(networkCode);
      entries.set(networkCode, entry);
      return entry;
    },

    set(networkCode: string, entry: QualityResponseEntry): void {
      remove(networkCode);
      if (entry.body.byteLength > options.maxBytes) {
        return;
      }
      entries.set(networkCode, entry);
      total += entry.body.byteLength;
      for (const oldest of entries.keys()) {
        if (total <= options.maxBytes) {
          break;
        }
        remove(oldest);
      }
    },

    bytes(): number {
      return total;
    },
  };
}
