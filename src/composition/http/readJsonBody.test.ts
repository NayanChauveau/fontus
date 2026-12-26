import { describe, expect, it } from "vitest";
import { MAX_JSON_BODY_BYTES, readCappedJson } from "./readJsonBody";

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

describe("readCappedJson", () => {
  it("parses JSON, flags invalid JSON and bodies over 16 KiB", async () => {
    expect(MAX_JSON_BODY_BYTES).toBe(16 * 1024);
    expect(await readCappedJson(post('{"a":1}'))).toEqual({ ok: true, value: { a: 1 } });
    expect(await readCappedJson(post("nope"))).toEqual({ ok: false, reason: "invalid" });
    expect(await readCappedJson(post(chunked(20 * 1024)))).toEqual({ ok: false, reason: "too_large" });
  });
});
