export type HubeauHttpGet = (url: URL, init: RequestInit) => Promise<Response>;

export type HubeauLimits = {
  /** Requests in flight to Hub’Eau at once, for the whole process. */
  maxConcurrent: number;
  /** Requests waiting for a slot; one more fails at once. */
  maxQueue: number;
  /** Longest wait for a slot before the request fails. */
  maxQueueWaitMs: number;
  /** Requests admitted over any sliding minute. */
  perMinute: number;
  /** Consecutive failures (network error, timeout, 429, 5xx) that open the circuit. */
  failureThreshold: number;
  /** How long an open circuit fails every request at once. */
  openMs: number;
  /** Timeout of one request, counted from its start, not from its time in the queue. */
  timeoutMs: number;
};

type BusyReason = "queue_full" | "queue_timeout" | "budget_exhausted" | "circuit_open";

/** Hub’Eau was not called: the process is at its limit or Hub’Eau is failing. Try again later. */
export class HubeauBusyError extends Error {
  constructor(
    readonly reason: BusyReason,
    readonly retryAfterSeconds: number,
  ) {
    super("HUBEAU_BUSY");
    this.name = "HubeauBusyError";
  }
}

export function findHubeauBusy(error: unknown): HubeauBusyError | null {
  let current: unknown = error;
  for (let depth = 0; depth < 5 && current instanceof Error; depth += 1) {
    if (current instanceof HubeauBusyError) {
      return current;
    }
    current = current.cause;
  }
  return null;
}

const MINUTE_MS = 60_000;
const QUEUE_RETRY_AFTER_S = 10;

type Waiter = { start: () => void; timer: ReturnType<typeof setTimeout> };

/**
 * Wraps the Hub’Eau HTTP client with process-wide limits: a few requests in flight, a short
 * bounded queue, a budget per minute and a circuit breaker. Past any of them the request is not
 * sent and fails at once with a HubeauBusyError, so a burst of visitors on uncached networks
 * cannot get the server's IP throttled by Hub’Eau nor pile up crawls in memory.
 */
export function createHubeauLimiter(
  httpGet: HubeauHttpGet,
  limits: HubeauLimits,
): HubeauHttpGet {
  let active = 0;
  const queue: Waiter[] = [];
  const admittedAt: number[] = [];
  let consecutiveFailures = 0;
  let openUntil = 0;
  let probing = false;

  const circuitRefusal = (now: number): HubeauBusyError | null => {
    if (consecutiveFailures < limits.failureThreshold) {
      return null;
    }
    if (now < openUntil) {
      return new HubeauBusyError("circuit_open", Math.ceil((openUntil - now) / 1000));
    }
    if (probing) {
      return new HubeauBusyError("circuit_open", Math.ceil(limits.openMs / 1000));
    }
    return null;
  };

  const budgetRefusal = (now: number): HubeauBusyError | null => {
    while (admittedAt.length > 0 && admittedAt[0]! <= now - MINUTE_MS) {
      admittedAt.shift();
    }
    if (admittedAt.length < limits.perMinute) {
      return null;
    }
    return new HubeauBusyError(
      "budget_exhausted",
      Math.max(1, Math.ceil((admittedAt[0]! + MINUTE_MS - now) / 1000)),
    );
  };

  const settle = (failed: boolean, isProbe: boolean) => {
    if (isProbe) {
      probing = false;
    }
    if (!failed) {
      consecutiveFailures = 0;
      return;
    }
    consecutiveFailures += 1;
    if (consecutiveFailures >= limits.failureThreshold) {
      openUntil = Date.now() + limits.openMs;
    }
  };

  // A finished request hands its slot straight to the oldest waiter, if any.
  const release = () => {
    const next = queue.shift();
    if (!next) {
      active -= 1;
      return;
    }
    clearTimeout(next.timer);
    next.start();
  };

  const send = async (url: URL, init: RequestInit): Promise<Response> => {
    const refused = circuitRefusal(Date.now());
    if (refused) {
      release();
      throw refused;
    }
    const isProbe = consecutiveFailures >= limits.failureThreshold;
    if (isProbe) {
      probing = true;
    }
    const timeout = AbortSignal.timeout(limits.timeoutMs);
    const signal = init.signal ? AbortSignal.any([init.signal, timeout]) : timeout;
    try {
      const response = await httpGet(url, { ...init, signal });
      settle(response.status === 429 || response.status >= 500, isProbe);
      return response;
    } catch (error) {
      settle(true, isProbe);
      throw error;
    } finally {
      release();
    }
  };

  return (url, init) => {
    const now = Date.now();
    const refused = circuitRefusal(now) ?? budgetRefusal(now);
    if (refused) {
      return Promise.reject(refused);
    }
    if (active < limits.maxConcurrent) {
      admittedAt.push(now);
      active += 1;
      return send(url, init);
    }
    if (queue.length >= limits.maxQueue) {
      return Promise.reject(new HubeauBusyError("queue_full", QUEUE_RETRY_AFTER_S));
    }
    admittedAt.push(now);
    return new Promise<Response>((resolve, reject) => {
      const waiter: Waiter = {
        start: () => {
          send(url, init).then(resolve, reject);
        },
        timer: setTimeout(() => {
          queue.splice(queue.indexOf(waiter), 1);
          reject(new HubeauBusyError("queue_timeout", QUEUE_RETRY_AFTER_S));
        }, limits.maxQueueWaitMs),
      };
      queue.push(waiter);
    });
  };
}
