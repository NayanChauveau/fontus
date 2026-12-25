/** @vitest-environment happy-dom */

import { render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ObfuscatedEmail } from "./ObfuscatedEmail";

const props = { user: "contact", domain: "fontus.fr", atLabel: "arobase" };

describe("ObfuscatedEmail", () => {
  it("renders readable text, not the address, on the server", () => {
    const html = renderToString(<ObfuscatedEmail {...props} />);
    expect(html).not.toContain("contact@fontus.fr");
    expect(html).not.toContain("mailto:");
    expect(html.replace(/<!-- -->/g, "")).toContain("contact (arobase) fontus.fr");
  });

  it("renders a mailto link on the client", () => {
    render(<ObfuscatedEmail {...props} className="link" />);
    const link = screen.getByRole("link", { name: "contact@fontus.fr" });
    expect(link.getAttribute("href")).toBe("mailto:contact@fontus.fr");
    expect(link.getAttribute("class")).toBe("link");
  });
});
