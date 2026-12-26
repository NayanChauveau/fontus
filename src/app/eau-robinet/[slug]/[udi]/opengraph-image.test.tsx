import { renderToStaticMarkup } from "react-dom/server";
import type { ReactElement } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/og", () => ({
  ImageResponse: class ImageResponse {
    constructor(
      readonly element: ReactElement,
      readonly init: unknown,
    ) {}
  },
}));

describe("network opengraph-image", () => {
  it("draws the city card with the network code", async () => {
    const image = await import("./opengraph-image");
    expect(image.size).toEqual({ width: 1200, height: 630 });
    expect(image.contentType).toBe("image/png");
    expect(image.alt).toMatch(/Fontus/);
    const response = (await image.default({
      params: Promise.resolve({ slug: "rennes", udi: "035004230" }),
    })) as unknown as { element: ReactElement };
    const markup = renderToStaticMarkup(response.element);
    expect(markup).toContain("Eau du robinet à Rennes");
    expect(markup).toContain("Réseau de distribution 035004230");
  });
});
