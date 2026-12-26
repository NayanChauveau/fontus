/**
 * English names of the catalogue parameters shown by name (the code catalogue
 * is src/modules/parameters/domain/priorityCatalog.ts), by canonical id. The
 * catalogue names them in French; a missing id falls back to that name.
 * Hub’Eau's own parameter labels stay as published.
 */
export const parameterNamesEn: Readonly<Record<string, string>> = {
  pfas20: "PFAS-20 sum",
  nitrates: "Nitrates",
  nitrites: "Nitrites",
  lead: "Lead",
  arsenic: "Arsenic",
  cadmium: "Cadmium",
  chromium: "Chromium",
  nickel: "Nickel",
  copper: "Copper",
  mercury: "Mercury",
  aluminium: "Aluminium",
  iron: "Iron",
  ecoli: "Escherichia coli",
  enterococci: "Enterococci",
  atrazine: "Atrazine",
  pesticides_total: "Pesticides (total analysed)",
  hardness: "Total hardness",
  ph: "pH",
  fluoride: "Fluoride",
  boron: "Boron",
  selenium: "Selenium",
  antimony: "Antimony",
  barium: "Barium",
  manganese: "Manganese",
  uranium: "Uranium",
  chromium6: "Chromium VI",
  cyanide: "Cyanide",
  bromate: "Bromate",
  ammonium: "Ammonium",
  sodium: "Sodium",
  chloride: "Chloride",
  sulfate: "Sulfate",
};
