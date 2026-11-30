import { describe, expect, it } from "@effect/vitest";

import { PAGE_GAP, rowPositions } from "@/src/fig/build";

describe(rowPositions, () => {
  it("lays layers out left to right with the gap between them", () => {
    // GIVEN three pages of different widths
    const widths = [1280, 390, 1440];

    // WHEN placing them in a row
    const xs = rowPositions(widths, PAGE_GAP);

    // THEN each starts where the last ended, plus the gap
    expect(xs).toStrictEqual([0, 1480, 2070]);
  });
});
