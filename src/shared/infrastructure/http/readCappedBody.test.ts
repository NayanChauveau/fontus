import { describe, expect, it } from "vitest";
import { readCappedText } from "./readCappedBody";

function post(body: BodyInit | null, headers: Record<string, string> = {}) {
  return new Request("http://localhost/api", { method: "POST", body, headers, duplex: "half" } as RequestInit);
}

function chunked(bytes: number) {
  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (let sent = 0; sent < bytes; sent += 1024) {
        controller.enqueue(new Uint8Array(1024).fill(97));
      }
      controller.close();
    },
  });
}

describe("readCappedText", () => {
  it("reads a body under the limit", async () => {
    expect(await readCappedText(post("hello"), 16)).toBe("hello");
    expect(await readCappedText(new Request("http://localhost/api"), 16)).toBe("");
  });

  it("gives up past the limit, declared or streamed", async () => {
    expect(await readCappedText(post("x".repeat(32)), 16)).toBeNull();
    expect(await readCappedText(post("{}", { "content-length": "999999" }), 16)).toBeNull();
    expect(await readCappedText(post(chunked(64 * 1024)), 16 * 1024)).toBeNull();
  });
});
