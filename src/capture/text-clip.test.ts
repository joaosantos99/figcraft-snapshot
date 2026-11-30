import { describe, expect, it } from "@effect/vitest";

import { snapNode } from "@/src/capture/model";
import type { Paint, TextStyle } from "@/src/capture/model";
import { clipsToText, fillTextWith, paintInBox } from "@/src/capture/text-clip";

const GRADIENT: Paint = {
  type: "GRADIENT_LINEAR",
  stops: [
    { color: { r: 1, g: 0, b: 0, a: 1 }, position: 0 },
    { color: { r: 0, g: 0, b: 1, a: 1 }, position: 1 },
  ],
  transform: [1, 0, 0, 1, 0, 0],
  opacity: 1,
};

const TEXT: TextStyle = {
  chars: "Hello",
  paragraphs: 1,
  autoResize: "WIDTH_AND_HEIGHT",
  maxLines: 0,
  family: "Inter",
  style: "Regular",
  size: 14,
  lineHeight: { value: 100, units: "PERCENT" },
  letterSpacing: { value: 0, units: "PIXELS" },
  case: "ORIGINAL",
  decoration: "NONE",
  alignH: "LEFT",
  color: { r: 0, g: 0, b: 0, a: 0 },
  characterStyleIds: [],
  characterStyles: [],
};

describe(clipsToText, () => {
  it("finds the prefixed text clip gradient headings use", () => {
    // GIVEN a style clipped to its text through the prefixed property only
    const style = {
      backgroundClip: "border-box",
      webkitBackgroundClip: "text",
    };

    // WHEN asking whether it clips to its text
    // THEN it does
    expect(clipsToText(style)).toBeTruthy();
  });

  it("leaves a border-box background alone", () => {
    // GIVEN a style with the default clip
    const style = { backgroundClip: "border-box" };

    // WHEN asking whether it clips to its text
    // THEN it doesn't
    expect(clipsToText(style)).toBeFalsy();
  });
});

describe(paintInBox, () => {
  it("maps a gradient on the element's box onto a layer inside it", () => {
    // GIVEN a gradient across a 200×100 element, and a layer on its right half
    const box = { x: 100, y: 0, w: 100, h: 100 };

    // WHEN redrawing the gradient on that layer
    const paint = paintInBox(GRADIENT, box, { w: 200, h: 100 });

    // THEN the layer's unit box starts halfway along the gradient and spans half of it
    expect(paint).toMatchObject({ transform: [0.5, 0, 0, 1, 0.5, 0] });
  });

  it("keeps a solid paint as it is", () => {
    // GIVEN a solid paint
    const solid: Paint = {
      type: "SOLID",
      color: { r: 1, g: 1, b: 1, a: 1 },
      opacity: 1,
    };

    // WHEN redrawing it on a layer inside the element
    // THEN it is unchanged
    expect(
      paintInBox(solid, { x: 5, y: 5, w: 10, h: 10 }, { w: 20, h: 20 })
    ).toBe(solid);
  });
});

describe(fillTextWith, () => {
  it("fills transparent text with the element's background, through nested frames", () => {
    // GIVEN transparent text 10px into a frame 20px into the clipping element
    const text = snapNode({
      kind: "TEXT",
      x: 10,
      y: 0,
      w: 50,
      h: 20,
      text: TEXT,
    });

    const frame = snapNode({ x: 20, y: 0, w: 100, h: 20, children: [text] });

    // WHEN filling the element's text with its gradient
    fillTextWith([frame], [GRADIENT], { w: 100, h: 20 });

    // THEN the text holds the gradient, mapped from 30px in
    expect(text.fills).toStrictEqual([
      { ...GRADIENT, transform: [0.5, 0, 0, 1, 0.3, 0] },
    ]);
  });

  it("leaves text with a visible fill painting over the background", () => {
    // GIVEN black text inside the clipping element
    const text = snapNode({
      kind: "TEXT",
      w: 50,
      h: 20,
      text: { ...TEXT, color: { r: 0, g: 0, b: 0, a: 1 } },
    });

    // WHEN filling the element's text with its gradient
    fillTextWith([text], [GRADIENT], { w: 100, h: 20 });

    // THEN the text keeps its own colour
    expect(text.fills).toStrictEqual([]);
  });
});
