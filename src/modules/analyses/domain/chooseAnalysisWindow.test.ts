import { describe, expect, it } from "vitest";
import { chooseAnalysisWindow } from "./chooseAnalysisWindow";

describe("chooseAnalysisWindow", () => {
  it("keeps the longest counted window under the 20 000 hard cap, as for Bordeaux", () => {
    expect(
      chooseAnalysisWindow([
        { months: 36, count: 37113 },
        { months: 24, count: 22211 },
        { months: 18, count: 16576 },
        { months: 12, count: 8099 },
        { months: 6, count: 4000 },
      ]),
    ).toEqual({ months: 18, count: 16576 });
  });

  it("gives Strasbourg 18 months so its monthly arsenic of November 2025 stays in", () => {
    // resolveWindow stops counting at the first window over the soft cap.
    expect(
      chooseAnalysisWindow([
        { months: 6, count: 3020 },
        { months: 12, count: 6113 },
        { months: 18, count: 13437 },
      ]),
    ).toEqual({ months: 18, count: 13437 });
  });

  it("gives Rennes 12 months rather than 6 when 12 months is under the hard cap", () => {
    expect(
      chooseAnalysisWindow([
        { months: 6, count: 7200 },
        { months: 12, count: 14800 },
      ]),
    ).toEqual({ months: 12, count: 14800 });
  });

  it("still prefers the longest window when counts are not pre-sorted", () => {
    expect(
      chooseAnalysisWindow([
        { months: 6, count: 4000 },
        { months: 12, count: 8099 },
        { months: 36, count: 37113 },
      ]),
    ).toEqual({ months: 12, count: 8099 });
  });

  it("falls back to the shortest window or 6 months when everything overflows", () => {
    expect(
      chooseAnalysisWindow([
        { months: 36, count: 50000 },
        { months: 6, count: 40000 },
      ]),
    ).toEqual({ months: 6, count: 40000 });
    expect(chooseAnalysisWindow([])).toEqual({ months: 6, count: 0 });
  });

  it("never picks a window above the 20 000 Hub’Eau cap when a smaller one exists", () => {
    expect(
      chooseAnalysisWindow([
        { months: 36, count: 50000 },
        { months: 12, count: 19000 },
      ]),
    ).toEqual({ months: 12, count: 19000 });
  });
});
