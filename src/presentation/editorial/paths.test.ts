import { describe, expect, it } from "vitest";
import { ABOUT_PATH, EDITORIAL_PATHS, FAQ_PATH } from "./paths";

describe("editorial paths", () => {
  it("lists the seven public editorial routes", () => {
    expect(EDITORIAL_PATHS).toHaveLength(7);
    expect(EDITORIAL_PATHS).toContain(FAQ_PATH);
    expect(EDITORIAL_PATHS).toContain(ABOUT_PATH);
  });
});
