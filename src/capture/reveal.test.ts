import { describe, expect, it } from "@effect/vitest";

import { nextScroll } from "@/src/capture/reveal";

describe(nextScroll, () => {
  it("steps most of a viewport at a time and stops at the end", () => {
    // GIVEN a 900px viewport on a page that scrolls to 2000px
    const stops = [0];

    // WHEN stepping until there is no next position
    for (
      let next = nextScroll(0, 900, 2000);
      next !== null;
      next = nextScroll(next, 900, 2000)
    ) {
      stops.push(next);
    }

    // THEN each step is 720px, the last lands on the end, and nothing passes it
    expect(stops).toStrictEqual([0, 720, 1440, 2000]);
  });

  it("has nowhere to go on a page that doesn't scroll", () => {
    // GIVEN a page no taller than the viewport
    const end = 0;

    // WHEN asking for the next position
    const next = nextScroll(0, 900, end);

    // THEN there is none
    expect(next).toBeNull();
  });
});
