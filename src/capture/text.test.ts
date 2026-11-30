// @vitest-environment happy-dom
import { describe, expect, it, vi } from "@effect/vitest";

import { snapNode } from "@/src/capture/model";
import type { SnapNode } from "@/src/capture/model";
import type {
  CharacterStyleSource,
  ControlBoxStyle,
  EllipsisStyle,
} from "@/src/capture/text";
import {
  characterStyleOf,
  controlRun,
  controlText,
  controlTextStyle,
  ellipsize,
  lineCount,
  textElementLayer,
} from "@/src/capture/text";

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

const ELLIPSIS: EllipsisStyle = {
  textOverflow: "ellipsis",
  overflowX: "hidden",
  direction: "ltr",
  paddingRight: "4px",
  borderRightWidth: "0px",
};

const lineOf = (w: number) =>
  snapNode({
    kind: "TEXT",
    name: "line",
    x: 4,
    y: 0,
    w,
    h: 20,
    text: {
      chars: "fix: export blend modes, ring shadows and more",
      paragraphs: 1,
      autoResize: "WIDTH_AND_HEIGHT",
      maxLines: 0,
      family: "Inter",
      style: "Regular",
      size: 14,
      lineHeight: { value: 20, units: "PIXELS" },
      letterSpacing: { value: 0, units: "PIXELS" },
      case: "ORIGINAL",
      decoration: "NONE",
      alignH: "LEFT",
      color: { r: 0, g: 0, b: 0, a: 1 },
      characterStyleIds: [],
      characterStyles: [],
    },
  });

const cell = (line: SnapNode) =>
  snapNode({
    kind: "TEXT",
    name: "message",
    w: 200,
    h: 20,
    clip: true,
    children: [line],
  });

describe(ellipsize, () => {
  it("cuts a line that runs past the content edge there, kept to one line", () => {
    // GIVEN a 200px element with 4px right padding whose line, from x 4, runs 300px
    const element = cell(lineOf(300));

    // WHEN ending its text in an ellipsis
    ellipsize(element, ELLIPSIS, 1);

    // THEN the line ends at the content edge, one line long
    const [line] = element.children;
    expect([
      line?.w,
      line?.text?.autoResize,
      line?.text?.maxLines,
    ]).toStrictEqual([192, "HEIGHT", 1]);
  });

  it("leaves a line that fits as it is", () => {
    // GIVEN an element whose line ends before its content edge
    const element = cell(lineOf(120));

    // WHEN ending its text in an ellipsis
    ellipsize(element, ELLIPSIS, 1);

    // THEN the line keeps its width and has no line limit
    const [line] = element.children;
    expect([line?.w, line?.text?.maxLines]).toStrictEqual([120, 0]);
  });

  it("leaves text alone without text-overflow: ellipsis", () => {
    // GIVEN an element that clips its overflow without an ellipsis
    const element = cell(lineOf(300));

    // WHEN ending its text in an ellipsis
    ellipsize(element, { ...ELLIPSIS, textOverflow: "clip" }, 1);

    // THEN the line keeps its width and has no line limit
    const [line] = element.children;
    expect([line?.w, line?.text?.maxLines]).toStrictEqual([300, 0]);
  });

  it("makes the cut element a text layer instead of a clipping frame", () => {
    // GIVEN a clipping element whose line runs past it
    const element = cell(lineOf(300));

    // WHEN ending its text in an ellipsis and settling its layer
    ellipsize(element, ELLIPSIS, 1);
    const layer = textElementLayer(element);

    // THEN the line is the layer
    expect(layer?.kind).toBe("TEXT");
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

describe(controlRun, () => {
  const inputStyle: ControlBoxStyle = {
    borderTopWidth: "1px",
    borderBottomWidth: "1px",
    borderLeftWidth: "1px",
    paddingTop: "0px",
    paddingBottom: "0px",
    paddingLeft: "8px",
    fontSize: "14px",
    lineHeight: "20px",
  };

  it("centres a single line in the content box, inside the border", () => {
    // GIVEN a 32px-tall input with a 1px border and 20px lines
    const input = document.createElement("input");

    // WHEN placing its text
    const { box } = controlRun(
      input,
      inputStyle,
      { width: 200, height: 32 },
      "Go to file"
    );

    // THEN the line sits in the middle of the 30px content box, past the border and padding
    expect(box).toStrictEqual({ x: 9, y: 6, w: 191, h: 20 });
  });

  it("starts a textarea's text at the top of its content box", () => {
    // GIVEN a 100px-tall textarea with the same border and padding
    const textarea = document.createElement("textarea");

    // WHEN placing its text
    const { box, wraps } = controlRun(
      textarea,
      inputStyle,
      { width: 200, height: 100 },
      "Notes"
    );

    // THEN it fills the content box from the top, and wraps
    expect({ box, wraps }).toStrictEqual({
      box: { x: 9, y: 1, w: 191, h: 98 },
      wraps: true,
    });
  });
});

describe(controlTextStyle, () => {
  it("draws an empty field's placeholder in its ::placeholder style", () => {
    // GIVEN an empty input
    document.body.innerHTML = '<input placeholder="Search">';
    const input = document.querySelector("input");
    const own = input && window.getComputedStyle(input);
    const computed = vi.spyOn(window, "getComputedStyle");

    // WHEN choosing the style its text is drawn in
    const style = input && own && controlTextStyle(input, own);

    // THEN it is the placeholder's
    expect(computed).toHaveBeenLastCalledWith(input, "::placeholder");
    expect(style).toBe(computed.mock.results.at(-1)?.value);
    computed.mockRestore();
  });

  it("draws typed text in the field's own style", () => {
    // GIVEN an input with a value
    document.body.innerHTML = '<input placeholder="Search" value="bun">';
    const input = document.querySelector("input");
    const own = input && window.getComputedStyle(input);

    // WHEN choosing the style its text is drawn in
    const style = input && own && controlTextStyle(input, own);

    // THEN it is the field's own
    expect(style).toBe(own);
  });
});

const styled = (overrides: Partial<CharacterStyleSource>) =>
  ({
    fontFamily: "Inter",
    fontWeight: "400",
    fontStyle: "normal",
    fontSize: "16px",
    letterSpacing: "normal",
    textTransform: "none",
    textDecorationLine: "none",
    textDecorationColor: "rgb(0, 0, 0)",
    color: "rgb(0, 0, 0)",
    webkitTextFillColor: "rgb(0, 0, 0)",
    ...overrides,
  }) satisfies CharacterStyleSource;

describe(characterStyleOf, () => {
  it("takes the colour from -webkit-text-fill-color, which paints over color", () => {
    // GIVEN black text whose fill is transparent, as gradient headings make it
    const style = styled({ webkitTextFillColor: "rgba(0, 0, 0, 0)" });

    // WHEN reading its character style
    // THEN its colour is transparent
    expect(characterStyleOf(style, document).color.a).toBe(0);
  });

  it("leaves out an underline drawn in a transparent colour", () => {
    // GIVEN an underline only a hover would colour in
    const style = styled({
      textDecorationLine: "underline",
      textDecorationColor: "rgba(0, 0, 0, 0)",
    });

    // WHEN reading its character style
    // THEN it has no decoration
    expect(characterStyleOf(style, document).decoration).toBe("NONE");
  });
});

describe(controlText, () => {
  it("reads a button input's value as its label", () => {
    // GIVEN an input button labelled Accept
    const input = document.createElement("input");
    input.type = "button";
    input.value = "Accept";

    // WHEN reading the text it shows
    // THEN it is its value
    expect(controlText(input)).toBe("Accept");
  });
});
