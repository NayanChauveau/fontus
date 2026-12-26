import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { cityShareCardCopy, ShareCard } from "./shareCard";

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
    // Same blue as the site-wide card and the theme colour.
    expect(markup).toContain("#0369a1");
    expect(markup).not.toMatch(ALARM_COLOURS);
  });

  it("leaves the subtitle out when there is none", () => {
    const markup = renderToStaticMarkup(<ShareCard title="Qualité de l’eau du robinet en France" />);
    expect(markup).toContain("Qualité de l’eau du robinet en France");
    expect(markup.match(/<div/g)).toHaveLength(3);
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
