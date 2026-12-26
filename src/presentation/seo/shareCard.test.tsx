import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { cityShareCardCopy, SHARE_CARD_VERSION, ShareCard } from "./shareCard";

// Red, orange and amber hues would read as an alarm or a ranking on a social card.
const ALARM_COLOURS = /#(dc2626|ef4444|b91c1c|f87171|ea580c|f97316|d97706|f59e0b)|\bred\b|orange/i;

describe("ShareCard", () => {
  it("shows the Fontus brand, the title and an optional subtitle", () => {
    const markup = renderToStaticMarkup(
      <ShareCard title="Eau du robinet à Rennes" subtitle="Réseau de distribution 035004230" />,
    );
    expect(markup).toContain("Fontus");
    expect(markup).toContain("Eau du robinet à Rennes");
    expect(markup).toContain("Réseau de distribution 035004230");
    // Same blue as the site and the theme colour.
    expect(markup).toContain("#0369a1");
    expect(markup).not.toMatch(ALARM_COLOURS);
  });

  it("leaves the subtitle out when there is none", () => {
    const withSubtitle = renderToStaticMarkup(
      <ShareCard title="Qualité de l’eau du robinet en France" subtitle="Sous-titre" />,
    );
    const without = renderToStaticMarkup(<ShareCard title="Qualité de l’eau du robinet en France" />);
    expect(without).toContain("Qualité de l’eau du robinet en France");
    expect(without).not.toContain("Sous-titre");
    expect(without.match(/<div/g)?.length).toBe((withSubtitle.match(/<div/g)?.length ?? 0) - 1);
  });

  it("previews the product: the analysed families and the five standards, with no figure", () => {
    const markup = renderToStaticMarkup(<ShareCard title="Eau du robinet à Rennes" />);
    expect(markup).toContain("Dernières analyses");
    for (const family of ["PFAS", "Nitrates", "Pesticides", "Plomb"]) {
      expect(markup).toContain(family);
    }
    expect(markup).toContain("FR · UE · Suisse · US · OMS");
    // An illustration, not a result: no measured value and no verdict on the card.
    expect(markup).not.toMatch(/\d+(,\d+)?\s*(mg|µg|ng)\/L/);
    expect(markup).not.toMatch(/conforme|bonne|mauvaise|sûre|dangereuse|polluée|potable/i);
  });
});

describe("cityShareCardCopy", () => {
  it("titles the card with the city and, on a network page, its code", () => {
    expect(cityShareCardCopy("rennes")).toEqual({
      title: "Eau du robinet à Rennes",
      subtitle: "Analyses officielles du contrôle sanitaire",
    });
    expect(cityShareCardCopy("rennes", "035004230")).toEqual({
      title: "Eau du robinet à Rennes",
      subtitle: "Réseau de distribution 035004230",
    });
  });

  it("falls back to the site-wide title for an unknown city or code", () => {
    expect(cityShareCardCopy("atlantis")).toEqual({
      title: "Qualité de l’eau du robinet en France",
    });
    expect(cityShareCardCopy("rennes", "nope")).toEqual({
      title: "Eau du robinet à Rennes",
      subtitle: "Analyses officielles du contrôle sanitaire",
    });
  });

  it("never states a verdict on the water", () => {
    const copy = JSON.stringify([
      cityShareCardCopy("rennes"),
      cityShareCardCopy("rennes", "035004230"),
    ]);
    expect(copy).not.toMatch(/bonne|mauvaise|sûre|dangereuse|polluée|potable/i);
  });
});

describe("SHARE_CARD_VERSION", () => {
  // Next.js hashes each image route's own source into the og:image URL. A change to the card
  // alone keeps the URL, and LinkedIn, Bluesky or a browser keep showing the old image. Each
  // route therefore names the card version, to be raised with every visible change of the card.
  it.each([
    "src/app/opengraph-image.tsx",
    "src/app/eau-robinet/[slug]/opengraph-image.tsx",
    "src/app/eau-robinet/[slug]/[udi]/opengraph-image.tsx",
  ])("is named in %s, so the image URL changes with the card", (route) => {
    expect(readFileSync(route, "utf8")).toContain(`share card v${SHARE_CARD_VERSION}`);
  });
});
