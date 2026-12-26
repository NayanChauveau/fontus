import { afterEach, describe, expect, it, vi } from "vitest";
import type { ListDistributionNetworksResultDto } from "@/application/dtos/DistributionNetworkDto";
import type { NetworkLookupOptions } from "@/application/ports/NetworkPort";

const execute = vi.fn();

vi.mock("@/composition/bootstrap", () => ({
  ensureApplication: () => ({ listDistributionNetworksUseCase: { execute } }),
}));

const paris: ListDistributionNetworksResultDto = {
  citycode: "75056",
  city: "PARIS",
  year: 2026,
  confidence: "ambiguous",
  networks: [{ code: "075000221", name: "CENTRE", neighborhoods: ["du 1° au 13°"] }],
  hiddenNonResidentialCount: 0,
  selectedNetworkCode: null,
  source: "cache",
  stale: false,
};

describe("readCachedNetworks", () => {
  afterEach(() => {
    execute.mockReset();
    vi.useRealTimers();
  });

  it("returns the cached networks of the commune", async () => {
    execute.mockResolvedValueOnce(paris);
    const { readCachedNetworks } = await import("./readCachedNetworks");
    await expect(readCachedNetworks("75056")).resolves.toEqual(paris);
    expect(execute).toHaveBeenCalledWith("75056", expect.any(Object));
  });

  it("never goes to Hub’Eau: a cache miss gives nothing to render", async () => {
    execute.mockImplementationOnce(async (_citycode: string, options: NetworkLookupOptions) => {
      await options.beforeRemoteFetch?.();
      return { ...paris, source: "remote" };
    });
    const { readCachedNetworks } = await import("./readCachedNetworks");
    await expect(readCachedNetworks("75056")).resolves.toBeNull();
  });

  it("gives nothing when the database or the application is unavailable", async () => {
    execute.mockRejectedValueOnce(new Error("DATABASE_URL is not set"));
    const { readCachedNetworks } = await import("./readCachedNetworks");
    await expect(readCachedNetworks("75056")).resolves.toBeNull();
  });

  it("gives up after its time budget so a slow database never delays the page", async () => {
    vi.useFakeTimers();
    execute.mockReturnValueOnce(new Promise(() => undefined));
    const { readCachedNetworks } = await import("./readCachedNetworks");
    const pending = readCachedNetworks("75056", { timeoutMs: 300 });
    await vi.advanceTimersByTimeAsync(300);
    await expect(pending).resolves.toBeNull();
  });
});
