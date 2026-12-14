import { describe, expect, it } from "vitest";

import {
  applyAffine,
  boundsOf,
  compose,
  parsePath,
  parseTransform,
  elementPath,
  transformSubpaths,
} from "@/src/capture/svg-geometry";
import type { Cubic, Subpath } from "@/src/capture/svg-geometry";

// The item at `index`, failing the test when there is none.
const item = <T>(list: readonly T[] | null | undefined, index: number) => {
  const value = list?.at(index);

  if (value === undefined) {
    throw new Error(`nothing at ${index}`);
  }

  return value;
};

// The first subpath, failing the test when the parse gave none.
const firstOf = (subs: Subpath[] | null) => item(subs, 0);

describe(parsePath, () => {
  it("reads a line as one straight cubic in one open subpath", () => {
    // GIVEN a path that draws one line
    // WHEN it is parsed
    const subs = parsePath("M 1 2 L 5 6");
    // THEN there is one open subpath whose single cubic is straight
    expect(subs).toStrictEqual([
      {
        start: [1, 2],
        cubics: [{ c1: [5, 6], c2: [5, 6], to: [5, 6] }],
        closed: false,
      },
    ]);
  });

  it("reads numbers run together and relative moves", () => {
    // GIVEN path data with no separators and a lowercase relative command
    // WHEN it is parsed
    const subs = parsePath("M1.5.5l2 2-1 1");
    // THEN the mixed decimals split right and the relative points add up
    expect(firstOf(subs).start).toStrictEqual([1.5, 0.5]);
    expect(firstOf(subs).cubics.map((c) => c.to)).toStrictEqual([
      [3.5, 2.5],
      [2.5, 3.5],
    ]);
  });

  it("closes a subpath on Z and starts the next where that one began", () => {
    // GIVEN a triangle closed by Z followed by another line
    // WHEN it is parsed
    const subs = parsePath("M0 0 L10 0 L10 10 Z L20 20");
    // THEN the first subpath is closed and the second starts at its beginning
    expect(subs).toHaveLength(2);
    expect(item(subs, 0).closed).toBeTruthy();
    expect(item(subs, 1).start).toStrictEqual([0, 0]);
    expect(item(subs, 1).closed).toBeFalsy();
  });

  it("reflects the S command's first control from the last cubic", () => {
    // GIVEN a cubic then an S whose reflection follows
    // WHEN it is parsed
    const subs = parsePath("M0 0 C1 1 2 1 3 0 S6 4 6 0");
    // THEN the S's first control mirrors (2 1) across (3 0)
    const cubic: Cubic = item(firstOf(subs).cubics, 1);
    expect(cubic.c1).toStrictEqual([4, -1]);
  });

  it("turns a quadratic into one cubic through the same ends", () => {
    // GIVEN a quadratic curve
    // WHEN it is parsed
    const subs = parsePath("M0 0 Q4 4 8 0");
    // THEN one cubic keeps its ends and controls at thirds toward the control point
    expect(firstOf(subs).cubics).toHaveLength(1);
    const cubic: Cubic = item(firstOf(subs).cubics, 0);
    expect(cubic.to).toStrictEqual([8, 0]);
    expect(cubic.c1[0]).toBeCloseTo(8 / 3);
    expect(cubic.c1[1]).toBeCloseTo(8 / 3);
  });

  it("splits an arc into cubics that hit its endpoints", () => {
    // GIVEN a half-circle arc from (0 10) to (20 10)
    // WHEN it is parsed
    const subs = parsePath("M0 10 A10 10 0 0 1 20 10");
    // THEN more than one cubic spans it and the last ends where the arc does
    const sub = firstOf(subs);
    expect(sub.cubics.length).toBeGreaterThan(1);
    const last = item(sub.cubics, -1);
    expect(last.to[0]).toBeCloseTo(20);
    expect(last.to[1]).toBeCloseTo(10);
  });

  it("bends a quarter arc around its own centre", () => {
    // GIVEN a quarter circle of radius 10 around the origin, from (10 0) to (0 10)
    // WHEN it is parsed
    const subs = parsePath("M10 0A10 10 0 0 1 0 10");
    // THEN one cubic spans it with the controls of a circle's quarter
    const sub = firstOf(subs);
    expect(sub.cubics).toHaveLength(1);
    const cubic = item(sub.cubics, 0);
    const kappa = 10 * (4 / 3) * Math.tan(Math.PI / 8);

    const rounded = [cubic.c1, cubic.c2, cubic.to].map((p) =>
      p.map((v) => Math.round(v * 1000) / 1000)
    );

    const k = Math.round(kappa * 1000) / 1000;
    expect(rounded).toStrictEqual([
      [10, k],
      [k, 10],
      [0, 10],
    ]);
  });

  it("reads arc flags that run into the numbers after them", () => {
    // GIVEN lucide's book-open arc, its flags and endpoint written as `0022 17`
    // WHEN it is parsed
    const subs = parsePath("M20 19A2 2 0 0022 17V5");
    // THEN the arc ends at (22 17) and the vertical line after it is kept
    const sub = firstOf(subs);
    const last = item(sub.cubics, -1);
    expect(last.to).toStrictEqual([22, 5]);
    const arcEnd = item(sub.cubics, -2);
    expect(arcEnd.to[0]).toBeCloseTo(22);
    expect(arcEnd.to[1]).toBeCloseTo(17);
  });

  it("reads a set flag joined to a decimal", () => {
    // GIVEN a sweeping arc whose flags and endpoint are written `011.5 0`
    // WHEN it is parsed
    const subs = parsePath("M0 0a1 1 0 011.5 0");
    // THEN the arc ends 1.5 to the right
    const last = item(firstOf(subs).cubics, -1);
    expect(last.to[0]).toBeCloseTo(1.5);
    expect(last.to[1]).toBeCloseTo(0);
  });

  it("gives up on malformed data so the caller rasterizes", () => {
    // GIVEN a path missing the numbers its command needs
    // WHEN it is parsed
    // THEN the result is null
    expect(parsePath("M0 0 L")).toBeNull();
  });
});

