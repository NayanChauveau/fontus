/** @vitest-environment happy-dom */

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { setStoredLocale } from "@/presentation/i18n/locale";
import { CopyLinkButton } from "./CopyLinkButton";

const URL = "https://fontus.fr/eau-robinet/rennes/035004230";

function stubNavigator(overrides: Record<string, unknown>) {
  vi.stubGlobal("navigator", { ...window.navigator, ...overrides });
}

function stubPointer(coarse: boolean) {
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({ matches: coarse })),
  );
}

async function click(name: string | RegExp) {
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name }));
  });
}

describe("CopyLinkButton", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.useRealTimers();
    window.localStorage.clear();
    document.documentElement.lang = "fr";
  });

  it("copies the link with the Clipboard API and says so, then resets", async () => {
    vi.useFakeTimers();
    stubPointer(false);
    const writeText = vi.fn(async () => undefined);
    stubNavigator({ clipboard: { writeText }, share: undefined });

    render(<CopyLinkButton url={URL} />);
    await click("Copier le lien");

    expect(writeText).toHaveBeenCalledWith(URL);
    expect(screen.getByRole("status").textContent).toBe("Lien copié");
    expect(screen.getByRole("button", { name: "Lien copié" })).toBeTruthy();

    await act(async () => {
      vi.advanceTimersByTime(2500);
    });
    expect(screen.getByRole("button", { name: "Copier le lien" })).toBeTruthy();
    expect(screen.getByRole("status").textContent).toBe("");
  });

  it("opens the share sheet on a touch screen when the Web Share API exists", async () => {
    stubPointer(true);
    const share = vi.fn(async () => undefined);
    const writeText = vi.fn(async () => undefined);
    stubNavigator({ share, clipboard: { writeText } });

    render(<CopyLinkButton url={URL} title="Eau du robinet à Rennes" />);
    await click("Copier le lien");

    expect(share).toHaveBeenCalledWith({ url: URL, title: "Eau du robinet à Rennes" });
    expect(writeText).not.toHaveBeenCalled();
    expect(screen.getByRole("status").textContent).toBe("");
  });

  it("stays quiet when the person closes the share sheet", async () => {
    stubPointer(true);
    const share = vi.fn(async () => {
      throw new DOMException("cancelled", "AbortError");
    });
    const writeText = vi.fn(async () => undefined);
    stubNavigator({ share, clipboard: { writeText } });

    render(<CopyLinkButton url={URL} />);
    await click("Copier le lien");

    expect(writeText).not.toHaveBeenCalled();
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("falls back to the clipboard when sharing fails for another reason", async () => {
    stubPointer(true);
    const share = vi.fn(async () => {
      throw new DOMException("denied", "NotAllowedError");
    });
    const writeText = vi.fn(async () => undefined);
    stubNavigator({ share, clipboard: { writeText } });

    render(<CopyLinkButton url={URL} />);
    await click("Copier le lien");

    expect(writeText).toHaveBeenCalledWith(URL);
    expect(screen.getByRole("status").textContent).toBe("Lien copié");
  });

  it("shows the link to copy by hand when the Clipboard API is missing", async () => {
    stubPointer(false);
    stubNavigator({ clipboard: undefined, share: undefined });

    render(<CopyLinkButton url={URL} />);
    await click("Copier le lien");

    const field = screen.getByRole("textbox", { name: "Copiez ce lien :" }) as HTMLInputElement;
    expect(field.value).toBe(URL);
    expect(field.readOnly).toBe(true);
    expect(document.activeElement).toBe(field);
  });

  it("shows the link to copy by hand when the clipboard refuses", async () => {
    stubPointer(false);
    const writeText = vi.fn(async () => {
      throw new Error("denied");
    });
    stubNavigator({ clipboard: { writeText }, share: undefined });

    render(<CopyLinkButton url={URL} />);
    await click("Copier le lien");

    expect(screen.getByRole("textbox", { name: "Copiez ce lien :" })).toBeTruthy();
  });

  it("speaks English when the visitor chose it", async () => {
    setStoredLocale("en");
    stubPointer(false);
    const writeText = vi.fn(async () => undefined);
    stubNavigator({ clipboard: { writeText }, share: undefined });

    render(<CopyLinkButton url={URL} />);
    await click("Copy link");

    expect(screen.getByRole("status").textContent).toBe("Link copied");
  });
});
