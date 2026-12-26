/** @vitest-environment happy-dom */

import { act, cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { setStoredLocale } from "@/presentation/i18n/locale";
import { createTestQueryClient, renderWithQuery } from "@/test/renderWithQuery";
import { NetworkAnalyses } from "./NetworkAnalyses";

const render = renderWithQuery;

describe("NetworkAnalyses", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    window.localStorage.clear();
    document.documentElement.lang = "fr";
  });

  it("offers to copy the network's link from its header", () => {
    vi.stubGlobal("fetch", vi.fn(() => new Promise(() => undefined)));
    render(
      <NetworkAnalyses
        networkCode="035004230"
        shareUrl="https://fontus.fr/eau-robinet/rennes/035004230"
      />,
    );
    expect(screen.getByRole("button", { name: "Copier le lien" })).toBeTruthy();
  });

  it("shows no copy button without a link to share", () => {
    vi.stubGlobal("fetch", vi.fn(() => new Promise(() => undefined)));
    render(<NetworkAnalyses networkCode="035004230" />);
    expect(screen.queryByRole("button", { name: "Copier le lien" })).toBeNull();
  });

  it("shows loading for an empty network code", () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    render(<NetworkAnalyses networkCode="" />);
    expect(screen.getByText("Chargement des analyses officielles…")).toBeTruthy();
  });

  it("shows the official conclusion and both measurement groups", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({
          networkCode: "033001214",
          windowFrom: "2025-09-02",
          source: "cache",
          latestSample: {
            code: "s1",
            sampledAt: "2026-06-18T11:40:00.000Z",
            conclusion: "Eau conforme",
            conformiteLimitesBact: "C",
            conformiteLimitesPc: "C",
            source: "hubeau",
            measurements: [],
          },
          parameterHistories: [
            {
              canonicalId: "nitrates",
              canonicalName: "Nitrates",
              unit: "mg/L",
              min: 6,
              max: 12,
              median: 8,
              count: 3,
              trend: "stable",
              warnings: ["loq_changed"],
              points: [
                {
                  parameterCode: "1340",
                  parameterLabel: "Nitrates",
                  rawText: "6",
                  numericValue: 6,
                  qualifier: "eq",
                  unit: "mg/L",
                  sampledAt: "2026-01-01T00:00:00.000Z",
                  resolution: {
                    canonicalId: "nitrates",
                    canonicalName: "Nitrates",
                    category: "nutrients",
                    displayPriority: 20,
                    canonicalUnit: "mg/L",
                    canonicalNumericValue: 6,
                    conversion: "identity",
                  },
                },
                {
                  parameterCode: "1340",
                  parameterLabel: "Nitrates",
                  rawText: "12",
                  numericValue: 12,
                  qualifier: "eq",
                  unit: "mg/L",
                  sampledAt: "2026-06-01T00:00:00.000Z",
                  resolution: {
                    canonicalId: "nitrates",
                    canonicalName: "Nitrates",
                    category: "nutrients",
                    displayPriority: 20,
                    canonicalUnit: "mg/L",
                    canonicalNumericValue: 12,
                    conversion: "identity",
                  },
                },
              ],
            },
            {
              canonicalId: "pfas20",
              canonicalName: "Somme PFAS-20",
              unit: "µg/L",
              min: 0.01,
              max: 0.01,
              median: 0.01,
              count: 2,
              trend: "insufficient",
              warnings: [],
              points: [
                {
                  parameterCode: "8847",
                  parameterLabel: "Somme PFAS-20",
                  rawText: "<0,01",
                  numericValue: 0.01,
                  qualifier: "lt",
                  unit: "µg/L",
                  sampledAt: "2026-01-01T00:00:00.000Z",
                  resolution: {
                    canonicalId: "pfas20",
                    canonicalName: "Somme PFAS-20",
                    category: "pfas",
                    displayPriority: 12,
                    canonicalUnit: "µg/L",
                    canonicalNumericValue: 0.01,
                    conversion: "identity",
                  },
                },
                {
                  parameterCode: "8847",
                  parameterLabel: "Somme PFAS-20",
                  rawText: "0,01",
                  numericValue: 0.01,
                  qualifier: "eq",
                  unit: "µg/L",
                  sampledAt: "2026-06-01T00:00:00.000Z",
                  resolution: {
                    canonicalId: "pfas20",
                    canonicalName: "Somme PFAS-20",
                    category: "pfas",
                    displayPriority: 12,
                    canonicalUnit: "µg/L",
                    canonicalNumericValue: 0.01,
                    conversion: "identity",
                  },
                },
              ],
            },
            {
              canonicalId: "lead",
              canonicalName: "Plomb",
              unit: "µg/L",
              min: 0.5,
              max: 0.5,
              median: 0.5,
              count: 1,
              trend: "insufficient",
              warnings: [],
              points: [
                {
                  parameterCode: "1382",
                  parameterLabel: "Plomb",
                  rawText: "<0,5",
                  numericValue: 0.5,
                  qualifier: "lt",
                  unit: "µg/L",
                  sampledAt: "2026-05-18T11:55:00.000Z",
                  resolution: {
                    canonicalId: "lead",
                    canonicalName: "Plomb",
                    category: "metals",
                    displayPriority: 30,
                    canonicalUnit: "µg/L",
                    canonicalNumericValue: 0.5,
                    conversion: "identity",
                  },
                },
              ],
            },
          ],
          latestMeasurements: [
            {
              parameterCode: "8847",
              parameterLabel: "Somme PFAS-20",
              rawText: "<0,034",
              numericValue: 0.034,
              qualifier: "lt",
              unit: "µg/L",
              sampledAt: "2026-05-18T11:55:00.000Z",
              resolution: {
                canonicalId: "pfas20",
                canonicalName: "Somme PFAS-20",
                category: "pfas",
                displayPriority: 12,
                canonicalUnit: "µg/L",
                canonicalNumericValue: 0.034,
                conversion: "identity",
                derived: "reconstructed_sum",
              },
              comparisons: {
                fr: {
                  status: "compliant",
                  kind: "legal_limit",
                  binding: true,
                  thresholdLabel: "< 0,034 / 0,1 µg/L",
                  citation: "Arrêté du 30 décembre 2022",
                  sourceUrl: "https://www.legifrance.gouv.fr",
                },
                eu: {
                  status: "compliant",
                  kind: "legal_limit",
                  binding: true,
                  thresholdLabel: "< 0,034 / 0,1 µg/L",
                  citation: "Directive (UE) 2020/2184",
                  sourceUrl: "https://eur-lex.europa.eu",
                },
                ch: {
                  status: "no_threshold",
                  kind: null,
                  binding: false,
                  thresholdLabel: null,
                  citation: null,
                  sourceUrl: null,
                },
                us: {
                  status: "no_threshold",
                  kind: null,
                  binding: false,
                  thresholdLabel: null,
                  citation: null,
                  sourceUrl: null,
                },
                who: null,
                strict: {
                  status: "compliant",
                  kind: "site_metric",
                  binding: false,
                  thresholdLabel: "< 0,034 / 0,1 µg/L",
                  citation: "référence stricte",
                  sourceUrl: null,
                },
              },
            },
            {
              parameterCode: "5347",
              parameterLabel: "PFOA",
              rawText: "0,001",
              numericValue: 0.001,
              qualifier: "eq",
              unit: "µg/L",
              sampledAt: "2026-05-18T11:55:00.000Z",
              resolution: {
                canonicalId: "pfoa",
                canonicalName: "PFOA",
                category: "pfas",
                displayPriority: 10,
                canonicalUnit: "µg/L",
                canonicalNumericValue: 0.001,
                conversion: "identity",
              },
              comparisons: {
                fr: {
                  status: "no_threshold",
                  kind: null,
                  binding: false,
                  thresholdLabel: null,
                  citation: null,
                  sourceUrl: null,
                },
                eu: {
                  status: "no_threshold",
                  kind: null,
                  binding: false,
                  thresholdLabel: null,
                  citation: null,
                  sourceUrl: null,
                },
                ch: {
                  status: "compliant",
                  kind: "legal_limit",
                  binding: true,
                  thresholdLabel: "0,001 / 0,5 µg/L",
                  citation: "OPBD",
                  sourceUrl: "https://www.fedlex.admin.ch",
                },
                us: {
                  status: "exceedance",
                  kind: "legal_limit",
                  binding: true,
                  thresholdLabel: "0,001 / 0,004 µg/L",
                  citation: "NPDWR",
                  sourceUrl: "https://www.epa.gov",
                },
                who: null,
                strict: {
                  status: "compliant",
                  kind: "site_metric",
                  binding: false,
                  thresholdLabel: "0,001 / 0,004 µg/L",
                  citation: "référence stricte",
                  sourceUrl: null,
                },
              },
            },
            {
              parameterCode: "1370",
              parameterLabel: "Aluminium total µg/l",
              rawText: "0,005",
              numericValue: 0.005,
              qualifier: "gt",
              unit: "mg/L",
              sampledAt: "2026-06-18T11:40:00.000Z",
              resolution: {
                canonicalId: "aluminium",
                canonicalName: "Aluminium",
                category: "metals",
                displayPriority: 37,
                canonicalUnit: "µg/L",
                canonicalNumericValue: 5,
                conversion: "converted",
              },
              comparisons: {
                fr: {
                  status: "exceedance",
                  kind: "quality_reference",
                  binding: false,
                  thresholdLabel: "≤ 200 µg/L",
                  citation: "arrêté",
                  sourceUrl: "https://example.test",
                },
                eu: null,
                ch: {
                  status: "compliant",
                  kind: "legal_limit",
                  binding: true,
                  thresholdLabel: "5 / 200 µg/L",
                  citation: "OPBD",
                  sourceUrl: "https://example.test",
                },
                us: null,
                who: null,
                strict: {
                  status: "exceedance",
                  kind: "site_metric",
                  binding: false,
                  thresholdLabel: "300 / 200 µg/L",
                  citation: "référence stricte",
                  sourceUrl: null,
                },
              },
            },
            {
              parameterCode: "9999",
              parameterLabel: "Inconnu",
              rawText: "1",
              numericValue: 1,
              qualifier: "eq",
              unit: "mg/L",
              sampledAt: "not-a-date",
              resolution: {
                canonicalId: "unlisted:9999",
                canonicalName: "Inconnu",
                category: "unlisted",
                displayPriority: 1000,
                canonicalUnit: null,
                canonicalNumericValue: 1,
                conversion: "identity",
              },
              comparisons: {
                fr: {
                  status: "no_threshold",
                  kind: null,
                  binding: false,
                  thresholdLabel: null,
                  citation: null,
                  sourceUrl: null,
                },
                eu: {
                  status: "no_threshold",
                  kind: null,
                  binding: false,
                  thresholdLabel: null,
                  citation: null,
                  sourceUrl: null,
                },
                ch: {
                  status: "no_threshold",
                  kind: null,
                  binding: false,
                  thresholdLabel: null,
                  citation: null,
                  sourceUrl: null,
                },
                us: {
                  status: "no_threshold",
                  kind: null,
                  binding: false,
                  thresholdLabel: null,
                  citation: null,
                  sourceUrl: null,
                },
                who: null,
                strict: {
                  status: "no_threshold",
                  kind: null,
                  binding: false,
                  thresholdLabel: null,
                  citation: null,
                  sourceUrl: null,
                },
              },
            },
            {
              parameterCode: "aspect",
              parameterLabel: "Aspect",
              rawText: "normal",
              numericValue: null,
              qualifier: "eq",
              unit: null,
              sampledAt: "2026-06-18T11:40:00.000Z",
              resolution: null,
              comparisons: {
                fr: {
                  status: "not_comparable",
                  kind: null,
                  binding: false,
                  thresholdLabel: null,
                  citation: null,
                  sourceUrl: null,
                },
                eu: {
                  status: "below_loq",
                  kind: "legal_limit",
                  binding: true,
                  thresholdLabel: null,
                  citation: null,
                  sourceUrl: "https://example.test/seuil",
                },
                ch: {
                  status: "no_threshold",
                  kind: null,
                  binding: false,
                  thresholdLabel: null,
                  citation: null,
                  sourceUrl: null,
                },
                us: {
                  status: "no_threshold",
                  kind: null,
                  binding: false,
                  thresholdLabel: null,
                  citation: null,
                  sourceUrl: null,
                },
                who: null,
                strict: {
                  status: "no_threshold",
                  kind: null,
                  binding: false,
                  thresholdLabel: null,
                  citation: null,
                  sourceUrl: null,
                },
              },
            },
          ],
        }),
      ),
    );

    render(<NetworkAnalyses networkCode="033001214" />);
    expect(screen.getByRole("status").textContent).toContain(
      "Chargement des analyses officielles…",
    );
    expect(
      screen.getByText("Cela peut prendre quelques secondes."),
    ).toBeTruthy();
    await waitFor(() => {
      expect(screen.getByText("Eau conforme")).toBeTruthy();
    });
    expect(screen.getAllByText(/^Historique · /).length).toBeGreaterThan(0);
    expect(screen.getByText("tendance stable")).toBeTruthy();
    expect(screen.getByText(/quantification a changé/)).toBeTruthy();
    expect(screen.getByLabelText(/Évolution Nitrates/)).toBeTruthy();
    expect(screen.queryByText("Points de vigilance")).toBeNull();
    expect(screen.queryByText("Comparaison par substance")).toBeNull();
    expect(screen.getByText(/^Ce qu’on a mesuré/)).toBeTruthy();
    expect(
      screen.getByText("1 famille dépasse au moins une norme : PFAS (US)"),
    ).toBeTruthy();
    expect(screen.getAllByText("dépasse US").length).toBeGreaterThan(0);
    expect(
      screen.getByText("Historique : pas assez de valeurs chiffrées pour une courbe"),
    ).toBeTruthy();
    const pfasRow = screen.getAllByText("PFAS")[0]?.closest("details");
    expect(pfasRow?.open).toBe(false);
    const pfasSummary = pfasRow?.querySelector("summary");
    expect(pfasSummary?.querySelector("div, p, ul, ol, table")).toBeNull();
    expect(pfasSummary?.textContent).toContain("PFOA · 0,001 µg/L");
    expect(screen.getByText("Notes et méthode")).toBeTruthy();
    expect(screen.getByText("Toutes les analyses")).toBeTruthy();
    expect(screen.getByText("Sources")).toBeTruthy();
    expect(screen.getByText("Mesures")).toBeTruthy();
    expect(screen.getAllByText("non analysé").length).toBeGreaterThan(0);
    expect(screen.getAllByText("033001214").length).toBeGreaterThan(0);
    expect(screen.getByRole("link", { name: "Arrêté du 30 décembre 2022" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Source du seuil" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "OPBD" })).toBeTruthy();
    expect(screen.getByText("Limites bactériologiques : conformes")).toBeTruthy();
    expect(screen.getAllByText("PFAS").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Pas d’analyse récente").length).toBeGreaterThan(0);
    expect(screen.getByText(/On ne dit pas si l’eau/)).toBeTruthy();
    expect(screen.getAllByText("Somme PFAS-20").length).toBeGreaterThan(0);
    expect(screen.getAllByText("PFOA").length).toBeGreaterThan(0);
    expect(screen.getAllByText("<0,034 µg/L").length).toBeGreaterThan(0);
    expect(screen.getAllByText("reconstruit").length).toBeGreaterThan(0);
    expect(screen.getAllByText("< 0,034 / 0,1 µg/L").length).toBeGreaterThan(0);
    expect(screen.getAllByText("0,001 / 0,5 µg/L").length).toBeGreaterThan(0);
    expect(screen.getAllByText("0,001 / 0,004 µg/L").length).toBeGreaterThan(0);
    expect(screen.getAllByText("conforme").length).toBeGreaterThan(0);
    expect(screen.getAllByText("dépassement").length).toBeGreaterThan(0);
    expect(screen.getAllByText("non comparable").length).toBeGreaterThan(0);
    expect(screen.getAllByText("LQ > seuil").length).toBeGreaterThan(0);
    expect(screen.getAllByText("FR").length).toBeGreaterThan(0);
    expect(screen.getAllByText("UE").length).toBeGreaterThan(0);
    expect(screen.getAllByText("CH").length).toBeGreaterThan(0);
    expect(screen.getAllByText("US").length).toBeGreaterThan(0);
    expect(screen.getAllByText("OMS").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Stricte").length).toBeGreaterThan(0);
    const exceedanceChips = screen.getAllByRole("button", {
      name: /Aluminium : non conforme/,
    });
    expect(exceedanceChips.length).toBeGreaterThan(0);
    expect(screen.queryByText("Détail par norme")).toBeNull();
    act(() => {
      exceedanceChips[0]?.click();
    });
    expect(screen.getByText("Détail par norme")).toBeTruthy();
    expect(screen.getByText(/métrique du site/)).toBeTruthy();
    expect(screen.getAllByText("référence stricte (site)").length).toBeGreaterThan(
      0,
    );
    expect(screen.getAllByText("Aluminium").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Inconnu").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Aspect").length).toBeGreaterThan(0);
    expect(screen.getAllByText("—").length).toBeGreaterThan(0);
    expect(screen.getAllByText(/somme PFAS-20/).length).toBeGreaterThan(1);
    vi.unstubAllGlobals();
  });

  it("shows unavailable and empty states", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ error: "nope" }, { status: 503 })));
    const first = render(<NetworkAnalyses networkCode="033001214" />);
    await waitFor(() => {
      expect(screen.getByText(/Impossible de charger/)).toBeTruthy();
    });
    first.unmount();

    vi.stubGlobal("fetch", vi.fn(async () => {
      throw new Error("offline");
    }));
    const second = render(<NetworkAnalyses networkCode="033001215" />);
    await waitFor(() => {
      expect(screen.getByText(/Impossible de charger/)).toBeTruthy();
    });
    second.unmount();

    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({
          networkCode: "033001214",
          windowFrom: "2025-09-02",
          source: "remote",
          latestSample: null,
          latestMeasurements: [],
        }),
      ),
    );
    const empty = render(<NetworkAnalyses networkCode="033001216" />);
    await waitFor(() => {
      expect(screen.getByText(/Aucune analyse/)).toBeTruthy();
    });
    expect(screen.getByText("Toutes les analyses")).toBeTruthy();
    expect(screen.getByText("Sources")).toBeTruthy();
    expect(screen.getAllByText("pas d’analyse récente").length).toBeGreaterThan(0);
    // Only the empty hardness row explains why it is often missing, and where to look instead.
    const hardnessNotes = screen.getAllByText(/La dureté de l’eau \(calcaire\) n’est pas mesurée/);
    expect(hardnessNotes).toHaveLength(1);
    expect(hardnessNotes[0]?.closest("details")?.textContent).toContain("Calcaire");
    expect(hardnessNotes[0]?.textContent).toMatch(/distributeur/);
    expect(hardnessNotes[0]?.textContent).toMatch(/facture/);
    empty.unmount();

    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({
          networkCode: "033001214",
          windowFrom: "2025-09-02",
          source: "cache",
          latestSample: {
            code: "s1",
            sampledAt: "2026-06-18T11:40:00.000Z",
            conclusion: "Eau non conforme aux limites",
            conformiteLimitesBact: "N",
            conformiteLimitesPc: "C",
            source: "hubeau",
            measurements: [],
          },
          latestMeasurements: [],
        }),
      ),
    );
    render(<NetworkAnalyses networkCode="033001217" />);
    await waitFor(() => {
      expect(screen.getByText("Eau non conforme aux limites")).toBeTruthy();
    });
    expect(screen.getByText("Limites bactériologiques : non conformes")).toBeTruthy();
    expect(screen.getByText(/Aucune analyse/)).toBeTruthy();
  });

  it("says Hub’Eau is busy and retries on request", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ error: "HUBEAU_BUSY" }, { status: 503 }))
      .mockResolvedValueOnce(
        Response.json({
          networkCode: "033001214",
          windowFrom: "2025-09-02",
          source: "remote",
          latestSample: null,
          latestMeasurements: [],
        }),
      );
    vi.stubGlobal("fetch", fetchMock);
    render(<NetworkAnalyses networkCode="033001299" />);
    await waitFor(() => {
      expect(screen.getByText(/Hub’Eau.*saturé ou indisponible/)).toBeTruthy();
    });
    expect(screen.queryByText(/Impossible de charger/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Réessayer" }));
    await waitFor(() => {
      expect(screen.getByText(/Aucune analyse/)).toBeTruthy();
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("offers to retry after an ordinary failure too", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ error: "nope" }, { status: 503 })));
    render(<NetworkAnalyses networkCode="033001298" />);
    await waitFor(() => {
      expect(screen.getByText(/Impossible de charger/)).toBeTruthy();
    });
    expect(screen.getByRole("button", { name: "Réessayer" })).toBeTruthy();
  });

  it("ignores abort errors", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new DOMException("aborted", "AbortError");
      }),
    );
    render(<NetworkAnalyses networkCode="033001214" />);
    await waitFor(() => {
      expect(screen.getByRole("status")).toBeTruthy();
    });
    vi.unstubAllGlobals();
  });

  it("shows the loading panel again when the network changes", async () => {
    const payload = (conclusion: string) =>
      Response.json({
        networkCode: "033001214",
        windowFrom: "2025-09-02",
        source: "cache",
        latestSample: {
          code: "s1",
          sampledAt: "2026-06-18T11:40:00.000Z",
          conclusion,
          conformiteLimitesBact: "C",
          conformiteLimitesPc: "C",
          source: "hubeau",
          measurements: [],
        },
        latestMeasurements: [],
      });

    let releaseSecond: () => void = () => {};
    const secondGate = new Promise<void>((resolve) => {
      releaseSecond = resolve;
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo) => {
        if (String(input).includes("033001215")) {
          await secondGate;
          return payload("Eau du second réseau");
        }
        return payload("Eau conforme");
      }),
    );

    const view = render(<NetworkAnalyses networkCode="033001214" />);
    await waitFor(() => {
      expect(screen.getByText("Eau conforme")).toBeTruthy();
    });

    view.rerender(<NetworkAnalyses networkCode="033001215" />);
    expect(screen.getByRole("status")).toBeTruthy();
    expect(screen.queryByText("Eau conforme")).toBeNull();
    expect(
      screen.getByText("Cela peut prendre quelques secondes."),
    ).toBeTruthy();

    releaseSecond();
    await waitFor(() => {
      expect(screen.getByText("Eau du second réseau")).toBeTruthy();
    });
  });

  it("shows stale analyses while a refresh is in flight", async () => {
    const payload = (conclusion: string, stale?: boolean) =>
      Response.json({
        networkCode: "033001214",
        windowFrom: "2025-09-02",
        source: "cache",
        stale,
        latestSample: {
          code: "s1",
          sampledAt: "2026-06-18T11:40:00.000Z",
          conclusion,
          conformiteLimitesBact: "C",
          conformiteLimitesPc: "C",
          source: "hubeau",
          measurements: [],
        },
        latestMeasurements: [],
      });

    let releaseRefresh: () => void = () => {};
    const refreshGate = new Promise<void>((resolve) => {
      releaseRefresh = resolve;
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo) => {
        if (String(input).includes("refresh=1")) {
          await refreshGate;
          return payload("Eau à jour");
        }
        return payload("Eau en cache", true);
      }),
    );

    render(<NetworkAnalyses networkCode="033001214" />);
    await waitFor(() => {
      expect(screen.getByText("Eau en cache")).toBeTruthy();
    });
    await waitFor(() => {
      expect(screen.getByText("Mise à jour des analyses…")).toBeTruthy();
    });
    expect(
      screen.getByText("Dernières analyses").closest("section")?.getAttribute("aria-busy"),
    ).toBe("true");

    releaseRefresh();
    await waitFor(() => {
      expect(screen.getByText("Eau à jour")).toBeTruthy();
    });
    expect(screen.queryByText("Mise à jour des analyses…")).toBeNull();
  });

  it("does not start a second refresh when the first refresh stays stale", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo) => {
      const stale = String(input).includes("refresh=1");
      return Response.json({
        networkCode: "033001214",
        windowFrom: "2025-09-02",
        source: "cache",
        stale: true,
        latestSample: {
          code: "s1",
          sampledAt: "2026-06-18T11:40:00.000Z",
          conclusion: stale ? "Eau encore stale" : "Eau en cache",
          conformiteLimitesBact: "C",
          conformiteLimitesPc: "C",
          source: "hubeau",
          measurements: [],
        },
        latestMeasurements: [],
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<NetworkAnalyses networkCode="033001214" />);
    await waitFor(() => {
      expect(screen.getByText("Eau encore stale")).toBeTruthy();
    });
    expect(
      fetchMock.mock.calls.filter(([input]) =>
        String(input).includes("refresh=1"),
      ),
    ).toHaveLength(1);
  });

  it("shows cached analyses again without waiting for the network", async () => {
    const fetchMock = vi.fn(async () =>
      Response.json({
        networkCode: "033001214",
        windowFrom: "2025-09-02",
        source: "cache",
        latestSample: {
          code: "s1",
          sampledAt: "2026-06-18T11:40:00.000Z",
          conclusion: "Eau conforme",
          conformiteLimitesBact: "C",
          conformiteLimitesPc: "C",
          source: "hubeau",
          measurements: [],
        },
        latestMeasurements: [],
      }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const client = createTestQueryClient();
    const first = render(<NetworkAnalyses networkCode="033001214" />, client);
    await waitFor(() => {
      expect(screen.getByText("Eau conforme")).toBeTruthy();
    });
    first.unmount();
    fetchMock.mockClear();
    render(<NetworkAnalyses networkCode="033001214" />, client);
    await waitFor(() => {
      expect(screen.getByText("Eau conforme")).toBeTruthy();
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("draws a mini chart under a red family with enough numeric history", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({
          networkCode: "033001214",
          windowFrom: "2025-09-02",
          source: "cache",
          latestSample: null,
          parameterHistories: [
            {
              canonicalId: "nitrates",
              canonicalName: "Nitrates",
              unit: "mg/L",
              min: 42,
              max: 42,
              median: 42,
              count: 3,
              trend: "stable",
              warnings: [],
              points: [
                {
                  parameterCode: "1340",
                  parameterLabel: "Nitrates",
                  rawText: "42",
                  numericValue: 42,
                  qualifier: "eq",
                  unit: "mg/L",
                  sampledAt: "2026-04-01T00:00:00.000Z",
                  resolution: null,
                },
                {
                  parameterCode: "1340",
                  parameterLabel: "Nitrates",
                  rawText: "42",
                  numericValue: 42,
                  qualifier: "eq",
                  unit: "mg/L",
                  sampledAt: "2026-05-01T00:00:00.000Z",
                  resolution: null,
                },
                {
                  parameterCode: "1340",
                  parameterLabel: "Nitrates",
                  rawText: "42",
                  numericValue: 42,
                  qualifier: "eq",
                  unit: "mg/L",
                  sampledAt: "2026-06-01T00:00:00.000Z",
                  resolution: null,
                },
              ],
            },
          ],
          latestMeasurements: [
            {
              parameterCode: "1340",
              parameterLabel: "Nitrates",
              rawText: "42",
              numericValue: 42,
              qualifier: "eq",
              unit: "mg/L",
              sampledAt: "2026-06-18T11:40:00.000Z",
              resolution: {
                canonicalId: "nitrates",
                canonicalName: "Nitrates",
                category: "nutrients",
                displayPriority: 20,
                canonicalUnit: "mg/L",
                canonicalNumericValue: 42,
                conversion: "identity",
              },
              comparisons: {
                fr: { status: "compliant", kind: "legal_limit", binding: true, thresholdLabel: "42 / 50 mg/L", citation: null, sourceUrl: null },
                eu: null,
                ch: { status: "exceedance", kind: "legal_limit", binding: true, thresholdLabel: "42 / 40 mg/L", citation: null, sourceUrl: null },
                us: null,
                who: null,
                strict: null,
              },
            },
          ],
        }),
      ),
    );
    render(<NetworkAnalyses networkCode="033001218" />);
    await waitFor(() => {
      expect(
        screen.getByText("1 famille dépasse au moins une norme : Nitrates (CH)"),
      ).toBeTruthy();
    });
    const summary = screen.getAllByText("Nitrates")[0]?.closest("details")?.querySelector("summary");
    expect(summary?.querySelector("svg[aria-hidden='true'] circle")).toBeTruthy();
    expect(summary?.textContent).toContain("3 dernières mesures · Nitrates");
    expect(screen.getByLabelText("Évolution Nitrates")).toBeTruthy();
  });

  it("hides comparison tables when comparison failed", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({
          networkCode: "033001214",
          windowFrom: "2025-09-02",
          source: "cache",
          latestSample: {
            code: "s1",
            sampledAt: "2026-06-18T11:40:00.000Z",
            conclusion: "Eau conforme",
            conformiteLimitesBact: "C",
            conformiteLimitesPc: "C",
            source: "hubeau",
            measurements: [],
          },
          latestMeasurements: [
            {
              parameterCode: "1340",
              parameterLabel: "Nitrates",
              rawText: "8",
              numericValue: 8,
              qualifier: "eq",
              unit: "mg/L",
              sampledAt: "2026-06-18T11:40:00.000Z",
              resolution: {
                canonicalId: "nitrates",
                canonicalName: "Nitrates",
                category: "nutrients",
                displayPriority: 20,
                canonicalUnit: "mg/L",
                canonicalNumericValue: 8,
                conversion: "identity",
              },
            },
          ],
          comparisonFailed: true,
        }),
      ),
    );
    render(<NetworkAnalyses networkCode="033001214" />);
    await waitFor(() => {
      expect(
        screen.getByText(/comparaisons sont temporairement indisponibles/i),
      ).toBeTruthy();
    });
    expect(screen.queryByText("Toutes les analyses")).toBeNull();
    expect(screen.getAllByText("comparaison indisponible")).toHaveLength(7);
    expect(screen.queryByText(/famille.* dépasse/)).toBeNull();
  });

  it("remaps copy on locale switch without refetch", async () => {
    const fetchMock = vi.fn(async () =>
      Response.json({
        networkCode: "033001214",
        windowFrom: "2025-09-02",
        source: "cache",
        latestSample: null,
        latestMeasurements: [],
      }),
    );
    vi.stubGlobal("fetch", fetchMock);
    render(<NetworkAnalyses networkCode="033001214" />);
    await waitFor(() => {
      expect(screen.getByText("Dernières analyses")).toBeTruthy();
    });
    act(() => {
      setStoredLocale("en");
    });
    expect(screen.getByText("Latest analyses")).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
