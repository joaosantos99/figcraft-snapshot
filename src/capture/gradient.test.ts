import { describe, expect, it } from "@effect/vitest";

import {
  backgroundUrl,
  directionAngle,
  functionArguments,
  gradientPaint,
  hasGradient,
  parseStops,
  radialExtent,
  splitTopLevel,
} from "@/src/capture/gradient";
import type { ResolveColor } from "@/src/capture/gradient";
import type { Rgba } from "@/src/capture/model";
import {
  linearGradientTransform,
  radialGradientTransform,
} from "@/src/fig/geometry";

const COLORS = new Map<string, Rgba>([
  ["red", { r: 1, g: 0, b: 0, a: 1 }],
  ["lime", { r: 0, g: 1, b: 0, a: 1 }],
  ["blue", { r: 0, g: 0, b: 1, a: 1 }],
]);

// Resolves the three names above, as the canvas would.
const resolve: ResolveColor = (css) => COLORS.get(css) ?? null;

describe(functionArguments, () => {
  it("returns the arguments with nested parentheses kept", () => {
    // GIVEN a gradient with an rgb() stop
    const css = "linear-gradient(90deg, rgb(1, 2, 3), red)";

    // WHEN reading its arguments
    const args = functionArguments(css, "linear-gradient");

    // THEN the inner parentheses are part of them
    expect(args).toBe("90deg, rgb(1, 2, 3), red");
  });
});

describe(splitTopLevel, () => {
  it("splits at commas outside parentheses", () => {
    // GIVEN a list with commas inside a function
    const list = "90deg, rgb(1, 2, 3) 10%, red";

    // WHEN splitting it
    const parts = splitTopLevel(list);

    // THEN rgb() stays whole
    expect(parts).toStrictEqual(["90deg", "rgb(1, 2, 3) 10%", "red"]);
  });
});

describe(parseStops, () => {
  it("spreads stops without a position evenly and sorts them", () => {
    // GIVEN three stops, the last placed before the second
    const parts = ["red", "lime", "blue 25%"];

    // WHEN parsing them
    const stops = parseStops(parts, resolve);

    // THEN unplaced stops spread over 0 to 1 and all sort by position
    expect(stops?.map(({ position }) => position)).toStrictEqual([
      0, 0.25, 0.5,
    ]);
  });

  it("needs two colours it can resolve", () => {
    // GIVEN one known colour and one unknown
    const parts = ["red", "nonsense"];

    // WHEN parsing them
    const stops = parseStops(parts, resolve);

    // THEN there is no gradient
    expect(stops).toBeNull();
  });
});

describe(directionAngle, () => {
  it("turns `to` sides into degrees clockwise from the top", () => {
    // GIVEN the four sides and a direction that names none
    const directions = [
      "to top",
      "to right",
      "to bottom",
      "to left",
      "sideways",
    ];

    // WHEN reading their angles
    const angles = directions.map((direction) => directionAngle(direction));

    // THEN they are quarter turns, and anything else points down
    expect(angles).toStrictEqual([0, 90, 180, 270, 180]);
  });

  it("aims corners by the box's shape, as CSS does", () => {
    // GIVEN corners on a square box and on a box twice as wide as it is tall
    const square = directionAngle("to bottom right", 100, 100);
    const wide = directionAngle("to top right", 200, 100);

    // WHEN comparing them with the diagonal angles
    const rounded = [square, Math.round(wide * 100) / 100];

    // THEN the square's is 135° and the wide box's turns towards its long side
    expect(rounded).toStrictEqual([
      135,
      Math.round((Math.atan2(100, 200) * 180 * 100) / Math.PI) / 100,
    ]);
  });
});

describe(radialExtent, () => {
  it("places a circle at its position and sizes it to the farthest corner", () => {
    // GIVEN a circle at 30% 20% of a 200×100 box
    const extent = radialExtent("circle at 30% 20%", 200, 100);

    // WHEN reading its centre and radii
    const { centre, rx, ry } = extent;

    // THEN it is centred at (60, 20) and reaches the bottom-right corner
    expect([centre, rx, ry]).toStrictEqual([
      [60, 20],
      Math.hypot(140, 80),
      Math.hypot(140, 80),
    ]);
  });

  it("keeps the box's proportions for the default ellipse", () => {
    // GIVEN no shape at all on a 200×100 box
    const extent = radialExtent("", 200, 100);

    // WHEN reading its radii
    const radii = [extent.rx, extent.ry];

    // THEN the ellipse reaches the corners: each side's half times √2
    expect(radii).toStrictEqual([100 * Math.SQRT2, 50 * Math.SQRT2]);
  });

  it("takes explicit sizes", () => {
    // GIVEN an ellipse of 40% by 30px at the top left
    const extent = radialExtent("ellipse 40% 30px at left top", 200, 100);

    // WHEN reading it
    const read = [extent.centre, extent.rx, extent.ry];

    // THEN the radii are 80 and 30 from the corner
    expect(read).toStrictEqual([[0, 0], 80, 30]);
  });
});

describe(gradientPaint, () => {
  it("makes a linear gradient paint at the CSS angle for the box", () => {
    // GIVEN a 45° linear gradient on a 200×100 box
    const css = "linear-gradient(45deg, red, blue)";

    // WHEN making its paint
    const paint = gradientPaint(css, resolve, 200, 100);

    // THEN it is linear, with that angle's transform for that box
    expect(paint).toMatchObject({
      type: "GRADIENT_LINEAR",
      transform: linearGradientTransform(45, 200, 100),
    });
  });

  it("makes a radial gradient paint at its own centre", () => {
    // GIVEN a circle gradient at 30% 20%
    const css = "radial-gradient(circle at 30% 20%, red 0%, blue 100%)";

    // WHEN making its paint on a 200×100 box
    const paint = gradientPaint(css, resolve, 200, 100);

    // THEN it is radial, around that point
    const r = Math.hypot(140, 80);
    expect(paint).toMatchObject({
      type: "GRADIENT_RADIAL",
      transform: radialGradientTransform([60, 20], r, r, 200, 100),
    });
  });

  it("places stops given in pixels along the gradient line", () => {
    // GIVEN a gradient to the right on a 200px-wide box with a stop at 50px
    const css = "linear-gradient(to right, red 50px, blue)";

    // WHEN making its paint
    const paint = gradientPaint(css, resolve, 200, 100);

    // THEN the first stop is a quarter of the way along
    expect(paint).toMatchObject({
      stops: [{ position: 0.25 }, { position: 1 }],
    });
  });
});

describe(backgroundUrl, () => {
  it("reads a quoted or bare url()", () => {
    // GIVEN background images with and without quotes
    const images = ['url("a.png")', "url(b.png)", "none"];

    // WHEN reading their URLs
    const urls = images.map(backgroundUrl);

    // THEN quotes are dropped and none has no URL
    expect(urls).toStrictEqual(["a.png", "b.png", null]);
  });
});

describe(hasGradient, () => {
  it("is true for gradients only", () => {
    // GIVEN a gradient and an image
    const images = ["linear-gradient(red, blue)", 'url("a.png")'];

    // WHEN checking each for a gradient
    const found = images.map(hasGradient);

    // THEN only the first has one
    expect(found).toStrictEqual([true, false]);
  });
});
