import { describe, expect, it } from "vitest";
import { ApplicationError } from "@/application/errors/ApplicationError";
import { HubeauBusyError } from "@/shared/infrastructure/http/createHubeauLimiter";
import { createNetworkPortAdapter } from "./createNetworkPortAdapter";

describe("createNetworkPortAdapter", () => {
  it("maps the module result and falls back to the requested citycode", async () => {
    const adapter = createNetworkPortAdapter({
      listNetworksForCommune: {
        async execute() {
          return {
            commune: {
              citycode: "",
              city: "Bordeaux",
              year: 2026,
              networks: [],
              hiddenNonResidentialCount: 0,
            },
            confidence: "none",
            source: "cache",
            stale: true,
          };
        },
      } as never,
    });

    const dto = await adapter.listByCitycode("33063", { refresh: true });
    expect(dto.citycode).toBe("33063");
    expect(dto.city).toBe("Bordeaux");
    expect(dto.stale).toBe(true);
    expect(dto.source).toBe("cache");
  });

  it("wraps module failures", async () => {
    const adapter = createNetworkPortAdapter({
      listNetworksForCommune: {
        async execute() {
          throw new Error("NO_DISTRIBUTION_NETWORK");
        },
      } as never,
    });

    await expect(adapter.listByCitycode("33063")).rejects.toBeInstanceOf(
      ApplicationError,
    );
  });

  it("lets an application error such as RATE_LIMITED through unchanged", async () => {
    const limited = new ApplicationError("RATE_LIMITED");
    const adapter = createNetworkPortAdapter({
      listNetworksForCommune: {
        async execute() {
          throw limited;
        },
      } as never,
    });

    await expect(adapter.listByCitycode("33063")).rejects.toBe(limited);
  });

  it("turns a Hub’Eau limiter refusal into HUBEAU_BUSY with its retry delay", async () => {
    const adapter = createNetworkPortAdapter({
      listNetworksForCommune: {
        async execute() {
          throw new Error("HUBEAU_REQUEST_FAILED", {
            cause: new HubeauBusyError("circuit_open", 42),
          });
        },
      } as never,
    });

    await expect(adapter.listByCitycode("33063")).rejects.toMatchObject({
      code: "HUBEAU_BUSY",
      retryAfterSeconds: 42,
    });
  });
});
