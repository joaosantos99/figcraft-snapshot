import { describe, expect, it } from "@effect/vitest";

import { nearestColor, onBackground } from "@/src/capture/background";
import { snapNode } from "@/src/capture/model";
import type { Rgba } from "@/src/capture/model";

const DARK: Rgba = { r: 0.1, g: 0.1, b: 0.1, a: 1 };

describe(nearestColor, () => {
  it("takes the nearest colour that shows, skipping transparent ones", () => {
    // GIVEN a transparent parent, a fully transparent grandparent colour and a dark page
    const colors = [null, { ...DARK, a: 0 }, DARK, { r: 1, g: 1, b: 1, a: 1 }];

    // WHEN finding the nearest colour
    const color = nearestColor(colors);

    // THEN it is the dark one
    expect(color).toStrictEqual(DARK);
  });

  it("has none when nothing behind has a colour", () => {
    // GIVEN only transparent ancestors
    const colors = [null, null];

    // WHEN finding the nearest colour
    const color = nearestColor(colors);

    // THEN there is none
    expect(color).toBeNull();
  });
});

describe(onBackground, () => {
  it("fills a frame that has no background with the colour behind it", () => {
    // GIVEN a frame without fills
    const frame = snapNode({ w: 100, h: 50 });

    // WHEN placing it on a half-transparent dark background
    const placed = onBackground(frame, { ...DARK, a: 0.5 });

    // THEN it gets that colour at that opacity
    expect(placed.fills).toStrictEqual([
      { type: "SOLID", color: DARK, opacity: 0.5 },
    ]);
  });

  it("keeps a frame's own background", () => {
    // GIVEN a frame with a white fill
    const white = {
      type: "SOLID",
      color: { r: 1, g: 1, b: 1, a: 1 },
      opacity: 1,
    } as const;

    const frame = snapNode({ fills: [white] });

    // WHEN placing it on a dark background
    const placed = onBackground(frame, DARK);

    // THEN its own fill stays
    expect(placed.fills).toStrictEqual([white]);
  });
});
