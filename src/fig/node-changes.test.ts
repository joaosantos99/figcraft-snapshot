import { describe, expect, it } from "@effect/vitest";

import { markFlow } from "@/src/capture/layout";
import { snapNode } from "@/src/capture/model";
import type { TextStyle } from "@/src/capture/model";
import { guid, translate } from "@/src/fig/fields";
import { nodeChanges } from "@/src/fig/node-changes";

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
  color: { r: 0, g: 0, b: 0, a: 1 },
  characterStyleIds: [],
  characterStyles: [],
};

const flexCard = () => {
  const root = snapNode({
    name: "card",
    w: 200,
    h: 100,
    layout: {
      mode: "HORIZONTAL",
      gap: 8,
      crossGap: 0,
      padding: [4, 4, 4, 4],
      mainAlign: "MIN",
      crossAlign: "CENTER",
      stretchChildren: false,
      wrap: false,
      hug: false,
    },
    children: [
      snapNode({
        kind: "TEXT",
        name: "Hello",
        x: 4,
        y: 4,
        w: 40,
        h: 20,
        text: TEXT,
      }),
    ],
  });

  markFlow(root, null);

  return root;
};

const gridOfTwo = () => {
  const root = snapNode({
    name: "grid",
    w: 210,
    h: 50,
    layout: {
      mode: "GRID",
      gap: 10,
      crossGap: 0,
      padding: [0, 0, 0, 0],
      cols: [100, 100],
      rows: [50],
    },
    children: [
      snapNode({ name: "a", x: 0, w: 100, h: 50 }),
      snapNode({ name: "b", x: 110, w: 100, h: 50 }),
    ],
  });

  markFlow(root, null);

  return root;
};

describe(nodeChanges, () => {
  it("emits the document, a page, then the layers parents first", () => {
    // GIVEN a frame holding one text layer
    const root = flexCard();

    // WHEN turning it into node changes
    const { changes } = nodeChanges([root], "Snapshot");

    // THEN each change has the next guid and names its parent's
    expect(
      changes.map(({ type, guid: id, parentIndex }) => ({
        type,
        id,
        parentIndex,
      }))
    ).toStrictEqual([
      { type: "DOCUMENT", id: guid(0, 0), parentIndex: undefined },
      {
        type: "CANVAS",
        id: guid(1, 1),
        parentIndex: { guid: guid(0, 0), position: "!!!!" },
      },
      {
        type: "FRAME",
        id: guid(1, 2),
        parentIndex: { guid: guid(1, 1), position: "!!!!" },
      },
      {
        type: "TEXT",
        id: guid(1, 3),
        parentIndex: { guid: guid(1, 2), position: "!!!!" },
      },
    ]);
  });

  it("writes a flex frame as horizontal auto layout with its gap and padding", () => {
    // GIVEN a flex frame
    const root = flexCard();

    // WHEN turning it into node changes
    const frame = nodeChanges([root], "Snapshot").changes.at(2);

    // THEN the stack fields carry its layout
    expect(frame).toMatchObject({
      stackMode: "HORIZONTAL",
      stackSpacing: 8,
      stackHorizontalPadding: 4,
      stackVerticalPadding: 4,
      stackCounterAlignItems: "CENTER",
      frameMaskDisabled: true,
    });
  });

  it("paints text with its colour and names its font", () => {
    // GIVEN a text layer
    const root = flexCard();

    // WHEN turning it into node changes
    const text = nodeChanges([root], "Snapshot").changes.at(3);

    // THEN its fill is its colour and its font is named by family and style
    expect(text).toMatchObject({
      fillPaints: [
        { type: "SOLID", color: { r: 0, g: 0, b: 0, a: 1 }, opacity: 1 },
      ],
      fontName: { family: "Inter", style: "Regular", postscript: "" },
      textData: { characters: "Hello" },
    });
  });

  it("ends text with a line limit in an ellipsis", () => {
    // GIVEN a text layer kept to one line
    const line = snapNode({
      kind: "TEXT",
      name: "Hello",
      w: 40,
      h: 20,
      text: { ...TEXT, autoResize: "HEIGHT", maxLines: 1 },
    });

    // WHEN turning it into node changes
    const change = nodeChanges([line], "Snapshot").changes.at(2);

    // THEN it truncates at the end after one line
    expect(change).toMatchObject({
      textAutoResize: "HEIGHT",
      textTruncation: "ENDING",
      maxLines: 1,
    });
  });

  it("writes no truncation for text without a line limit", () => {
    // GIVEN a text layer with no line limit
    const root = flexCard();

    // WHEN turning it into node changes
    const change = nodeChanges([root], "Snapshot").changes.at(3);

    // THEN it has no truncation
    expect(change).not.toHaveProperty("textTruncation");
  });

  it("anchors grid children to the tracks they sit in", () => {
    // GIVEN a two-column grid with a child in each column
    const root = gridOfTwo();

    // WHEN turning it into node changes
    const [first, second] = nodeChanges([root], "Snapshot").changes.slice(3);

    // THEN each child names its column's track id (columns take AUX ids 1 and 2, the row 3)
    expect([
      first?.gridColumnAnchor,
      second?.gridColumnAnchor,
      second?.gridRowAnchor,
    ]).toStrictEqual([guid(2, 1), guid(2, 2), guid(2, 3)]);
  });
});

