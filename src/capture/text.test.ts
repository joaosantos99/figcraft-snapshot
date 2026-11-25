import { describe, expect, it } from "@effect/vitest";

import { snapNode } from "@/src/capture/model";
import { lineCount, textElementLayer } from "@/src/capture/text";

const run = (name: string, y: number) =>
  snapNode({ kind: "TEXT", name, x: 2, y, w: 60, h: 20 });

describe(textElementLayer, () => {
  it("makes an element with one run that text layer, placed in the element's parent", () => {
    // GIVEN a text element at (10, 30) holding one run
    const element = snapNode({
      kind: "TEXT",
      name: "title",
      x: 10,
      y: 30,
      children: [run("Hello", 4)],
    });

    // WHEN settling its layer
    const layer = textElementLayer(element);

    // THEN it is the run, named after the element and moved by its offset
    expect(layer).toMatchObject({
      kind: "TEXT",
      name: "title",
      x: 12,
      y: 34,
      children: [],
    });
  });

  it("gives the text layer the element's opacity, positioning and paint order", () => {
    // GIVEN a half-opaque, absolutely positioned text element raised by its z-index
    const element = snapNode({
      kind: "TEXT",
      name: "badge",
      opacity: 0.5,
      positioned: true,
      paintOrder: 2.5,
      children: [run("New", 0)],
    });

    // WHEN settling its layer
    const layer = textElementLayer(element);

    // THEN the text layer keeps all three
    expect(layer).toMatchObject({
      name: "badge",
      opacity: 0.5,
      positioned: true,
      paintOrder: 2.5,
    });
  });

  it("keeps a frame around text the element clips", () => {
    // GIVEN a clipping text element shorter than its one run
    const element = snapNode({
      kind: "TEXT",
      name: "clamped",
      w: 100,
      h: 10,
      clip: true,
      children: [run("Long text", 0)],
    });

    // WHEN settling its layer
    const layer = textElementLayer(element);

    // THEN a clipping frame holds the run
    expect([layer?.kind, layer?.clip, layer?.children.length]).toStrictEqual([
      "FRAME",
      true,
      1,
    ]);
  });

  it("drops the frame of a clipping element whose text fits", () => {
    // GIVEN a clipping text element taller than its one run
    const element = snapNode({
      kind: "TEXT",
      name: "fits",
      w: 100,
      h: 40,
      clip: true,
      children: [run("Short", 0)],
    });

    // WHEN settling its layer
    const layer = textElementLayer(element);

    // THEN the run is the layer
    expect(layer?.kind).toBe("TEXT");
  });

  it("holds several runs in a frame, since text layers can't have children", () => {
    // GIVEN a text element whose lines are split by a <br>
    const element = snapNode({
      kind: "TEXT",
      name: "two",
      children: [run("Line one", 0), run("Line two", 20)],
    });

    // WHEN settling its layer
    const layer = textElementLayer(element);

    // THEN it is a frame keeping both lines
    expect([
      layer?.kind,
      layer?.children.map(({ name }) => name),
    ]).toStrictEqual(["FRAME", ["Line one", "Line two"]]);
  });

  it("drops an element whose text wasn't laid out", () => {
    // GIVEN a text element with no runs
    const element = snapNode({ kind: "TEXT", name: "empty" });

    // WHEN settling its layer
    const layer = textElementLayer(element);

    // THEN there is no layer
    expect(layer).toBeNull();
  });
});

describe(lineCount, () => {
  it("counts line boxes by their top, rounded", () => {
    // GIVEN three fragments: two on the first line (a font change splits it) and one below
    const rects = [{ top: 10.2 }, { top: 9.8 }, { top: 30 }];

    // WHEN counting the lines
    const lines = lineCount(rects);

    // THEN there are two
    expect(lines).toBe(2);
  });
});
