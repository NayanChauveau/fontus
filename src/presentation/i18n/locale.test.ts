/** @vitest-environment happy-dom */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  LOCALE_BOOTSTRAP_SCRIPT,
  applyLocale,
  localeCookieSuffix,
  readLocale,
  resolveLocale,
  setStoredLocale,
  subscribeLocale,
} from "./locale";
import { catalogs, getMessages, intlLocale, isLocale } from "./messages";

function catalogKeys(value: unknown, prefix = ""): string[] {
  if (typeof value !== "object" || value === null) {
    return [prefix.slice(0, -1)];
  }
  return Object.entries(value).flatMap(([key, nested]) =>
    catalogKeys(nested, `${prefix}${key}.`),
  );
}

describe("locale", () => {
  afterEach(() => {
    window.localStorage.clear();
    document.documentElement.lang = "fr";
  });

  it("accepts only fr and en", () => {
    expect(isLocale("fr")).toBe(true);
    expect(isLocale("en")).toBe(true);
    expect(isLocale("de")).toBe(false);
    expect(isLocale(null)).toBe(false);
    expect(resolveLocale("en")).toBe("en");
    expect(resolveLocale("de")).toBe("fr");
  });

  it("exposes english messages and an intl locale", () => {
    expect(catalogKeys(catalogs.en)).toEqual(catalogKeys(catalogs.fr));
    expect(getMessages("en").home.title).toBe("Fontus");
    expect(intlLocale("en")).toBe("en-GB");
    expect(intlLocale("fr")).toBe("fr-FR");
  });

  it("persists the locale and notifies subscribers", () => {
    window.localStorage.clear();
    expect(readLocale()).toBe("fr");
    const listener = vi.fn();
    const unsubscribe = subscribeLocale(listener);
    setStoredLocale("en");
    expect(window.localStorage.getItem("eau-robinet-locale")).toBe("en");
    expect(document.cookie).toContain("eau-robinet-locale=en");
    expect(document.documentElement.lang).toBe("en");
    expect(readLocale()).toBe("en");
    expect(listener).toHaveBeenCalledOnce();
    unsubscribe();
    applyLocale("fr");
    expect(document.documentElement.lang).toBe("fr");
    setStoredLocale("fr");
    expect(listener).toHaveBeenCalledOnce();
  });

  it("marks the locale cookie Secure on HTTPS", () => {
    expect(localeCookieSuffix(false)).toBe(
      "Path=/; Max-Age=31536000; SameSite=Lax",
    );
    expect(localeCookieSuffix(true)).toContain("Secure");
  });
  describe("bootstrap script", () => {
    const runBootstrap = (search: string) => {
      window.history.replaceState(null, "", `/${search}`);
      new Function(LOCALE_BOOTSTRAP_SCRIPT)();
    };

    const clear = () => {
      window.history.replaceState(null, "", "/");
      document.cookie = "eau-robinet-locale=; Path=/; Max-Age=0";
    };
    beforeEach(clear);
    afterEach(clear);

    it("restores the stored locale when the address has no ?lang=", () => {
      window.localStorage.setItem("eau-robinet-locale", "en");
      runBootstrap("");
      expect(document.documentElement.lang).toBe("en");
      expect(document.cookie).toContain("eau-robinet-locale=en");
    });

    it("lets a ?lang= link override and replace the stored locale", () => {
      window.localStorage.setItem("eau-robinet-locale", "fr");
      runBootstrap("?utm_source=hn&lang=en");
      expect(window.localStorage.getItem("eau-robinet-locale")).toBe("en");
      expect(document.documentElement.lang).toBe("en");
      expect(document.cookie).toContain("eau-robinet-locale=en");
      expect(readLocale()).toBe("en");
    });

    it("ignores an unknown ?lang= value", () => {
      window.localStorage.setItem("eau-robinet-locale", "fr");
      runBootstrap("?lang=de");
      expect(window.localStorage.getItem("eau-robinet-locale")).toBe("fr");
      expect(document.documentElement.lang).toBe("fr");
    });

    it("changes nothing for a first visit without ?lang=", () => {
      runBootstrap("");
      expect(window.localStorage.getItem("eau-robinet-locale")).toBeNull();
      expect(document.cookie).not.toMatch(/eau-robinet-locale=(en|fr)/);
    });
  });
});
