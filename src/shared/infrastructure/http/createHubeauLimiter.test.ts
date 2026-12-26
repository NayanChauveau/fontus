import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createHubeauLimiter,
  findHubeauBusy,
  HubeauBusyError,
  type HubeauLimits,
} from "./createHubeauLimiter";

const URL_A = new URL("https://hubeau.eaufrance.fr/api/v1/qualite_eau_potable/communes_udi");

const LIMITS: HubeauLimits = {
  maxConcurrent: 2,
  maxQueue: 2,
  maxQueueWaitMs: 10_000,
  perMinute: 100,
  failureThreshold: 3,
  openMs: 60_000,
  timeoutMs: 8_000,
};

function deferredHttp() {
  const pending: Array<{ resolve: (response: Response) => void; reject: (error: unknown) => void }> =
    [];
  const httpGet = vi.fn<(url: URL, init: RequestInit) => Promise<Response>>(
    () =>
      new Promise<Response>((resolve, reject) => {
        pending.push({ resolve, reject });
      }),
  );
  return { httpGet, pending };
}

async function flush() {
  for (let i = 0; i < 5; i += 1) {
    await Promise.resolve();
  }
}

afterEach(() => {
  vi.useRealTimers();
});

describe("createHubeauLimiter", () => {
  it("runs at most maxConcurrent requests at once and queues the rest", async () => {
    const { httpGet, pending } = deferredHttp();
    const limited = createHubeauLimiter(httpGet, LIMITS);

    const calls = [1, 2, 3].map(() => limited(URL_A, {}));
    await flush();
    expect(httpGet).toHaveBeenCalledTimes(2);

    pending[0]!.resolve(new Response("{}"));
    await flush();
    expect(httpGet).toHaveBeenCalledTimes(3);

    pending[1]!.resolve(new Response("{}"));
    pending[2]!.resolve(new Response("{}"));
    await expect(Promise.all(calls)).resolves.toHaveLength(3);
  });

  it("fails fast with a typed busy error once the queue is full", async () => {
    const { httpGet } = deferredHttp();
    const limited = createHubeauLimiter(httpGet, LIMITS);

    for (let i = 0; i < 4; i += 1) {
      void limited(URL_A, {});
    }
    const rejected = limited(URL_A, {});

    await expect(rejected).rejects.toBeInstanceOf(HubeauBusyError);
    await expect(rejected).rejects.toMatchObject({
      message: "HUBEAU_BUSY",
      reason: "queue_full",
      retryAfterSeconds: expect.any(Number),
    });
    expect(httpGet).toHaveBeenCalledTimes(2);
  });

  it("drops a request that waited in the queue too long", async () => {
    vi.useFakeTimers();
    const { httpGet } = deferredHttp();
    const limited = createHubeauLimiter(httpGet, LIMITS);

    void limited(URL_A, {});
    void limited(URL_A, {});
    const queued = limited(URL_A, {});
    const assertion = expect(queued).rejects.toMatchObject({ reason: "queue_timeout" });

    await vi.advanceTimersByTimeAsync(LIMITS.maxQueueWaitMs + 1);
    await assertion;
    expect(httpGet).toHaveBeenCalledTimes(2);
  });

  it("refuses requests past the per-minute budget, then admits them again", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2027-01-04T10:00:00.000Z"));
    const httpGet = vi.fn(async () => new Response("{}"));
    const limited = createHubeauLimiter(httpGet, { ...LIMITS, perMinute: 3 });

    for (let i = 0; i < 3; i += 1) {
      await limited(URL_A, {});
    }
    const refused = limited(URL_A, {});
    await expect(refused).rejects.toMatchObject({
      reason: "budget_exhausted",
      retryAfterSeconds: 60,
    });
    expect(httpGet).toHaveBeenCalledTimes(3);

    await vi.advanceTimersByTimeAsync(20_000);
    await expect(limited(URL_A, {})).rejects.toMatchObject({ retryAfterSeconds: 40 });

    await vi.advanceTimersByTimeAsync(40_001);
    await expect(limited(URL_A, {})).resolves.toBeInstanceOf(Response);
  });

  it("opens the circuit after consecutive failures, then lets one probe through", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2027-01-04T10:00:00.000Z"));
    let status = 503;
    const httpGet = vi.fn(async () => new Response("{}", { status }));
    const limited = createHubeauLimiter(httpGet, LIMITS);

    for (let i = 0; i < LIMITS.failureThreshold; i += 1) {
      expect((await limited(URL_A, {})).status).toBe(503);
    }
    await expect(limited(URL_A, {})).rejects.toMatchObject({
      reason: "circuit_open",
      retryAfterSeconds: 60,
    });
    expect(httpGet).toHaveBeenCalledTimes(LIMITS.failureThreshold);

    await vi.advanceTimersByTimeAsync(LIMITS.openMs);
    status = 200;
    const probe = limited(URL_A, {});
    // While the probe runs, the others still fail fast.
    await expect(limited(URL_A, {})).rejects.toMatchObject({ reason: "circuit_open" });
    expect((await probe).status).toBe(200);

    await expect(limited(URL_A, {})).resolves.toBeInstanceOf(Response);
    expect(httpGet).toHaveBeenCalledTimes(LIMITS.failureThreshold + 2);
  });

  it("reopens the circuit when the probe fails", async () => {
    vi.useFakeTimers();
    const httpGet = vi.fn(async () => {
      throw new Error("ECONNRESET");
    });
    const limited = createHubeauLimiter(httpGet, { ...LIMITS, failureThreshold: 1 });

    await expect(limited(URL_A, {})).rejects.toThrow("ECONNRESET");
    await expect(limited(URL_A, {})).rejects.toMatchObject({ reason: "circuit_open" });
    await vi.advanceTimersByTimeAsync(LIMITS.openMs);
    await expect(limited(URL_A, {})).rejects.toThrow("ECONNRESET");
    await expect(limited(URL_A, {})).rejects.toMatchObject({ reason: "circuit_open" });
    expect(httpGet).toHaveBeenCalledTimes(2);
  });

  it("counts a 429 as a failure but not a 404, and a success resets the count", async () => {
    const statuses = [429, 429, 404, 429, 200, 429, 429];
    const httpGet = vi.fn(async () => new Response("{}", { status: statuses.shift() }));
    const limited = createHubeauLimiter(httpGet, LIMITS);

    for (let i = 0; i < 7; i += 1) {
      await limited(URL_A, {});
    }
    // Never three failures in a row: the circuit stays closed.
    await expect(limited(URL_A, {})).resolves.toBeInstanceOf(Response);
  });

  it("fails a queued request fast when the circuit opened while it waited", async () => {
    const { httpGet, pending } = deferredHttp();
    const limited = createHubeauLimiter(httpGet, {
      ...LIMITS,
      maxConcurrent: 1,
      failureThreshold: 1,
    });

    const first = limited(URL_A, {});
    const queued = limited(URL_A, {});
    await flush();
    pending[0]!.reject(new Error("ETIMEDOUT"));

    await expect(first).rejects.toThrow("ETIMEDOUT");
    await expect(queued).rejects.toMatchObject({ reason: "circuit_open" });
    expect(httpGet).toHaveBeenCalledTimes(1);
  });

  it("aborts a request that takes longer than the timeout, counted from its start", async () => {
    const httpGet = vi.fn(
      (_url: URL, init: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init.signal?.addEventListener("abort", () => reject(init.signal?.reason));
        }),
    );
    const limited = createHubeauLimiter(httpGet, { ...LIMITS, timeoutMs: 20 });

    await expect(limited(URL_A, { headers: { Accept: "application/json" } })).rejects.toMatchObject({
      name: "TimeoutError",
    });
    expect(httpGet.mock.calls[0]![1]).toMatchObject({
      headers: { Accept: "application/json" },
    });
  });

  it("keeps the caller's own abort signal", async () => {
    const controller = new AbortController();
    const httpGet = vi.fn(
      (_url: URL, init: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init.signal?.addEventListener("abort", () => reject(new Error("aborted")));
        }),
    );
    const limited = createHubeauLimiter(httpGet, LIMITS);

    const call = limited(URL_A, { signal: controller.signal });
    await flush();
    controller.abort();
    await expect(call).rejects.toThrow("aborted");
  });
});

describe("findHubeauBusy", () => {
  it("finds a busy error through a chain of causes", () => {
    const busy = new HubeauBusyError("queue_full", 5);
    const wrapped = new Error("HUBEAU_REQUEST_FAILED", {
      cause: new Error("inner", { cause: busy }),
    });

    expect(findHubeauBusy(busy)).toBe(busy);
    expect(findHubeauBusy(wrapped)).toBe(busy);
    expect(findHubeauBusy(new Error("other"))).toBeNull();
    expect(findHubeauBusy("text")).toBeNull();
  });
});
