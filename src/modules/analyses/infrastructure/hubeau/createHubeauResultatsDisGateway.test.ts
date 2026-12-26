import { describe, expect, it } from "vitest";
import { HubeauBusyError } from "@/shared/infrastructure/http/createHubeauLimiter";
import { createHubeauResultatsDisGateway } from "./createHubeauResultatsDisGateway";

describe("createHubeauResultatsDisGateway", () => {
  it("always filters by code_reseau and never by code_commune", async () => {
    const urls: string[] = [];
    const gateway = createHubeauResultatsDisGateway(async (url) => {
      urls.push(url.toString());
      return new Response(
        JSON.stringify({ count: 1, next: null, data: [] }),
        { status: 200 },
      );
    });

    await gateway.count("033001214", "2025-09-02");
    await gateway.listPage("033001214", "2025-09-02");

    expect(urls).toHaveLength(2);
    for (const url of urls) {
      expect(url).toContain("code_reseau=033001214");
      expect(url).not.toContain("code_commune");
    }
    expect(urls[0]).toContain("size=1");
    expect(urls[1]).toContain("size=1000");
  });

  it("follows an explicit page URL and accepts HTTP 206", async () => {
    const gateway = createHubeauResultatsDisGateway(async (url) => {
      expect(url.toString()).toBe(
        "https://hubeau.eaufrance.fr/api/v1/qualite_eau_potable/resultats_dis?page=2",
      );
      return new Response(JSON.stringify({ count: 0, next: null, data: [] }), {
        status: 206,
      });
    });
    const page = await gateway.listPage(
      "033001214",
      "2025-09-02",
      "https://hubeau.eaufrance.fr/api/v1/qualite_eau_potable/resultats_dis?page=2",
    );
    expect(page.count).toBe(0);
  });

  it("follows the http:// next link Hub’Eau returns over https://", async () => {
    // Shape of a real Hub’Eau response, 26/12/2026: every pagination link is
    // http:// although the API is served over https://.
    const firstPage = {
      count: 5295,
      first:
        "http://hubeau.eaufrance.fr/api/v1/qualite_eau_potable/resultats_dis?code_reseau=035004230&date_min_prelevement=2026-06-26&page=1&size=1000",
      last: "http://hubeau.eaufrance.fr/api/v1/qualite_eau_potable/resultats_dis?code_reseau=035004230&date_min_prelevement=2026-06-26&page=6&size=1000",
      prev: null,
      next: "http://hubeau.eaufrance.fr/api/v1/qualite_eau_potable/resultats_dis?code_reseau=035004230&date_min_prelevement=2026-06-26&page=2&size=1000",
      api_version: "1.1.0",
      data: [],
    };
    const urls: string[] = [];
    const gateway = createHubeauResultatsDisGateway(async (url) => {
      urls.push(url.toString());
      return new Response(
        JSON.stringify(urls.length === 1 ? firstPage : { ...firstPage, next: null }),
        { status: 206 },
      );
    });

    const page1 = await gateway.listPage("035004230", "2026-06-26");
    const page2 = await gateway.listPage(
      "035004230",
      "2026-06-26",
      page1.next ?? undefined,
    );

    expect(page2.next).toBeNull();
    expect(urls[1]).toBe(
      "https://hubeau.eaufrance.fr/api/v1/qualite_eau_potable/resultats_dis?code_reseau=035004230&date_min_prelevement=2026-06-26&page=2&size=1000",
    );
  });

  it("rejects a next URL outside the official host", async () => {
    const gateway = createHubeauResultatsDisGateway(async () => {
      throw new Error("should not fetch");
    });
    await expect(
      gateway.listPage("033001214", "2025-09-02", "https://evil.test/page/2"),
    ).rejects.toThrow("HUBEAU_UNTRUSTED_NEXT");
  });

  it("throws when Hub’Eau fails", async () => {
    const down = createHubeauResultatsDisGateway(async () => {
      throw new Error("offline");
    });
    await expect(down.count("033001214", "2025-09-02")).rejects.toThrow(
      "HUBEAU_REQUEST_FAILED",
    );

    const http = createHubeauResultatsDisGateway(
      async () => new Response("nope", { status: 500 }),
    );
    await expect(http.listPage("033001214", "2025-09-02")).rejects.toThrow(
      "HUBEAU_HTTP_500",
    );
  });

  it("passes a request the Hub’Eau limiter refused through as is", async () => {
    const busy = new HubeauBusyError("queue_full", 10);
    const gateway = createHubeauResultatsDisGateway(async () => {
      throw busy;
    });

    await expect(gateway.count("033001214", "2025-09-02")).rejects.toBe(busy);
  });
});