describe(elementPath, () => {
  it("reads a circle as four cubics closed around its centre", () => {
    // GIVEN a circle of radius 10 at (20, 30)
    // WHEN it becomes subpaths
    const subs = elementPath(
      "circle",
      (name) => ({ cx: "20", cy: "30", r: "10" })[name] ?? null
    );

    // THEN one closed subpath of four cubics starts at its right
    expect(subs).toHaveLength(1);
    expect(firstOf(subs).closed).toBeTruthy();
    expect(firstOf(subs).cubics).toHaveLength(4);
    expect(firstOf(subs).start).toStrictEqual([30, 30]);
  });

  it("reads a plain rect as its four edges closed", () => {
    // GIVEN a rect with no corner radius
    // WHEN it becomes subpaths
    const subs = elementPath(
      "rect",
      (name) => ({ x: "0", y: "0", width: "20", height: "10" })[name] ?? null
    );

    // THEN four edges hold it as one closed subpath, over a real area
    expect(firstOf(subs).cubics).toHaveLength(4);
    expect(boundsOf(subs ?? [])).toStrictEqual({ x: 0, y: 0, w: 20, h: 10 });
  });

  it("reads a rect with rounded corners as edges and quarter ovals", () => {
    // GIVEN a rect with a corner radius
    // WHEN it becomes subpaths
    const subs = elementPath(
      "rect",
      (name) =>
        ({ x: "0", y: "0", width: "20", height: "10", rx: "4" })[name] ?? null
    );

    // THEN eight cubics round it: four edges and four corners
    expect(firstOf(subs).cubics).toHaveLength(8);
    expect(boundsOf(subs ?? [])).toStrictEqual({ x: 0, y: 0, w: 20, h: 10 });
  });

  it("reads a rect with only one corner radius without a diagonal across it", () => {
    // GIVEN a rect whose rx is set and ry explicitly 0, which SVG does not default
    // WHEN it becomes subpaths
    const subs = elementPath(
      "rect",
      (name) =>
        ({ x: "0", y: "0", width: "20", height: "10", rx: "4", ry: "0" })[
          name
        ] ?? null
    );

    // THEN four edges and four corners (the flat ones degenerate to lines) hold it, so the right
    // and left sides run along their edges, never across the shape
    expect(firstOf(subs).cubics).toHaveLength(8);
    expect(boundsOf(subs ?? [])).toStrictEqual({ x: 0, y: 0, w: 20, h: 10 });
  });

  it("reads a polygon as closed and a polyline as open", () => {
    // GIVEN a polygon and a polyline of the same points
    // WHEN both become subpaths
    const points = "0 0 10 0 10 10";

    const pointAttrs = (name: string) => (name === "points" ? points : null);

    // THEN only the polygon closes
    expect(firstOf(elementPath("polygon", pointAttrs)).closed).toBeTruthy();
    expect(firstOf(elementPath("polyline", pointAttrs)).closed).toBeFalsy();
  });
});

