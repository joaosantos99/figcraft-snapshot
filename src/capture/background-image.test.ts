import { describe, expect, it } from "@effect/vitest";

import {
  cropTransform,
  firstLayer,
  imageRect,
  repeats,
} from "@/src/capture/background-image";

const BOX = { w: 200, h: 100 };
const SQUARE = { w: 40, h: 40 };

describe(imageRect, () => {
  it("fits a contained image inside the box, centred", () => {
    // GIVEN a square image, contained in a 200×100 box at the centre
    const rect = imageRect("contain", "50% 50%", BOX, SQUARE);

    // WHEN reading where it is drawn

    // THEN it is 100×100, in the middle
    expect(rect).toStrictEqual({ x: 50, y: 0, w: 100, h: 100 });
  });

  it("covers the box, cropping the overflow", () => {
    // GIVEN a square image covering a 200×100 box from the top
    const rect = imageRect("cover", "50% 0%", BOX, SQUARE);

    // WHEN reading where it is drawn

    // THEN it is 200×200, its top at the box's top
    expect(rect).toStrictEqual({ x: 0, y: 0, w: 200, h: 200 });
  });

  it("keeps an auto-sized image at its own size, where the position puts it", () => {
    // GIVEN a 40px icon at the right, 10px from the edge, and 5px from the top
    const rect = imageRect("auto", "right 10px top 5px", BOX, SQUARE);

    // WHEN reading where it is drawn

    // THEN it sits 10px from the right edge and 5px down
    expect(rect).toStrictEqual({ x: 150, y: 5, w: 40, h: 40 });
  });

  it("reads the calc() form browsers report edge offsets in", () => {
    // GIVEN \`right 10px top 5px\` as getComputedStyle reports it
    const rect = imageRect("auto", "calc(100% - 10px) 5px", BOX, SQUARE);

    // WHEN reading where it is drawn

    // THEN it sits 10px from the right edge and 5px down
    expect(rect).toStrictEqual({ x: 150, y: 5, w: 40, h: 40 });
  });

  it("keeps the aspect ratio when only one side is given", () => {
    // GIVEN an image sized to 50% of the box's width
    const rect = imageRect("50% auto", "0% 0%", BOX, { w: 40, h: 20 });

    // WHEN reading its size
    const size = [rect.w, rect.h];

    // THEN it is 100 wide and half as tall
    expect(size).toStrictEqual([100, 50]);
  });

  it("fills the box with an image that has no size of its own", () => {
    // GIVEN an SVG without width or height
    const rect = imageRect("auto", "0% 0%", BOX, null);

    // WHEN reading where it is drawn

    // THEN it covers the box
    expect(rect).toStrictEqual({ x: 0, y: 0, w: 200, h: 100 });
  });
});

describe(cropTransform, () => {
  it("maps the image's place in the box onto the image", () => {
    // GIVEN an image drawn at (80, 30), 40×40, in a 200×100 box
    const transform = cropTransform({ x: 80, y: 30, w: 40, h: 40 }, BOX);

    // WHEN reading the transform

    // THEN the box's unit square is scaled 5× and 2.5× and shifted so the image's corner is at 0
    expect(
      transform.map((value) => Math.round(value * 1e9) / 1e9)
    ).toStrictEqual([5, 0, 0, 2.5, -2, -0.75]);
  });
});

describe(firstLayer, () => {
  it("takes the first of several background layers, keeping commas inside functions", () => {
    // GIVEN two layers, the first with commas inside a function
    const value = "calc(10px, 20px) 0%, 50% 50%";

    // WHEN taking the first
    const first = firstLayer(value);

    // THEN it is the whole first layer
    expect(first).toBe("calc(10px, 20px) 0%");
  });
});

describe(repeats, () => {
  it("tiles unless both directions are no-repeat", () => {
    // GIVEN computed background-repeat values
    const values = [
      "repeat",
      "no-repeat",
      "repeat-x",
      "space",
      "no-repeat no-repeat",
    ];

    // WHEN checking each
    const tiled = values.map(repeats);

    // THEN only no-repeat doesn't tile
    expect(tiled).toStrictEqual([true, false, true, true, false]);
  });
});
