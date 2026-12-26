import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createReadiness } from "./readiness";

const dir = mkdtempSync(join(tmpdir(), "ready-"));
const flag = join(dir, "draining");

describe("GET /api/ready", () => {
  afterEach(() => rmSync(flag, { force: true }));

  it("answers 200 while the container takes traffic", async () => {
    const readiness = createReadiness({ flag, warmUp: async () => true });
    const response = await readiness();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "ready" });
  });

  it("answers 503 once the deploy marks the container as draining", async () => {
    writeFileSync(flag, "");
    const readiness = createReadiness({ flag, warmUp: async () => true });
    const response = await readiness();
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ status: "draining" });
  });

  it("stays 503 until the database has answered once, then never calls it again", async () => {
    const warmUp = vi
      .fn<() => Promise<boolean>>()
      .mockResolvedValueOnce(false)
      .mockRejectedValueOnce(new Error("timeout"))
      .mockResolvedValue(true);
    const readiness = createReadiness({ flag, warmUp });

    const first = await readiness();
    expect(first.status).toBe(503);
    expect(await first.json()).toEqual({ status: "starting" });
    expect((await readiness()).status).toBe(503);
    expect((await readiness()).status).toBe(200);
    expect((await readiness()).status).toBe(200);
    expect(warmUp).toHaveBeenCalledTimes(3);
  });

  it("shares one database check between concurrent probes", async () => {
    let finish: (value: boolean) => void = () => {};
    const warmUp = vi.fn(
      () => new Promise<boolean>((resolve) => (finish = resolve)),
    );
    const readiness = createReadiness({ flag, warmUp });
    const probes = [readiness(), readiness()];
    finish(true);
    const responses = await Promise.all(probes);
    expect(responses.map((response) => response.status)).toEqual([200, 200]);
    expect(warmUp).toHaveBeenCalledTimes(1);
  });
});