describe(parseTransform, () => {
  it("composes a transform list left to right", () => {
    // GIVEN translate then scale, which the scale feels first
    // WHEN the attribute is parsed and a point run through it
    const m = parseTransform("translate(10 20) scale(2)");
    // THEN the point scales away from the translation
    expect(applyAffine(m, [1, 1])).toStrictEqual([12, 22]);
  });

  it("turns a rotation about a centre into one affine", () => {
    // GIVEN a 90° rotation about (10, 0)
    // WHEN it is parsed
    const m = parseTransform("rotate(90 10 0)");
    // THEN the centre stays and a point to its right goes below it (y is down)
    expect(applyAffine(m, [10, 0])[0]).toBeCloseTo(10);
    expect(applyAffine(m, [10, 0])[1]).toBeCloseTo(0);
    expect(applyAffine(m, [20, 0])[0]).toBeCloseTo(10);
    expect(applyAffine(m, [20, 0])[1]).toBeCloseTo(10);
  });

  it("leaves an empty or unknown transform at the identity", () => {
    // GIVEN no attribute and a garbage one
    // WHEN both parse
    // THEN both are the identity
    expect(parseTransform(null)).toStrictEqual([1, 0, 0, 1, 0, 0]);
    expect(parseTransform("nonsense(3)")).toStrictEqual([1, 0, 0, 1, 0, 0]);
  });
});

describe(transformSubpaths, () => {
  it("carries cubics through the affine, controls along", () => {
    // GIVEN a curve and a translate
    // WHEN the subpaths transform
    const subs = transformSubpaths(
      [
        {
          start: [0, 0],
          cubics: [{ c1: [1, 1], c2: [2, 1], to: [3, 0] }],
          closed: false,
        },
      ],
      compose([1, 0, 0, 1, 10, 5], [1, 0, 0, 1, 0, 0])
    );

    // THEN every point moves by the translation
    const sub = item(subs, 0);
    expect(sub.start).toStrictEqual([10, 5]);
    expect(item(sub.cubics, 0).to).toStrictEqual([13, 5]);
    expect(item(sub.cubics, 0).c1).toStrictEqual([11, 6]);
  });
});

describe(boundsOf, () => {
  it("measures a curve's true extent, past its control points' hull", () => {
    // GIVEN a cubic that bulges to y = 2.25 though no control sits below y = 3's chord
    // WHEN its bounds are measured
    const box = boundsOf([
      {
        start: [0, 0],
        cubics: [{ c1: [1, 3], c2: [2, 3], to: [3, 0] }],
        closed: false,
      },
    ]);

    // THEN the bounds reach the curve's own extreme
    expect(box.x).toBe(0);
    expect(box.w).toBeCloseTo(3);
    expect(box.h).toBeCloseTo(2.25);
  });
});
