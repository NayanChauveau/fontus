/** @vitest-environment happy-dom */

import { render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined }),
}));

function href(name: string): string | null {
  return screen.getByRole("link", { name }).getAttribute("href");
}

describe("about / press page", () => {
  it("renders the summary, the disclaimer, the press contact and the sources", async () => {
    const page = await import("./page");
    render(await page.default());
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "À propos de Fontus et contact presse",
      }),
    ).toBeTruthy();
    expect(
      screen.getByRole("heading", { level: 2, name: "Ce que Fontus ne dit pas" }),
    ).toBeTruthy();
    expect(
      screen.getByText(/Le bandeau ARS reste le verdict légal/),
    ).toBeTruthy();
    expect(
      screen.getByText(/n’est pas un service de l’ARS ni du ministère/),
    ).toBeTruthy();
    expect(href("contact@fontus.fr")).toBe("mailto:contact@fontus.fr");
    expect(href("Comment lire une analyse")).toBe("/comment-lire-une-analyse");
    expect(href("Glossaire")).toBe("/glossaire");
    expect(href("FAQ")).toBe("/faq");
    expect(href("Hub’Eau, la source des analyses (SISE-Eaux)")).toBe(
      "https://hubeau.eaufrance.fr/",
    );
    expect(href("github.com/NayanChauveau/fontus")).toBe(
      "https://github.com/NayanChauveau/fontus",
    );
    expect(screen.getByText(/licence AGPL-3.0/)).toBeTruthy();
    expect(screen.getByRole("heading", { level: 3, name: "Le pitch en 2 phrases" })).toBeTruthy();
    expect(href("Voir les analyses de votre commune")).toBe("/");
    expect(document.querySelector("script, style")).toBeNull();
    await expect(page.generateMetadata()).resolves.toMatchObject({
      title: "À propos de Fontus et contact presse",
      alternates: { canonical: "/a-propos" },
    });
  });
});

describe("about / press page server HTML", () => {
  it("does not contain the contact address in clear", async () => {
    const page = await import("./page");
    const html = renderToString(await page.default());
    expect(html).not.toContain("contact@fontus.fr");
    expect(html).not.toContain("mailto:");
    expect(html.replace(/<!-- -->/g, "")).toContain("contact (arobase) fontus.fr");
  });
});
