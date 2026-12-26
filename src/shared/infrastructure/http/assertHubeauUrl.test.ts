import { describe, expect, it } from "vitest";
import { parseHubeauUrl } from "./assertHubeauUrl";

describe("parseHubeauUrl", () => {
  it("accepts the official host and rejects anything else", () => {
    expect(
      parseHubeauUrl(
        "https://hubeau.eaufrance.fr/api/v1/qualite_eau_potable/resultats_dis?page=2",
      ).hostname,
    ).toBe("hubeau.eaufrance.fr");
    expect(() => parseHubeauUrl("https://hubeau.example/page/2")).toThrow(
      "HUBEAU_UNTRUSTED_NEXT",
    );
  });

  it("upgrades the http:// links Hub’Eau now returns to https://", () => {
    const url = parseHubeauUrl(
      "http://hubeau.eaufrance.fr/api/v1/qualite_eau_potable/resultats_dis?code_reseau=035004230&date_min_prelevement=2026-06-26&page=2&size=1000",
    );
    expect(url.toString()).toBe(
      "https://hubeau.eaufrance.fr/api/v1/qualite_eau_potable/resultats_dis?code_reseau=035004230&date_min_prelevement=2026-06-26&page=2&size=1000",
    );
  });

  it.each([
    "http://evil.test/api/v1/qualite_eau_potable/resultats_dis?page=2",
    "http://hubeau.eaufrance.fr.evil.test/x",
    "http://hubeau.eaufrance.fr@evil.test/x",
    "https://user:pass@hubeau.eaufrance.fr/x",
    "http://hubeau.eaufrance.fr:8080/x",
    "https://hubeau.eaufrance.fr:8443/x",
    "ftp://hubeau.eaufrance.fr/x",
    "file:///etc/passwd",
    "not a url",
  ])("rejects %s", (raw) => {
    expect(() => parseHubeauUrl(raw)).toThrow("HUBEAU_UNTRUSTED_NEXT");
  });
});
