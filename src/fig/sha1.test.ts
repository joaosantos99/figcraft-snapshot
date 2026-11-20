import { createHash, randomBytes } from "node:crypto";

import { describe, expect, it } from "@effect/vitest";

import { sha1 } from "@/src/fig/sha1";

const hex = (bytes: Uint8Array): string => Buffer.from(bytes).toString("hex");

describe(sha1, () => {
  it("matches the standard test vectors", () => {
    // GIVEN the empty string, "abc" and the pangram
    const inputs = ["", "abc", "The quick brown fox jumps over the lazy dog"];

    // WHEN hashing each
    const digests = inputs.map((text) =>
      hex(sha1(new TextEncoder().encode(text)))
    );

    // THEN they are the published digests
    expect(digests).toStrictEqual([
      "da39a3ee5e6b4b0d3255bfef95601890afd80709",
      "a9993e364706816aba3e25717850c26c9cd0d89d",
      "2fd4e1c67a2d28fced849ee1bb76e7391b93eb12",
    ]);
  });

  it("matches Node's SHA-1 across block boundaries and on an image-sized input", () => {
    // GIVEN inputs around the 64-byte block and its padding, and 100 KB of random bytes
    const inputs = [55, 56, 63, 64, 65, 100_000].map(
      (size) => new Uint8Array(randomBytes(size))
    );

    // WHEN hashing each here and with Node
    const ours = inputs.map((bytes) => hex(sha1(bytes)));
    const node = inputs.map((bytes) =>
      createHash("sha1").update(bytes).digest("hex")
    );

    // THEN they agree
    expect(ours).toStrictEqual(node);
  });
});
