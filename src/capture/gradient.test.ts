import { describe, expect, it } from "@effect/vitest";

import {
  backgroundUrl,
  centreOf,
  directionAngle,
  functionArguments,
  gradientPaint,
  parseStops,
  radialExtent,
  splitTopLevel,
} from "@/src/capture/gradient";
import type { ResolveColor } from "@/src/capture/gradient";
import type { Rgba } from "@/src/capture/model";
import {
  conicGradientTransform,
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

// White for `white`, transparent black for anything else.
const whiteOrClear = (css: string) =>
  css === "white" ? { r: 1, g: 1, b: 1, a: 1 } : { r: 0, g: 0, b: 0, a: 0 };

describe(functionArguments, () => {
  it("returns the arguments with nested parentheses kept", () => {
    // GIVEN a gradient with an rgb() stop
    const css = "linear-gradient(90deg, rgb(1, 2, 3), red)";

    // WHEN reading its arguments
    const args = functionArguments(css, "linear-gradient");

    // THEN the inner parentheses are part of them
    expect(args).toBe("90deg, rgb(1, 2, 3), red");
  });

  it("reads a plain gradient past a repeating one of the same kind", () => {
    // GIVEN a repeating gradient first and a plain one after it
    const css =
      "repeating-linear-gradient(45deg, red, blue), linear-gradient(red, blue)";

    // WHEN reading the plain kind's arguments
    const args = functionArguments(css, "linear-gradient");

    // THEN the repeating one's arguments are not them
    expect(args).toBe("red, blue");
  });

  it("finds nothing for a name that only occurs inside a repeating one", () => {
    // GIVEN only a repeating gradient
    const css = "repeating-radial-gradient(circle, red, blue)";

    // WHEN reading the plain radial gradient's arguments
    const args = functionArguments(css, "radial-gradient");

    // THEN there are none: a repeating gradient is not one the paint can hold
    expect(args).toBeNull();
  });
});

describe(centreOf, () => {
  it("places keyword and offset pairs on their own axes, in either order", () => {
    // GIVEN positions whose vertical pair comes first, and whose horizontal one does
    const positions = ["top 20px left 10px", "right 5px top 10px"];

    // WHEN reading their centres on a 200×100 box
    const centres = positions.map((position) =>
      centreOf(position.split(" "), 200, 100)
    );

    // THEN each offset counts from the edge its keyword names, on that keyword's axis
    expect(centres).toStrictEqual([
      [10, 20],
      [195, 10],
    ]);
  });

  it("reads a keyword without an offset as its edge or centre", () => {
    // GIVEN one keyword per axis, without offsets
    const centre = centreOf("top right".split(" "), 200, 100);

    // THEN the point sits at the top-right corner
    expect(centre).toStrictEqual([200, 0]);
  });

  it("reads bare lengths and percentages along the axes in order", () => {
    // GIVEN two plain values
    const centre = centreOf(["25%", "75%"], 200, 100);

    // THEN the first is across, the second down
    expect(centre).toStrictEqual([50, 75]);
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
  it("spreads stops without a position evenly between their neighbours", () => {
    // GIVEN three stops, only the last placed, at 25%
    const parts = ["red", "lime", "blue 25%"];

    // WHEN parsing them
    const stops = parseStops(parts, resolve);

    // THEN the first starts at 0 and the unplaced one sits halfway to the last, in page order
    expect(stops?.map(({ position }) => position)).toStrictEqual([
      0, 0.125, 0.25,
    ]);
  });

  it("moves a stop placed before an earlier one up to it", () => {
    // GIVEN the hard edge pages write as `grey 2px, transparent 1px` on a 10px line
    const parts = ["red 0px", "red 2px", "blue 1px", "blue 10px"];

    // WHEN parsing them
    const stops = parseStops(parts, resolve, 10);

    // THEN the third stop moves up to the second's position
    expect(stops?.map(({ position }) => position)).toStrictEqual([
      0, 0.2, 0.2, 1,
    ]);
  });

  it("keeps a transparent stop, in its neighbour's colour", () => {
    // GIVEN white fading to transparent black, as browsers report `transparent`
    // WHEN parsing the stops
    const stops = parseStops(["white", "rgba(0, 0, 0, 0)"], whiteOrClear);

    // THEN the fade ends in white at no opacity, not black
    expect(stops?.at(1)?.color).toStrictEqual({ r: 1, g: 1, b: 1, a: 0 });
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

  it("makes a conic gradient paint from its angle around its centre", () => {
    // GIVEN a conic gradient from 45deg at 25% 75%
    const css = "conic-gradient(from 45deg at 25% 75%, red, blue)";

    // WHEN making its paint on a 200×100 box
    const paint = gradientPaint(css, resolve, 200, 100);

    // THEN it is angular, swept from that angle around that point
    expect(paint).toMatchObject({
      type: "GRADIENT_ANGULAR",
      stops: [{ position: 0 }, { position: 1 }],
      transform: conicGradientTransform([50, 75], 45, 200, 100),
    });
  });

  it("places a conic gradient's stops by their angle", () => {
    // GIVEN a pie chart's stops at a quarter and half a turn
    const css = "conic-gradient(red 90deg, lime 0.5turn, blue)";

    // WHEN making its paint
    const paint = gradientPaint(css, resolve, 100, 100);

    // THEN each stop sits at its share of the turn
    expect(paint).toMatchObject({
      stops: [{ position: 0.25 }, { position: 0.5 }, { position: 1 }],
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

  it("reads an inline SVG whose markup holds quotes", () => {
    // GIVEN data URIs as Chrome serializes them, with quotes of both kinds inside
    const images = [
      String.raw`url("data:image/svg+xml;utf8,<svg xmlns=\"http://www.w3.org/2000/svg\"><path d=\"M0 0\"/></svg>")`,
      `url("data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg'%3e%3c/svg%3e")`,
    ];

    // WHEN reading their URLs
    const urls = images.map(backgroundUrl);

    // THEN each is whole, its escapes undone
    expect(urls).toStrictEqual([
      'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0"/></svg>',
      "data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg'%3e%3c/svg%3e",
    ]);
  });
});
