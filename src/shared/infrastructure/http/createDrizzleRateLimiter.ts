import { lt, sql } from "drizzle-orm";
import { getDb, type AppDatabase } from "@/shared/infrastructure/db/client";
import { rateBuckets } from "@/shared/infrastructure/db/schema";

type ConsumeInput = { key: string; limit: number; windowMs: number };

type RateLimiterOptions = {
  /** Draw in [0, 1): expired buckets are deleted when it falls under PURGE_PROBABILITY. */
  random?: () => number;
  /** Keys the in-memory fallback holds at most (one per address and route). */
  memoryMaxKeys?: number;
};

// About one call in 100 deletes the expired buckets: rate_buckets keeps one row per address and
// route seen within the last window instead of one per address ever seen.
const PURGE_PROBABILITY = 0.01;
const MEMORY_MAX_KEYS = 10_000;

export function createDrizzleRateLimiter(
  db: AppDatabase = getDb(),
  now: () => Date = () => new Date(),
  { random = Math.random, memoryMaxKeys = MEMORY_MAX_KEYS }: RateLimiterOptions = {},
) {
  const memory = createMemoryRateLimiter(memoryMaxKeys);
  return {
    async consume(input: ConsumeInput) {
      const current = now();
      try {
        const allowed = await incrementBucket(db, current, input);
        if (random() < PURGE_PROBABILITY) {
          void purgeExpired(db, current);
        }
        return allowed;
      } catch {
        // Missing table or Postgres blip: the limits still hold, counted in this process only,
        // rather than letting everything through while the database is down.
        return memory.consume(current.getTime(), input);
      }
    },
  };
}

async function incrementBucket(
  db: AppDatabase,
  current: Date,
  input: ConsumeInput,
): Promise<boolean> {
  const resetAt = new Date(current.getTime() + input.windowMs);
  const [row] = await db
    .insert(rateBuckets)
    .values({
      key: input.key,
      count: 1,
      resetAt,
    })
    .onConflictDoUpdate({
      target: rateBuckets.key,
      set: {
        count: sql`case when ${rateBuckets.resetAt} <= ${current} then 1 else ${rateBuckets.count} + 1 end`,
        resetAt: sql`case when ${rateBuckets.resetAt} <= ${current} then ${resetAt} else ${rateBuckets.resetAt} end`,
      },
    })
    .returning({ count: rateBuckets.count });

  return (row?.count ?? 1) <= input.limit;
}

async function purgeExpired(db: AppDatabase, current: Date): Promise<void> {
  try {
    await db.delete(rateBuckets).where(lt(rateBuckets.resetAt, current));
  } catch {
    // The next draw tries again; a purge never fails a request.
  }
}

function createMemoryRateLimiter(maxKeys: number) {
  const buckets = new Map<string, { count: number; resetAt: number }>();

  function makeRoom(at: number) {
    for (const [key, bucket] of buckets) {
      if (bucket.resetAt <= at) {
        buckets.delete(key);
      }
    }
    // Still full: drop the oldest keys (a Map iterates in insertion order).
    for (const key of buckets.keys()) {
      if (buckets.size < maxKeys) {
        break;
      }
      buckets.delete(key);
    }
  }

  return {
    consume(at: number, input: ConsumeInput): boolean {
      const bucket = buckets.get(input.key);
      if (bucket && bucket.resetAt > at) {
        bucket.count += 1;
        return bucket.count <= input.limit;
      }
      buckets.delete(input.key);
      if (buckets.size >= maxKeys) {
        makeRoom(at);
      }
      buckets.set(input.key, { count: 1, resetAt: at + input.windowMs });
      return 1 <= input.limit;
    },
  };
}
