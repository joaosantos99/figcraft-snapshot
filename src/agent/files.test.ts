import { describe, expect, it } from "@effect/vitest";

import { figFileName, sizeOf } from "@/src/agent/files";

describe(figFileName, () => {
  it("names the file after the capture and when it was made", () => {
    // GIVEN a page title with spaces and symbols, and an empty one
    const now = new Date("2026-12-08T11:30:05.123Z");

    // WHEN naming their files
    const names = [
      figFileName("Pricing — Acme, Inc.", now),
      figFileName("", now),
    ];

    // THEN the names are safe and stamped
    expect(names).toStrictEqual([
      "pricing-acme-inc-2026-12-08T11-30-05-123.fig",
      "snapshot-2026-12-08T11-30-05-123.fig",
    ]);
  });
});

describe(sizeOf, () => {
  it("uses kB below a megabyte and MB above", () => {
    // GIVEN a small and a large size
    const sizes = [6300, 3_000_000];

    // WHEN describing them
    const described = sizes.map(sizeOf);

    // THEN each uses its unit
    expect(described).toStrictEqual(["6.3 kB", "3.0 MB"]);
  });

  it("keeps a size that rounds to a megabyte out of kB", () => {
    // GIVEN a size one byte under a megabyte
    const sizes = [999_949, 999_950];

    // WHEN describing them
    const described = sizes.map(sizeOf);

    // THEN the last kB size reads 999.9 kB and the next one crosses into MB
    expect(described).toStrictEqual(["999.9 kB", "1.0 MB"]);
  });
});
