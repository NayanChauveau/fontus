import { renderToStaticMarkup } from "react-dom/server";
import type { ReactElement } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/og", () => ({
  ImageResponse: class ImageResponse {
    constructor(
      readonly element: ReactElement,
      readonly init: unknown,
    ) {}
    async arrayBuffer() {
      return new TextEncoder().encode(renderToStaticMarkup(this.element)).buffer;
    }
  },
}));

describe("city opengraph-image", () => {
  it("draws a 1200x630 card titled with the city", async () => {
    const image = await import("./opengraph-image");
    expect(image.size).toEqual({ width: 1200, height: 630 });
    expect(image.contentType).toBe("image/png");
    expect(image.alt).toMatch(/Fontus/);
    const response = (await image.default({
      params: Promise.resolve({ slug: "rennes" }),
    })) as Response;
    expect(response.headers.get("content-type")).toBe("image/png");
    const markup = await response.text();
    expect(markup).toContain("Eau du robinet à Rennes");
    expect(markup).toContain("Fontus");
  });

  it("answers 404 for an unknown city", async () => {
    const image = await import("./opengraph-image");
    const response = (await image.default({
      params: Promise.resolve({ slug: "atlantide" }),
    })) as Response;
    expect(response.status).toBe(404);
  });
});