describe("several roots", () => {
  it("places each root on the page, in order", () => {
    // GIVEN two frames
    const roots = [
      snapNode({ name: "/", w: 100, h: 50 }),
      snapNode({ name: "/about", x: 300, w: 100, h: 50 }),
    ];

    // WHEN turning them into node changes
    const { changes } = nodeChanges(roots, "Site");

    // THEN both are children of the page, one after the other
    expect(
      changes.slice(2).map(({ name, parentIndex, transform }) => ({
        name,
        parentIndex,
        transform,
      }))
    ).toStrictEqual([
      {
        name: "/",
        parentIndex: { guid: guid(1, 1), position: "!!!!" },
        transform: translate(0, 0),
      },
      {
        name: "/about",
        parentIndex: { guid: guid(1, 1), position: '!!!"' },
        transform: translate(300, 0),
      },
    ]);
  });
});

describe("styled text runs", () => {
  it("writes each unit's style id and a table entry per style", () => {
    // GIVEN a text layer whose last word is green
    const green = { ...TEXT, color: { r: 0, g: 0.5, b: 0.3, a: 1 } };

    const root = snapNode({
      kind: "TEXT",
      text: {
        ...TEXT,
        chars: "Hi you",
        characterStyleIds: [0, 0, 0, 1, 1, 1],
        characterStyles: [green],
      },
    });

    // WHEN turning it into node changes
    const text = nodeChanges([root], "Snapshot").changes.at(2);

    // THEN the text data carries the ids and the green entry, by id
    expect(text).toMatchObject({
      textData: {
        characterStyleIDs: [0, 0, 0, 1, 1, 1],
        styleOverrideTable: [
          {
            styleID: 1,
            fillPaints: [
              { type: "SOLID", color: { r: 0, g: 0.5, b: 0.3, a: 1 } },
            ],
          },
        ],
      },
    });
  });
});

describe("text filled with a background", () => {
  const GRADIENT = {
    type: "GRADIENT_LINEAR",
    stops: [
      { color: { r: 1, g: 0, b: 0, a: 1 }, position: 0 },
      { color: { r: 0, g: 0, b: 1, a: 1 }, position: 1 },
    ],
    transform: [1, 0, 0, 1, 0, 0],
    opacity: 1,
  } as const;

  it("paints a text layer with its own fills over its colour", () => {
    // GIVEN transparent text filled with a gradient
    const root = snapNode({
      kind: "TEXT",
      fills: [GRADIENT],
      text: { ...TEXT, color: { r: 0, g: 0, b: 0, a: 0 } },
    });

    // WHEN turning it into node changes
    const text = nodeChanges([root], "Snapshot").changes.at(2);

    // THEN its fill is the gradient
    expect(text).toMatchObject({ fillPaints: [{ type: "GRADIENT_LINEAR" }] });
  });

  it("lets runs in the layer's colour show the layer's fills", () => {
    // GIVEN transparent gradient text whose second word is bold in the same colour
    const clear = { r: 0, g: 0, b: 0, a: 0 };
    const bold = { ...TEXT, style: "Bold", color: clear };

    const root = snapNode({
      kind: "TEXT",
      fills: [GRADIENT],
      text: {
        ...TEXT,
        color: clear,
        chars: "Hi you",
        characterStyleIds: [0, 0, 0, 1, 1, 1],
        characterStyles: [bold],
      },
    });

    // WHEN turning it into node changes
    const text = nodeChanges([root], "Snapshot").changes.at(2);

    // THEN the bold entry has no fill of its own
    expect(JSON.stringify(text?.textData)).not.toContain("fillPaints");
  });
});

describe("deep trees", () => {
  it("emits every layer of a tree deeper than the capture's own limit", () => {
    // GIVEN 150 frames nested one in another, as holder frames can deepen a 100-level capture
    let root = snapNode({ name: "leaf" });

    for (let level = 0; level < 149; level += 1) {
      root = snapNode({ name: `level ${level}`, children: [root] });
    }

    // WHEN turning it into node changes
    const { changes } = nodeChanges([root], "Snapshot");

    // THEN all 150 layers are there, after the document and the page
    expect(changes).toHaveLength(152);
  });
});
