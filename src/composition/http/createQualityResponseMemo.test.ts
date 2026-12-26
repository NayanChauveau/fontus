import { describe, expect, it } from "vitest";
import { createQualityResponseMemo } from "./createQualityResponseMemo";

const entry = (version: string, size: number) => ({
  version,
  body: new Uint8Array(size),
  etag: `W/"${version}"`,
});

describe("createQualityResponseMemo", () => {
  it("answers only for the version it was built from", () => {
    const memo = createQualityResponseMemo({ maxBytes: 1_000 });
    memo.set("033001214", entry("v1", 10));

    expect(memo.get("033001214", "v1")?.etag).toBe('W/"v1"');
    expect(memo.get("033001214", "v2")).toBeNull();
    expect(memo.get("013000577", "v1")).toBeNull();
  });

  it("replaces the entry of a network when its cache changes", () => {
    const memo = createQualityResponseMemo({ maxBytes: 1_000 });
    memo.set("033001214", entry("v1", 400));
    memo.set("033001214", entry("v2", 300));

    expect(memo.get("033001214", "v2")).not.toBeNull();
    expect(memo.bytes()).toBe(300);
  });

  it("drops the least recently used answers past its byte budget", () => {
    const memo = createQualityResponseMemo({ maxBytes: 1_000 });
    memo.set("a", entry("v", 400));
    memo.set("b", entry("v", 400));
    memo.get("a", "v");
    memo.set("c", entry("v", 400));

    expect(memo.get("a", "v")).not.toBeNull();
    expect(memo.get("b", "v")).toBeNull();
    expect(memo.get("c", "v")).not.toBeNull();
    expect(memo.bytes()).toBe(800);
  });

  it("does not keep an answer larger than its whole budget", () => {
    const memo = createQualityResponseMemo({ maxBytes: 1_000 });
    memo.set("a", entry("v", 400));
    memo.set("huge", entry("v", 1_001));

    expect(memo.get("huge", "v")).toBeNull();
    expect(memo.get("a", "v")).not.toBeNull();
  });
});
