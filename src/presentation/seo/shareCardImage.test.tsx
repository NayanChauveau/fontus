import { renderToStaticMarkup } from "react-dom/server";
import type { ReactElement } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const rendered = vi.hoisted(() => ({ count: 0 }));

vi.mock("next/og", () => ({
  ImageResponse: class ImageResponse {
    constructor(
      readonly element: ReactElement,
      readonly init: unknown,
    ) {
      rendered.count += 1;
    }
    async arrayBuffer() {
      return new TextEncoder().encode(renderToStaticMarkup(this.element)).buffer;
    }
  },
}));

async function load(maxEntries?: number) {
  vi.resetModules();
  const { createShareCardImages } = await import("./shareCardImage");
  return createShareCardImages(maxEntries);
}

describe("share card images", () => {
  beforeEach(() => {
    rendered.count = 0;
  });

  it("draws a known city's card as a long-cached PNG", async () => {
    const images = await load();
    const response = await images.render("rennes");
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("image/png");
    expect(response.headers.get("cache-control")).toBe(
      "public, max-age=604800, stale-while-revalidate=86400",
    );
    expect(await response.text()).toContain("Eau du robinet à Rennes");
  });

  it("draws the network code on a network card", async () => {
    const images = await load();
    const response = await images.render("rennes", "035004230");
    expect(await response.text()).toContain("Réseau de distribution 035004230");
  });

  it("answers 404 without drawing for an unknown city or a malformed network code", async () => {
    const images = await load();
    for (const response of [
      await images.render("atlantide"),
      await images.render("atlantide", "035004230"),
      await images.render("rennes", "abc"),
      await images.render("rennes", "0350042301"),
    ]) {
      expect(response.status).toBe(404);
    }
    expect(rendered.count).toBe(0);
  });

  it("draws each card once, concurrent requests included", async () => {
    const images = await load();
    const first = await Promise.all([images.render("rennes"), images.render("RENNES")]);
    const again = await images.render("rennes");
    expect(rendered.count).toBe(1);
    const bodies = await Promise.all([...first, again].map((response) => response.text()));
    expect(new Set(bodies).size).toBe(1);
  });

  it("keeps only the most recently used cards", async () => {
    const images = await load(2);
    await images.render("rennes");
    await images.render("lyon");
    await images.render("rennes");
    await images.render("nantes");
    expect(rendered.count).toBe(3);
    await images.render("rennes");
    expect(rendered.count).toBe(3);
    await images.render("lyon");
    expect(rendered.count).toBe(4);
  });
});
