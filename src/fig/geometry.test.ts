import { describe, expect, it } from "@effect/vitest";

import type { Affine, Point } from "@/src/fig/geometry";
import {
  IDENTITY,
  invertAffine,
  linearGradientTransform,
  radialGradientTransform,
} from "@/src/fig/geometry";

/** Rounded, with -0 as 0, so matrices compare by value. */
const tidy = (m: Affine): number[] =>
  m.map((value) => Math.round(value * 1e9) / 1e9 + 0);

describe(invertAffine, () => {
  it("undoes the matrix it inverts", () => {
    // GIVEN a matrix that scales, shears and moves
    const m: Affine = [2, 0.5, -1, 3, 10, -4];

    // WHEN inverting it twice
    const back = invertAffine(invertAffine(m));

    // THEN it is the matrix again
    expect(tidy(back)).toStrictEqual(tidy(m));
  });

  it("falls back to the identity for a matrix with no inverse", () => {
    // GIVEN a matrix that collapses everything onto a line
    const m: Affine = [1, 2, 2, 4, 0, 0];

    // WHEN inverting it
    const inverse = invertAffine(m);

    // THEN it is the identity
    expect(inverse).toStrictEqual(IDENTITY);
  });
});

/** Where `point` of the unit box lands in gradient space under paint transform `m`. */
const apply = ([a, b, c, d, e, f]: Affine, [x, y]: Point): Point => [
  Math.round((a * x + c * y + e) * 1e6) / 1e6 + 0,
  Math.round((b * x + d * y + f) * 1e6) / 1e6 + 0,
];

describe(linearGradientTransform, () => {
  it("runs a gradient to the right from the left edge to the right edge", () => {
    // GIVEN a 90° gradient on a 200×100 box
    const transform = linearGradientTransform(90, 200, 100);

    // WHEN placing the middle of the left and right edges on it
    const ends = [apply(transform, [0, 0.5])[0], apply(transform, [1, 0.5])[0]];

    // THEN they are its start and end
    expect(ends).toStrictEqual([0, 1]);
  });

  it("keeps the colour constant across the box, perpendicular to the gradient", () => {
    // GIVEN a gradient to the bottom on a 200×100 box
    const transform = linearGradientTransform(180, 200, 100);

    // WHEN placing the top corners and the bottom corners on it
    const positions = [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
    ].map(([x = 0, y = 0]) => apply(transform, [x, y])[0]);

    // THEN both top corners start it and both bottom corners end it
    expect(positions).toStrictEqual([0, 0, 1, 1]);
  });

  it("reaches the far corners of a non-square box at an angle, as CSS does", () => {
    // GIVEN a 135° gradient on a 238×120 card cover
    const transform = linearGradientTransform(135, 238, 120);

    // WHEN placing the top-left and bottom-right corners on it
    const ends = [apply(transform, [0, 0])[0], apply(transform, [1, 1])[0]];

    // THEN the first corner is its start and the far corner its end
    expect(ends).toStrictEqual([0, 1]);
  });
});

describe(radialGradientTransform, () => {
  it("puts the centre in the middle of the gradient and the radius at its edge", () => {
    // GIVEN a radial gradient at (60, 20) with radii 100 and 50 on a 200×100 box
    const transform = radialGradientTransform([60, 20], 100, 50, 200, 100);

    // WHEN placing its centre and the ends of its radii on it
    const points = [
      apply(transform, [0.3, 0.2]),
      apply(transform, [0.8, 0.2]),
      apply(transform, [0.3, 0.7]),
    ];

    // THEN the centre is (½, ½) and the radii reach half a box from it
    expect(points).toStrictEqual([
      [0.5, 0.5],
      [1, 0.5],
      [0.5, 1],
    ]);
  });
});
