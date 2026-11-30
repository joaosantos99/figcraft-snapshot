import { describe, expect, it } from "@effect/vitest";

import { snapNode } from "@/src/capture/model";
import type { Layout, TextStyle } from "@/src/capture/model";
import {
  scalePropertyScale,
  scaleTextLayer,
  scaledLayout,
  scaledStroke,
  transformScale,
} from "@/src/capture/zoom";

const TEXT: TextStyle = {
  chars: "Slack",
  paragraphs: 1,
  autoResize: "WIDTH_AND_HEIGHT",
  maxLines: 0,
  family: "Inter",
  style: "Regular",
  size: 22,
  lineHeight: { value: 34, units: "PIXELS" },
  letterSpacing: { value: 1, units: "PIXELS" },
  case: "ORIGINAL",
  decoration: "NONE",
  alignH: "LEFT",
  color: { r: 0, g: 0, b: 0, a: 1 },
  characterStyleIds: [],
  characterStyles: [],
};

describe(transformScale, () => {
  it("reads a 2D scale from its determinant", () => {
    // GIVEN a transform scaling by half
    // WHEN reading its scale
    // THEN it is a half
    expect(transformScale("matrix(0.5, 0, 0, 0.5, 10, 20)")).toBeCloseTo(0.5);
  });

  it("reads 1 for no transform", () => {
    // GIVEN no transform
    // WHEN reading its scale
    // THEN it is 1
    expect(transformScale("none")).toBe(1);
  });
});

describe(scalePropertyScale, () => {
  it("reads one value as both axes", () => {
    // GIVEN `scale: 0.5`
    // WHEN reading its scale
    // THEN it is a half
    expect(scalePropertyScale("0.5")).toBeCloseTo(0.5);
  });
});

describe(scaleTextLayer, () => {
  it("draws a zoomed element's font size, line height and spacing at its zoom", () => {
    // GIVEN a text layer whose computed style is 22px on a 34px line, in an element zoomed to 4/7
    const layer = snapNode({ kind: "TEXT", text: TEXT });

    // WHEN drawing it at that zoom
    scaleTextLayer(layer, 4 / 7);

    // THEN its lengths are 4/7 of the computed ones
    expect([
      layer.text?.size,
      layer.text?.lineHeight.value,
      layer.text?.letterSpacing.value,
    ]).toStrictEqual([88 / 7, 136 / 7, 4 / 7]);
  });
});

describe(scaledLayout, () => {
  it("draws a grid's padding, gaps and tracks at its scale", () => {
    // GIVEN a grid with two 100px columns, 10px gaps and 20px padding
    const grid: Layout = {
      mode: "GRID",
      gap: 10,
      crossGap: 10,
      padding: [20, 20, 20, 20],
      cols: [100, 100],
      rows: [50],
    };

    // WHEN drawing it at half size
    // THEN every length halves
    expect(scaledLayout(grid, 0.5)).toStrictEqual({
      mode: "GRID",
      gap: 5,
      crossGap: 5,
      padding: [10, 10, 10, 10],
      cols: [50, 50],
      rows: [25],
    });
  });
});

describe(scaledStroke, () => {
  it("draws each side's border width at its scale", () => {
    // GIVEN a 2px bottom border
    const stroke = {
      color: { r: 0, g: 0, b: 0, a: 1 },
      weight: 2,
      independent: true,
      weights: [0, 0, 2, 0] as const,
    };

    // WHEN drawing it at half size
    // THEN it is 1px
    expect(scaledStroke(stroke, 0.5)).toMatchObject({
      weight: 1,
      weights: [0, 0, 1, 0],
    });
  });
});
