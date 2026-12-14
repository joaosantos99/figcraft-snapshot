import { describe, expect, it } from "@effect/vitest";

import {
  backgroundLayers,
  cropTransform,
  gradientOnBox,
  imageRect,
  layerAt,
  objectFitSize,
  repeats,
} from "@/src/capture/background-image";
import type { Paint } from "@/src/capture/model";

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

  it("keeps the axes of a four-token position whose vertical pair comes first", () => {
    // GIVEN a 40px icon at `top 20px left 10px`, where the vertical pair leads
    const rect = imageRect("auto", "top 20px left 10px", BOX, SQUARE);

    // WHEN reading where it is drawn

    // THEN 20px is down and 10px across, not the other way round
    expect(rect).toStrictEqual({ x: 10, y: 20, w: 40, h: 40 });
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

describe(layerAt, () => {
  it("takes one of several background layers, keeping commas inside functions", () => {
    // GIVEN two layers, the first with commas inside a function
    const value = "calc(10px, 20px) 0%, 50% 50%";

    // WHEN taking each
    const layers = [layerAt(value, 0), layerAt(value, 1)];

    // THEN each is a whole layer
    expect(layers).toStrictEqual(["calc(10px, 20px) 0%", "50% 50%"]);
  });

  it("repeats a list shorter than the images", () => {
    // GIVEN one size for two images
    const value = "10px auto";

    // WHEN taking the second layer's
    const second = layerAt(value, 1);

    // THEN the list repeats
    expect(second).toBe("10px auto");
  });
});

describe(backgroundLayers, () => {
  it("splits an image list into its layers", () => {
    // GIVEN an image over a gradient
    const value =
      'url("triangle.svg"), linear-gradient(rgba(0, 0, 0, 0), rgba(0, 0, 0, 0))';

    // WHEN splitting it
    const layers = backgroundLayers(value);

    // THEN each image is a layer, topmost first
    expect(layers).toStrictEqual([
      'url("triangle.svg")',
      "linear-gradient(rgba(0, 0, 0, 0), rgba(0, 0, 0, 0))",
    ]);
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

describe(gradientOnBox, () => {
  const GLOW: Paint = {
    type: "GRADIENT_RADIAL",
    stops: [
      { color: { r: 1, g: 0.6, b: 0, a: 0.85 }, position: 0 },
      { color: { r: 0.4, g: 0.4, b: 1, a: 0 }, position: 1 },
    ],
    transform: [1, 0, 0, 1, 0, 0],
    opacity: 1,
  };

  it("leaves out a glow waiting off the box until hover", () => {
    // GIVEN a 350px glow tile placed 350px left of a 177×50 button, not repeating
    const tile = { x: -350, y: -150, w: 350, h: 350 };

    // WHEN mapping it onto the button
    // THEN nothing paints
    expect(gradientOnBox(GLOW, tile, { w: 177, h: 50 }, false)).toBeNull();
  });

  it("maps a gradient twice the box's width, shifted left, onto the box", () => {
    // GIVEN a 200×50 tile placed 100px left of a 100×50 box
    const tile = { x: -100, y: 0, w: 200, h: 50 };

    // WHEN mapping it onto the box
    // THEN the box shows the tile's right half
    expect(gradientOnBox(GLOW, tile, { w: 100, h: 50 }, false)).toMatchObject({
      transform: [0.5, 0, 0, 1, 0.5, 0],
    });
  });
});

describe(objectFitSize, () => {
  it("shrinks a scale-down logo larger than its box like contain, placed by object-position", () => {
    // GIVEN a 484×480 logo in a 346×48 box, scaled down and placed at its left
    const box = { w: 346, h: 48 };
    const natural = { w: 484, h: 480 };

    // WHEN drawing it the way object-fit does
    const rect = imageRect(
      objectFitSize("scale-down", natural, box),
      "0% 50%",
      box,
      natural
    );

    // THEN it fits the box's height, at its left edge
    expect(rect).toMatchObject({ x: 0, y: 0, h: 48 });
  });

  it("keeps a scale-down icon smaller than its box at its own size", () => {
    // GIVEN a 24×24 icon in a 100×100 box
    // WHEN reading the size object-fit draws it at
    // THEN it is its own size
    expect(
      objectFitSize("scale-down", { w: 24, h: 24 }, { w: 100, h: 100 })
    ).toBe("auto");
  });
});
