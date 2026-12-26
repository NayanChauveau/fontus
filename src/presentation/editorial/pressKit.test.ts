import { existsSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { PRESS_KIT_DIR, PRESS_KIT_FILES } from "./pressKit";

const PUBLIC_DIR = join(__dirname, "../../../public");

describe("press kit files", () => {
  it("are served from /presse/ and each one exists in public/", () => {
    expect(PRESS_KIT_DIR).toBe("/presse");
    for (const file of PRESS_KIT_FILES) {
      expect(file.href.startsWith(`${PRESS_KIT_DIR}/`)).toBe(true);
      const onDisk = join(PUBLIC_DIR, file.href);
      expect(existsSync(onDisk), file.href).toBe(true);
      expect(statSync(onDisk).size, file.href).toBeGreaterThan(0);
    }
  });

  it("offer the release, the logo and at least four screenshots", () => {
    const keys = PRESS_KIT_FILES.map((file) => file.key);
    expect(keys).toContain("release");
    expect(keys).toContain("logoSvg");
    expect(keys).toContain("logoPng");
    expect(keys.filter((key) => key.startsWith("shot")).length).toBeGreaterThanOrEqual(4);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("list every file of public/presse, so none is published by mistake", () => {
    const listed = PRESS_KIT_FILES.map((file) => file.href.replace(`${PRESS_KIT_DIR}/`, ""));
    expect(readdirSync(join(PUBLIC_DIR, PRESS_KIT_DIR)).sort()).toEqual([...listed].sort());
  });
});
